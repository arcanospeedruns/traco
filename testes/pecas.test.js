// Testes das peças: tempo de dentro, interpolação, pivô, ciclos, SVG e abrir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { novoProjeto, novaChave, novaCamada, tempoPeca } from '../projeto.js';
import { estadoCamada, desenharQuadro } from '../render.js';
import { transformarEmPeca, soltarPeca, podeInserir, contem, pecaUsada, caixaCamadas, novoIdPeca } from '../pecas.js';
import { carregarProjeto } from '../carregar.js';
import { validarProjeto } from '../validar.js';
import { quadroSVG } from '../svg.js';
import { ARQUIVOS_TOCADOR, juntarCodigo } from '../exportar.js';
import { retangulo, elipse } from '../formas.js';
import { multiplicar, aplicar } from '../matriz.js';

// Peça "pisca" de 4 quadros: um quadrado que anda 10 px por quadro.
function projetoComPeca() {
  const p = novoProjeto();
  p.quadros = 20;
  const camada = novaCamada('dentro');
  camada.chaves = { 0: { ...novaChave([retangulo(0, 0, 10, 10, { preench: '#ff0000' })]), interpolar: true }, 3: novaChave([retangulo(30, 0, 10, 10, { preench: '#ff0000' })]) };
  p.pecas = { p1: { nome: 'Pisca', origem: { x: 5, y: 5 }, quadros: 4, camadas: [camada] } };
  p.camadas[0].chaves[0] = { ...novaChave(), peca: { id: 'p1', inicio: 0, modo: 'repete' } };
  return p;
}

// Pontos dos caminhos como aparecem na tela (aplica save/restore/transform),
// arredondados: serve para comparar dois desenhos.
function pontosNaTela(projeto, q) {
  let m = [1, 0, 0, 1, 0, 0];
  const pilha = [], pts = [];
  const ctx = new Proxy({}, { set: () => true, get: (_, k) => (...a) => {
    if (k === 'save') pilha.push(m);
    else if (k === 'restore') m = pilha.pop();
    else if (k === 'transform') m = multiplicar(m, a);
    else if (k === 'moveTo' || k === 'bezierCurveTo') for (let i = 0; i < a.length; i += 2) { const p = aplicar(m, { x: a[i], y: a[i + 1] }); pts.push(Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100); }
  } });
  desenharQuadro(ctx, projeto, q);
  return pts;
}

// Contexto de canvas de mentira que anota as chamadas.
function ctxFalso() {
  const chamadas = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'chamadas' ? chamadas : (...a) => chamadas.push([k, ...a])), set: () => true });
  return ctx;
}

test('tempo de dentro da peça nos três modos', () => {
  const r = (modo, inicio = 0) => [0, 1, 3, 4, 9].map((d) => tempoPeca({ modo, inicio }, d, 4));
  assert.deepEqual(r('repete'), [0, 1, 3, 0, 1]);
  assert.deepEqual(r('repete', 2), [2, 3, 1, 2, 3]);
  assert.deepEqual(r('uma-vez'), [0, 1, 3, 3, 3]);
  assert.deepEqual(r('uma-vez', 2), [2, 3, 3, 3, 3]);
  assert.deepEqual(r('parada', 2), [2, 2, 2, 2, 2]);
  assert.equal(tempoPeca({ modo: 'parada', inicio: 99 }, 0, 4), 3, 'início depois do fim vai para o último');
  const p = projetoComPeca();
  assert.deepEqual([0, 3, 5].map((q) => estadoCamada(p.camadas[0], q, p.pecas).peca.q), [0, 3, 1]);
});

test('interpolação de instância: só a transformação anda e o tempo continua', () => {
  const p = projetoComPeca(), c = p.camadas[0];
  c.chaves[0].interpolar = true;
  c.chaves[10] = { ...novaChave(), peca: { id: 'p1', inicio: 0, modo: 'repete' } };
  c.chaves[10].transf.x = 100;
  const e = estadoCamada(c, 5, p.pecas);
  assert.equal(e.transf.x, 50);
  assert.deepEqual(e.peca, { id: 'p1', q: 1 });
  assert.deepEqual(e.formas, []);
  // Peça de um lado e formas do outro: mostra A, a transformação anda.
  c.chaves[10] = novaChave([elipse(0, 0, 5)]);
  c.chaves[10].transf.x = 100;
  const m = estadoCamada(c, 5, p.pecas);
  assert.equal(m.peca.id, 'p1');
  assert.equal(m.transf.x, 50);
  assert.deepEqual(m.pivo, { x: 5, y: 5 });
});

test('pivô da instância é a origem da peça em todos os quadros', () => {
  const p = projetoComPeca();
  p.camadas[0].chaves[0].transf.rot = 45;
  for (let q = 0; q < 8; q++) assert.deepEqual(estadoCamada(p.camadas[0], q, p.pecas).pivo, { x: 5, y: 5 });
});

test('a cena desenha o que está dentro da peça no quadro certo', () => {
  const p = projetoComPeca(), ctx = ctxFalso();
  desenharQuadro(ctx, p, 2); // quadro 2 de dentro: quadrado em x = 20
  const mov = ctx.chamadas.filter(([k]) => k === 'moveTo');
  assert.deepEqual(mov.at(-1), ['moveTo', 20, 0]);
});

test('limite de profundidade: peça que se mostra não trava o desenho', () => {
  const p = projetoComPeca();
  p.pecas.p1.camadas.push({ nome: 'eu', visivel: true, chaves: { 0: { ...novaChave(), peca: { id: 'p1', inicio: 0, modo: 'repete' } } } });
  const ctx = ctxFalso();
  desenharQuadro(ctx, p, 0);
  // 8 níveis de peça abertos: um quadrado por nível.
  assert.equal(ctx.chamadas.filter(([k]) => k === "fill").length, 8);
  assert.ok(contem(p.pecas, 'p1', 'p1'));
});

test('ciclo detectado ao abrir (tolerante) e no modo estrito', () => {
  const p = projetoComPeca();
  p.pecas.p2 = { nome: 'B', quadros: 1, camadas: [{ chaves: { 0: { formas: [], peca: { id: 'p1' } } } }] };
  p.pecas.p1.camadas.push({ nome: 'volta', chaves: { 0: { formas: [], peca: { id: 'p2' } } } });
  const erros = validarProjeto(p);
  assert.ok(erros.includes('pecas.p1: a peça aparece dentro dela mesma (direta ou indiretamente)'), erros.join('\n'));
  const { projeto, avisos } = carregarProjeto(JSON.stringify(p));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /dentro dela mesma; a chave ficou sem ela/);
  assert.ok(!contem(projeto.pecas, 'p1', 'p1') && !contem(projeto.pecas, 'p2', 'p2'));
});

test('abrir com peça que não existe: aviso e instância ignorada', () => {
  const p = projetoComPeca();
  p.camadas[0].chaves[5] = { formas: [], peca: { id: 'sumiu', modo: 'girar' } };
  const { projeto, avisos } = carregarProjeto(p);
  assert.ok(avisos.includes('Camada 1, Quadro 6: a peça "sumiu" não existe; a chave ficou sem ela.'), avisos.join('\n'));
  assert.ok(avisos.some((a) => /modo da peça "girar" desconhecido/.test(a)));
  assert.equal(projeto.camadas[0].chaves[5].peca, undefined);
  assert.deepEqual(projeto.camadas[0].chaves[0].peca, { id: 'p1', inicio: 0, modo: 'repete' });
  assert.ok(validarProjeto(p).some((e) => e.startsWith('camadas[0].chaves.5.peca.id: a peça "sumiu" não existe')));
});

test('projeto com peça abre igual, sem avisos, e é válido no modo estrito', () => {
  const p = projetoComPeca();
  assert.deepEqual(validarProjeto(p), []);
  const { projeto, avisos } = carregarProjeto(JSON.stringify(p));
  assert.deepEqual(avisos, []);
  assert.deepEqual(projeto, p);
});

test('SVG com peça: <g> aninhados e opacidade multiplicada', () => {
  const p = projetoComPeca();
  p.camadas[0].chaves[0].transf = { x: 100, y: 0, rot: 0, escala: 1, alfa: 0.5 };
  p.pecas.p1.camadas[0].chaves[0].transf.alfa = 0.5;
  const s = quadroSVG(p, 0);
  assert.match(s, /<g transform="matrix\(1 0 0 1 100 0\)"><g transform="matrix\(1 0 0 1 0 0\)" fill-opacity="0.25" stroke-opacity="0.25"><path d="M0 0/);
  assert.doesNotMatch(s, /<symbol|<use/);
});

test('transformar em peça não muda nada na tela', () => {
  const p = novoProjeto(), c = p.camadas[0], bola = () => [elipse(50, 50, 10, 10, { preench: '#ff0000' })];
  c.chaves[0] = { ...novaChave(bola()), interpolar: true };
  c.chaves[0].transf.rot = 30;
  c.chaves[10] = novaChave(bola());
  c.chaves[10].transf = { x: 80, y: 0, rot: 90, escala: 2, alfa: 1 };
  const antes = [0, 5, 10].map((q) => pontosNaTela(p, q));
  const { id } = transformarEmPeca(p, c, 3);
  assert.equal(id, 'p1');
  assert.deepEqual(p.pecas.p1.origem, { x: 50, y: 50 });
  assert.equal(p.pecas.p1.quadros, 1);
  assert.deepEqual(c.chaves[0].formas, []);
  assert.equal(c.chaves[10].peca, undefined, 'só a chave em vigor muda');
  assert.deepEqual([0, 5, 10].map((q) => pontosNaTela(p, q)), antes);
  assert.match(transformarEmPeca(p, c, 3).erro, /já mostra uma peça/);
  assert.match(transformarEmPeca(p, novaCamada('x'), 0).erro, /Não há desenho/);
  assert.ok(pecaUsada(p, 'p1'));
});

test('não deixa pôr uma peça nela mesma nem numa peça que a contém', () => {
  const p = projetoComPeca();
  p.pecas.p2 = { nome: 'B', origem: { x: 0, y: 0 }, quadros: 1, camadas: [{ nome: 'c', visivel: true, chaves: { 0: { ...novaChave(), peca: { id: 'p1', inicio: 0, modo: 'repete' } } } }] };
  assert.equal(podeInserir(p.pecas, 'p1', null), true);
  assert.equal(podeInserir(p.pecas, 'p1', 'p1'), false);
  assert.equal(podeInserir(p.pecas, 'p1', 'p2'), true, 'p1 dentro de p2 (p2 já mostra p1)');
  assert.equal(podeInserir(p.pecas, 'p2', 'p1'), false, 'p2 dentro de p1 fecharia um ciclo');
  assert.equal(podeInserir(p.pecas, 'p2', 'p2'), false);
});

test('caixa do que a instância mostra, com a transformação', () => {
  const p = projetoComPeca();
  p.camadas[0].chaves[0].transf.x = 100;
  assert.deepEqual(caixaCamadas(p.camadas, 3, p.pecas), { x0: 130, y0: 0, x1: 140, y1: 10 });
});

test('HTML exportado desenha a peça (código juntado roda sozinho)', () => {
  const codigo = juntarCodigo(ARQUIVOS_TOCADOR.map((u) => readFileSync(new URL('../' + u, import.meta.url), 'utf8')));
  const desenhar = new Function(codigo + '\nreturn desenharQuadro;')();
  const ctx = ctxFalso();
  desenhar(ctx, projetoComPeca(), 2);
  assert.deepEqual(ctx.chamadas.filter(([k]) => k === 'moveTo').at(-1), ['moveTo', 20, 0]);
});

test('exemplo do passarinho: abre sem avisos, é válido e a asa bate', () => {
  const texto = readFileSync(new URL('../exemplos/peca.json', import.meta.url), 'utf8');
  const { projeto, avisos } = carregarProjeto(texto);
  assert.deepEqual(avisos, []);
  assert.deepEqual(validarProjeto(JSON.parse(texto)), []);
  const svgs = new Set([0, 1, 2, 3].map((q) => quadroSVG(projeto, q)));
  assert.equal(svgs.size, 4);
});

test('ids herdados ("constructor", "toString", "__proto__") não travam abrir nem desenhar', () => {
  for (const id of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const texto = `{"largura":100,"altura":100,"fps":12,"quadros":2,"camadas":[{"nome":"a","chaves":{"0":{"formas":[],"peca":{"id":"${id}"}}}}]}`;
    const { projeto, avisos } = carregarProjeto(texto);
    assert.ok(avisos.includes(`A, Quadro 1: a peça "${id}" não existe; a chave ficou sem ela.`), avisos.join('\n'));
    desenharQuadro(ctxFalso(), projeto, 0);
    quadroSVG(projeto, 0);
    // Mesmo sem passar por carregar (projeto montado à mão), o desenho não quebra.
    desenharQuadro(ctxFalso(), JSON.parse(texto), 0);
    assert.equal(caixaCamadas(JSON.parse(texto).camadas, 0, {}), null);
  }
  const texto = '{"largura":100,"altura":100,"fps":12,"quadros":1,"pecas":{"__proto__":{"quadros":1,"camadas":[]}},"camadas":[{"chaves":{"0":{"formas":[],"peca":{"id":"__proto__"}}}}]}';
  const { projeto, avisos } = carregarProjeto(texto);
  assert.deepEqual(Object.keys(projeto.pecas), []);
  assert.equal(Object.getPrototypeOf(projeto.pecas), Object.prototype);
  assert.ok(avisos.some((a) => /"__proto__" não pode ser usado; foi descartada/.test(a)), avisos.join('\n'));
  assert.ok(validarProjeto(JSON.parse(texto)).includes('pecas.__proto__: o id "__proto__" não pode ser usado'));
  assert.equal(novoIdPeca({ p1: {} }), 'p2');
});

test('ciclos: a mesma função (contem) ao abrir e no modo estrito, tolerante a entrada ruim', () => {
  const ruim = { a: { camadas: [null, { chaves: 3 }, { chaves: { 0: null, 1: { peca: 'x' }, 2: { peca: { id: 'b' } } } }] }, b: { camadas: 'x' }, c: 5 };
  assert.ok(!contem(ruim, 'a', 'a'));
  assert.ok(contem(ruim, 'a', 'b'));
  assert.ok(!contem(ruim, 'c', 'a') && !contem(ruim, 'zz', 'a') && !contem(undefined, 'a', 'a'));
  const p = { versao: 1, largura: 10, altura: 10, fps: 12, quadros: 1, camadas: [{ chaves: { 0: { formas: [], peca: { id: 'a' } } } }],
    pecas: { a: { quadros: 1, camadas: [{ chaves: { 0: { formas: [], peca: { id: 'b' } } } }] }, b: { quadros: 1, camadas: [{ chaves: { 0: { formas: [], peca: { id: 'a' } } } }, { chaves: 7 }] } } };
  assert.equal(validarProjeto(p).filter((e) => /dentro dela mesma/.test(e)).length, 2);
  const { projeto, avisos } = carregarProjeto(p);
  assert.equal(avisos.filter((a) => /dentro dela mesma/.test(a)).length, 1);
  assert.ok(!contem(projeto.pecas, 'a', 'a') && !contem(projeto.pecas, 'b', 'b'));
  // A caixa também não trava num ciclo montado à mão.
  assert.equal(caixaCamadas(p.camadas, 0, p.pecas), null);
});

test('"só a peça aparece" não é avisado quando a peça foi tirada', () => {
  const f = retangulo(0, 0, 10, 10);
  const { avisos } = carregarProjeto({ largura: 10, altura: 10, fps: 12, quadros: 1, camadas: [{ chaves: { 0: { formas: [f], peca: { id: 'sumiu' } } } }] });
  assert.ok(!avisos.some((a) => /só a peça aparece/.test(a)), avisos.join('\n'));
  const p = projetoComPeca();
  p.camadas[0].chaves[0].formas = [f];
  assert.ok(carregarProjeto(p).avisos.some((a) => /só a peça aparece/.test(a)));
});

test('F8 recusa chave numa transformação de forma (a animação mudaria)', () => {
  const p = novoProjeto(), c = p.camadas[0];
  p.quadros = 10;
  c.chaves[0] = { ...novaChave([elipse(100, 100, 30, 30)]), interpolar: true };
  c.chaves[9] = novaChave([retangulo(200, 100, 60, 60)]);
  for (const q of [0, 4, 9]) assert.match(transformarEmPeca(p, c, q).erro, /^Esta chave faz parte de uma transformação de forma/);
  assert.equal(p.pecas, undefined);
  // Sem interpolar, cada chave vira peça sozinha sem mudar nada.
  c.chaves[0].interpolar = false;
  const antes = [0, 4, 9].map((q) => pontosNaTela(p, q));
  assert.equal(transformarEmPeca(p, c, 9).id, 'p1');
  assert.deepEqual([0, 4, 9].map((q) => pontosNaTela(p, q)), antes);
  // Exemplo da bola: nenhuma chave que se transforma vira peça; as que
  // viram não mudam nenhum quadro.
  const bola = carregarProjeto(readFileSync(new URL('../exemplos/bola.json', import.meta.url), 'utf8')).projeto;
  const tela = () => Array.from({ length: bola.quadros }, (_, q) => pontosNaTela(bola, q));
  let viraram = 0;
  for (const camada of bola.camadas) for (let q = 0; q < bola.quadros; q++) {
    const antes = tela(), r = transformarEmPeca(bola, camada, q);
    if (r.id) { viraram++; assert.deepEqual(tela(), antes, `${camada.nome}, quadro ${q + 1}`); }
  }
  assert.ok(viraram > 0);
});

test('soltar peça: vira formas soltas sem mudar a tela, com peça de dentro e giro', () => {
  const p = projetoComPeca();
  // Peça de fora com a "Pisca" girada dentro, e a instância na cena girada e maior.
  p.pecas.p2 = { nome: 'Fora', origem: { x: 20, y: 10 }, quadros: 4, camadas: [
    { nome: 'a', visivel: true, chaves: { 0: { ...novaChave([elipse(0, 0, 8, 4, { esp: 3 })]) } } },
    { nome: 'b', visivel: true, chaves: { 0: { ...novaChave(), transf: { x: 30, y: 5, rot: 45, escala: 1.5, alfa: 1 }, peca: { id: 'p1', inicio: 0, modo: 'repete' } } } },
  ] };
  const c = p.camadas[0];
  c.chaves[0] = { ...novaChave(), transf: { x: 100, y: 50, rot: 30, escala: 2, alfa: 1 }, peca: { id: 'p2', inicio: 0, modo: 'repete' }, interpolar: true };
  c.chaves[10] = { ...novaChave(), transf: { x: 200, y: 50, rot: 0, escala: 1, alfa: 1 }, peca: { id: 'p2', inicio: 0, modo: 'repete' } };
  const perto = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.02);
  for (const q of [0, 2]) {
    const proj = structuredClone(p), camada = proj.camadas[0];
    if (!camada.chaves[q]) camada.chaves[q] = { ...structuredClone(camada.chaves[0]), peca: { id: 'p2', inicio: q, modo: 'repete' } };
    const antes = pontosNaTela(proj, q);
    assert.deepEqual(soltarPeca(proj, camada, q), { opacidade: false });
    assert.equal(camada.chaves[q].peca, undefined);
    assert.equal(camada.chaves[q].formas.length, 2);
    assert.ok(perto(pontosNaTela(proj, q), antes), `quadro ${q + 1}`);
  }
  assert.match(soltarPeca(p, novaCamada('x'), 0).erro, /não mostra uma peça/);
});
