// Testes do caminho de movimento (contas, desenho, abrir, validar, SVG, HTML, editor).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { medirCaminho, noCaminho, dividirCaminho, pontosDoCaminho, guardarCaminho, curvaDoCaminho } from '../caminho.js';
import { estadoCamada, matriz, SUAVIZACOES, posicaoChave } from '../render.js';
import { aplicar } from '../matriz.js';
import { novaCamada, novaChave } from '../projeto.js';
import { elipse, K_CIRCULO } from '../formas.js';
import { carregarProjeto } from '../carregar.js';
import { validarProjeto } from '../validar.js';
import { quadroSVG } from '../svg.js';
import { ARQUIVOS_TOCADOR, juntarCodigo } from '../exportar.js';
import { definirCaminho, mudarOrientar, apagarCaminho, dividirTrecho, alcasDoCaminho, moverAlca, trechoEditavel } from '../editar-caminho.js';

const perto = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
// Ângulos iguais a menos de voltas inteiras.
const mesmoAngulo = (a, b, tol = 0.05) => perto(((a - b) % 360 + 540) % 360 - 180, 0, tol);
const p = (x, y, hx = 0, hy = 0) => ({ x, y, hx, hy });
const K = K_CIRCULO * 100;
// Meia volta de raio 100 em volta de (0, 0): de (100, 0) por baixo até (−100, 0).
const meiaVoltaPts = () => [p(100, 0, 0, K), p(0, 100, -K, 0), p(-100, 0, 0, -K)];
const curvaMeiaVolta = () => medirCaminho(meiaVoltaPts());

test('comprimento de arco: reta com alças desiguais anda com velocidade constante', () => {
  // Bézier reta de 0 a 100 com os controles em 90 e 99: sem medir, o meio do
  // parâmetro ficaria perto do fim.
  const curva = medirCaminho([p(0, 0, 90, 0), p(100, 0, 1, 0)]);
  perto(curva.total, 100, 1e-6);
  for (const u of [0.1, 0.25, 0.5, 0.75, 0.9]) perto(noCaminho(curva, u).x, 100 * u, 0.2);
});

test('comprimento de arco: na meia volta, distância ao centro e ângulo batem com a fração', () => {
  const curva = curvaMeiaVolta();
  perto(curva.total, Math.PI * 100, 0.2);
  for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const q = noCaminho(curva, u);
    perto(Math.hypot(q.x, q.y), 100, 0.05);
    perto(Math.atan2(q.y, q.x), u * Math.PI, 0.01);
  }
});

test('t = 0 e t = 1 caem nas pontas; fora disso segue reto pela direção da ponta', () => {
  const curva = curvaMeiaVolta();
  assert.deepEqual([noCaminho(curva, 0).x, noCaminho(curva, 0).y], [100, 0]);
  const fim = noCaminho(curva, 1);
  perto(fim.x, -100, 1e-9); perto(fim.y, 0, 1e-9);
  const antes = noCaminho(curva, -0.1); // anda para trás na direção de saída (para baixo)
  perto(antes.x, 100, 1e-6); perto(antes.y, -0.1 * curva.total, 1e-6);
});

test('direção (orientar): tangente conhecida e sem pulo de 360', () => {
  const curva = curvaMeiaVolta();
  perto(noCaminho(curva, 0).ang, 90, 1e-6);     // saindo para baixo
  perto(noCaminho(curva, 0.5).ang, 180, 0.5);   // no ponto de baixo, indo para a esquerda
  perto(noCaminho(curva, 1).ang, 270, 1e-6);    // chegando para cima: 270, não −90
  perto(noCaminho(medirCaminho([p(0, 0), p(10, 10)]), 0.5).ang, 45, 1e-9);
});

test('formato: só o meio e as alças das pontas; os pontos voltam iguais', () => {
  const cam = guardarCaminho(meiaVoltaPts(), true);
  assert.deepEqual(cam, { meio: [p(0, 100, -K, 0)], saida: { x: 0, y: K }, chegada: { x: 0, y: -K }, orientar: true });
  assert.deepEqual(pontosDoCaminho(cam, { x: 100, y: 0 }, { x: -100, y: 0 }), meiaVoltaPts());
  // Mover B estica como elástico: o ponto do meio (a 1/2 da reta) anda metade.
  const esticado = pontosDoCaminho(cam, { x: 100, y: 0 }, { x: -100, y: 40 });
  assert.deepEqual([esticado[1].x, esticado[1].y], [0, 120]);
  // A e B no mesmo lugar (um laço) continua valendo.
  const laco = guardarCaminho([p(0, 0, 50, 0), p(0, -100, -50, 0), p(0, 0, 50, 0)]);
  assert.deepEqual(laco.meio[0], p(0, -100, -50, 0));
});

test('cache: a curva só é medida de novo quando algum número muda', () => {
  const cam = guardarCaminho(meiaVoltaPts()), pa = { x: 100, y: 0 }, pb = { x: -100, y: 0 };
  const c1 = curvaDoCaminho(cam, pa, pb);
  assert.equal(curvaDoCaminho(cam, { ...pa }, { ...pb }), c1);
  cam.meio[0].y = 50;
  const c2 = curvaDoCaminho(cam, pa, pb);
  assert.notEqual(c2, c1);
  assert.ok(c2.total < c1.total);
  assert.notEqual(curvaDoCaminho(cam, pa, { x: -100, y: 10 }), c2);
});

test('dividir o caminho não muda o desenho', () => {
  const curva = curvaMeiaVolta(), [a, b] = dividirCaminho(curva, 0.3).map(medirCaminho);
  perto(a.total, 0.3 * curva.total, 0.1);
  perto(a.total + b.total, curva.total, 0.1);
  for (const u of [0.2, 0.6]) {
    const q = noCaminho(a, u), r = noCaminho(curva, 0.3 * u);
    perto(q.x, r.x, 0.1); perto(q.y, r.y, 0.1);
    const s = noCaminho(b, u), w = noCaminho(curva, 0.3 + 0.7 * u);
    perto(s.x, w.x, 0.1); perto(s.y, w.y, 0.1);
  }
});

// Camada com uma bola de raio 10 em (0, 0): chave 0 em x = 100 com o
// caminho meia volta, chave 10 em x = −100.
function camadaComCaminho(suavizar = 'linear', orientar = false) {
  const c = novaCamada('c');
  c.chaves[0] = { ...novaChave([elipse(0, 0, 10, 10)]), interpolar: true, suavizar, caminho: guardarCaminho(meiaVoltaPts(), orientar) };
  c.chaves[0].transf.x = 100;
  c.chaves[10] = novaChave([elipse(0, 0, 10, 10)]);
  c.chaves[10].transf.x = -100;
  return c;
}
const pivoNaTela = (e) => aplicar(matriz(e), e.pivo);
const estados = (c, qs) => qs.map((q) => estadoCamada(c, q).transf);

test('a camada segue o caminho, com velocidade constante', () => {
  const c = camadaComCaminho();
  for (const q of [0, 2, 5, 7, 10]) {
    const pv = pivoNaTela(estadoCamada(c, q));
    perto(Math.hypot(pv.x, pv.y), 100, 0.05);
    perto(Math.atan2(pv.y, pv.x), (q / 10) * Math.PI, 0.01);
  }
});

test('a suavização vale antes do comprimento de arco', () => {
  const pv = pivoNaTela(estadoCamada(camadaComCaminho('entrada'), 5));
  perto(Math.atan2(pv.y, pv.x), SUAVIZACOES.entrada(0.5) * Math.PI, 0.01);
});

test('mover A ou B leva a curva junto, sem nenhum código de encaixe', () => {
  const c = camadaComCaminho();
  c.chaves[10].transf.y = 40;
  const fim = pivoNaTela(estadoCamada(c, 10)), quase = pivoNaTela(estadoCamada(c, 9));
  assert.deepEqual([fim.x, fim.y], [-100, 40]);
  assert.ok(Math.hypot(quase.x - fim.x, quase.y - fim.y) < 40); // chega perto, sem pulo
  perto(pivoNaTela(estadoCamada(c, 5)).y, 120, 2); // o meio subiu metade
});

test('orientar: a camada acompanha a direção sem gravar nada nas chaves', () => {
  const c = camadaComCaminho('linear', true), antes = structuredClone(c.chaves);
  const [r0, r1, r5, r9, r10] = estados(c, [0, 1, 5, 9, 10]).map((t) => t.rot);
  perto(r0, 90, 1e-6);          // em A já aponta para onde vai (para baixo)
  perto(r1, 108, 0.5);
  perto(r5, 180, 0.5);
  perto(r9, 252, 0.5);
  mesmoAngulo(r10, 270, 1e-6);  // em B, a direção de chegada: sem pulo
  assert.deepEqual(c.chaves, antes);
  assert.equal(estadoCamada(camadaComCaminho(), 5).transf.rot, 0);
});

test('orientar: a rotação de B continua editável e desligar não perde nada', () => {
  const c = camadaComCaminho('linear', true);
  c.chaves[10].transf.rot = 30; // 30° além da direção de chegada
  mesmoAngulo(estadoCamada(c, 10).transf.rot, 300, 1e-6);
  perto(estadoCamada(c, 5).transf.rot, 195, 0.5); // a meio caminho: direção + 15
  mudarOrientar(c, 3, false);
  assert.equal(c.chaves[10].transf.rot, 30);
  assert.equal(estadoCamada(c, 10).transf.rot, 30);
  assert.equal(estadoCamada(c, 0).transf.rot, 0);
  mudarOrientar(c, 3, true);
  mesmoAngulo(estadoCamada(c, 10).transf.rot, 300, 1e-6);
});

test('orientar: o trecho seguinte sai da rotação que aparece em B', () => {
  const c = camadaComCaminho('linear', true);
  c.chaves[10].interpolar = true;
  c.chaves[20] = novaChave([elipse(0, 0, 10, 10)]);
  c.chaves[20].transf.x = -100;
  c.chaves[20].transf.rot = -90;
  perto(estadoCamada(c, 11).transf.rot, -90, 1e-6); // sem giro: B mostra −90 e C também
});

test('caminho reto entre as chaves dá o mesmo que sem caminho', () => {
  const c = camadaComCaminho(), sem = camadaComCaminho();
  c.chaves[0].caminho = { meio: [], saida: { x: 0, y: 0 }, chegada: { x: 0, y: 0 }, orientar: false };
  delete sem.chaves[0].caminho;
  for (let q = 0; q <= 10; q++) {
    const a = estadoCamada(c, q), b = estadoCamada(sem, q);
    perto(a.transf.x, b.transf.x, 1e-9); perto(a.transf.y, b.transf.y, 1e-9);
  }
});

// Projeto pequeno com uma camada que segue a meia volta orientada.
function projetoComCaminho() {
  return { versao: 1, largura: 300, altura: 200, fps: 12, quadros: 11, fundo: '#ffffff', camadas: [camadaComCaminho('linear', true)] };
}

test('abrir: caminho bom fica, caminho ilegível sai com aviso', () => {
  const pr = projetoComCaminho(), cam = pr.camadas[0].chaves[0].caminho;
  cam.meio[0] = { x: 0, y: 100, hx: -55.23 }; // hy falta: vira 0
  delete cam.chegada;                          // alça que falta: zero
  const { projeto, avisos } = carregarProjeto(JSON.stringify(pr));
  assert.deepEqual(avisos, []);
  const lido = projeto.camadas[0].chaves[0].caminho;
  assert.equal(lido.meio[0].hy, 0);
  assert.deepEqual(lido.chegada, { x: 0, y: 0 });
  assert.equal(lido.orientar, true);
  for (const ruim of [{ pts: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }, { meio: 'abc' }, 7, null, { meio: [{ x: 'a', y: 1 }] }]) {
    const q = projetoComCaminho();
    q.camadas[0].chaves[0].caminho = ruim;
    const r = carregarProjeto(q);
    assert.deepEqual(r.avisos, ['C, Quadro 1: caminho de movimento ilegível (precisa da lista "meio", com x e y em cada ponto); foi descartado.']);
    assert.equal(r.projeto.camadas[0].chaves[0].caminho, undefined);
  }
});

test('validar estrito: caminho certo passa; erros com o lugar exato', () => {
  assert.deepEqual(validarProjeto(projetoComCaminho()), []);
  const pr = projetoComCaminho(), cam = pr.camadas[0].chaves[0].caminho;
  cam.orientar = 'sim'; cam.cor = 'azul'; cam.meio[0].hx = '1'; cam.saida = { x: 1 };
  assert.deepEqual(validarProjeto(pr).sort(), [
    'camadas[0].chaves.0.caminho.cor: campo desconhecido (aceitos: meio, saida, chegada, orientar)',
    'camadas[0].chaves.0.caminho.meio[0].hx: deve ser número',
    'camadas[0].chaves.0.caminho.orientar: deve ser true ou false',
    'camadas[0].chaves.0.caminho.saida.y: falta (obrigatório)',
  ]);
  cam.meio = [];
  delete cam.saida; delete cam.cor; cam.orientar = true;
  assert.deepEqual(validarProjeto(pr), []);
  cam.meio = 3;
  assert.deepEqual(validarProjeto(pr), ['camadas[0].chaves.0.caminho.meio: deve ser uma lista de pontos {x, y, hx, hy} (pode ser vazia)']);
});

test('SVG segue o caminho (o caminho em si não aparece)', () => {
  const s = quadroSVG(projetoComCaminho(), 5);
  // No quadro 5: pivô em (0, 100), indo para a esquerda (girado 180°).
  assert.match(s, /<g transform="matrix\(-1 0 0 -1 0 100\)">/);
  assert.equal((s.match(/<path /g) || []).length, 1);
});

test('HTML exportado: o código juntado segue o caminho', () => {
  const codigo = juntarCodigo(ARQUIVOS_TOCADOR.map((u) => readFileSync(new URL('../' + u, import.meta.url), 'utf8')));
  const nomes = [...codigo.matchAll(/^(?:async )?(?:function\*?|const|let|var|class) +([\w$]+)/gm)].map((m) => m[1]);
  assert.deepEqual(nomes.filter((n, i) => nomes.indexOf(n) !== i), []);
  const transformacoes = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'transform' ? (...a) => transformacoes.push(a) : () => {}), set: () => true });
  new Function(codigo + '\nreturn desenharQuadro;')()(ctx, projetoComCaminho(), 5);
  const [a, b, , , e, f] = transformacoes[0];
  perto(a, -1, 1e-3); perto(b, 0, 1e-3); perto(e, 0, 0.05); perto(f, 100, 0.05);
});

test('editor: desenhar o caminho põe A e B nas pontas (e vira o caminho desenhado ao contrário)', () => {
  const c = novaCamada('c');
  c.chaves[0] = { ...novaChave([elipse(5, 5, 10, 10)]), interpolar: true };
  c.chaves[10] = novaChave([elipse(5, 5, 10, 10)]);
  c.chaves[10].transf.x = 300;
  // Desenhado do lado de B (perto de 305) para o lado de A (perto de 5).
  assert.equal(definirCaminho(c, 3, [p(300, 0, 0, 50), p(150, 120), p(0, 0, 0, -50)], {}), null);
  assert.deepEqual(posicaoChave(c, 0), { x: 0, y: 0 });
  assert.deepEqual(posicaoChave(c, 10), { x: 300, y: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(c.chaves[0].caminho.meio)), [p(0, 120)]); // sem −0
  const meio = pivoNaTela(estadoCamada(c, 5));
  perto(meio.x, 150, 0.01); perto(meio.y, 120, 0.01); // caminho simétrico: no meio do tempo, no ponto do meio
  assert.match(definirCaminho(novaCamada('x'), 0, [p(0, 0), p(1, 1)], {}), /Interpolar/);
});

test('editor: apagar a chave B faz o caminho ir até a próxima, sem mexer nela', () => {
  const c = camadaComCaminho('linear', true);
  c.chaves[10].interpolar = true;
  c.chaves[20] = novaChave([elipse(0, 0, 10, 10)]);
  Object.assign(c.chaves[20].transf, { x: -100, y: 100, rot: 30 });
  delete c.chaves[10];
  assert.equal(c.chaves[20].transf.rot, 30);
  const fim = pivoNaTela(estadoCamada(c, 20)), quase = pivoNaTela(estadoCamada(c, 19));
  assert.deepEqual([fim.x, fim.y], [-100, 100]);
  assert.ok(Math.hypot(quase.x - fim.x, quase.y - fim.y) < 40);
  // Sem chave depois, o caminho fica guardado sem valer, e Apagar funciona.
  delete c.chaves[20];
  assert.equal(estadoCamada(c, 5).transf.x, 100);
  apagarCaminho(c, 5);
  assert.equal(c.chaves[0].caminho, undefined);
});

test('editor: com Interpolar desligado nada fica preso e Apagar funciona', () => {
  const c = camadaComCaminho('linear', true), rots = [c.chaves[0].transf.rot, c.chaves[10].transf.rot];
  c.chaves[0].interpolar = false;
  assert.equal(estadoCamada(c, 0).transf.rot, 0);
  assert.equal(estadoCamada(c, 10).transf.rot, 0);
  assert.deepEqual([c.chaves[0].transf.rot, c.chaves[10].transf.rot], rots);
  mudarOrientar(c, 4, false);
  assert.equal(c.chaves[0].caminho.orientar, false);
  apagarCaminho(c, 4);
  assert.equal(c.chaves[0].caminho, undefined);
});

// Põe uma chave no quadro q com o que a camada mostra (como F6) ou só com a
// transformação (como F7) e divide o caminho.
function chaveNova(c, q, vazia = false) {
  const e = estadoCamada(c, q);
  c.chaves[q] = vazia ? { ...novaChave(), transf: { ...e.transf }, interpolar: true } : { formas: structuredClone(e.formas), transf: { ...e.transf }, interpolar: true, suavizar: c.chaves[0].suavizar };
  dividirTrecho(c, 0, q);
}

test('editor: F6 no meio divide o caminho sem mudar o movimento (também orientado)', () => {
  for (const orientar of [false, true]) {
    const c = camadaComCaminho('linear', orientar), qs = [2, 3, 4, 6, 8, 10], antes = estados(c, qs), rots = [0, 10].map((k) => c.chaves[k].transf.rot);
    chaveNova(c, 4);
    assert.ok(c.chaves[0].caminho && c.chaves[4].caminho);
    assert.equal(c.chaves[4].caminho.orientar, orientar);
    estados(c, qs).forEach((d, k) => {
      perto(d.x, antes[k].x, 0.05); perto(d.y, antes[k].y, 0.05); mesmoAngulo(d.rot, antes[k].rot, 0.05);
    });
    assert.deepEqual([0, 10].map((k) => c.chaves[k].transf.rot), rots);
  }
});

test('editor: F6 no meio de um laço orientado não ganha giro a mais', () => {
  const c = novaCamada('c');
  c.chaves[0] = { ...novaChave([elipse(0, 0, 10, 10)]), interpolar: true, caminho: guardarCaminho([p(0, 0, 55, 0), p(100, -100, 0, -55), p(0, -200, -55, 0), p(-100, -100, 0, 55), p(0, 0, 55, 0)], true) };
  c.chaves[20] = novaChave([elipse(0, 0, 10, 10)]);
  const qs = [12, 13, 15, 17, 19], antes = estados(c, qs);
  // A direção dá a volta inteira (para cima é negativo): no quadro 19 girou quase −360.
  perto(antes[4].rot - estadoCamada(c, 0).transf.rot, -342, 1);
  chaveNova(c, 12);
  const depois = estados(c, qs);
  depois.forEach((d, k) => {
    mesmoAngulo(d.rot, antes[k].rot, 0.1); perto(d.x, antes[k].x, 0.1);
    if (k) perto(d.rot - depois[k - 1].rot, antes[k].rot - antes[k - 1].rot, 0.1); // gira igual, sem volta a mais
  });
});

test('editor: F7 no meio não puxa a curva para (0, 0)', () => {
  // Bola desenhada fora da origem: a chave vazia fica no pivô dela.
  const c = camadaComCaminho();
  for (const k of [0, 10]) { c.chaves[k].formas = [elipse(20, 30, 10, 10)]; c.chaves[k].transf.x -= 20; c.chaves[k].transf.y -= 30; }
  const antes = estados(c, [1, 2, 3]);
  chaveNova(c, 4, true);
  estados(c, [1, 2, 3]).forEach((d, k) => { perto(d.x, antes[k].x, 0.05); perto(d.y, antes[k].y, 0.05); });
  assert.ok(c.chaves[4].caminho);
});

test('editor: F6 onde a suavização sai do caminho não espreme a curva', () => {
  // Antecipação: no quadro 1 a camada recua para antes de A.
  const c = camadaComCaminho('antecipacao', true), e = estadoCamada(c, 1), rotA = estadoCamada(c, 0).transf.rot;
  assert.ok(pivoNaTela(e).y < 0);
  chaveNova(c, 1);
  assert.equal(c.chaves[0].caminho, undefined);
  // A chave nova segue até B passando por A e pela meia volta inteira.
  const pts = pontosDoCaminho(c.chaves[1].caminho, posicaoChave(c, 1), posicaoChave(c, 10));
  assert.deepEqual(pts.slice(1).map((q) => [Math.round(q.x), Math.round(q.y)]), [[100, 0], [0, 100], [-100, 0]]);
  perto(estadoCamada(c, 0).transf.rot, rotA, 1e-9); // A continua igual
  mesmoAngulo(estadoCamada(c, 1).transf.rot, e.transf.rot, 1e-9);
  // Continuidade: no quadro 9 a camada passa de B.
  const d = camadaComCaminho('continuidade', true), rotB = estadoCamada(d, 10).transf.rot;
  chaveNova(d, 9);
  const ptsD = pontosDoCaminho(d.chaves[0].caminho, posicaoChave(d, 0), posicaoChave(d, 9));
  assert.deepEqual(ptsD.slice(0, 3).map((q) => [Math.round(q.x), Math.round(q.y)]), [[100, 0], [0, 100], [-100, 0]]);
  assert.equal(d.chaves[9].caminho, undefined);
  mesmoAngulo(estadoCamada(d, 10).transf.rot, rotB, 1e-9); // B continua igual
});

test('editor: alças do caminho se arrastam, também no quadro B', () => {
  const c = camadaComCaminho();
  assert.equal(trechoEditavel(c, 10)?.i, 0);
  assert.equal(trechoEditavel(c, 12), null);
  const alcas = alcasDoCaminho(c, 10, {});
  assert.deepEqual(alcas.map((h) => h.tipo).sort(), ['chegaNoPonto', 'chegada', 'ponto', 'saiDoPonto', 'saida']);
  const ponto = alcas.find((h) => h.tipo === 'ponto');
  moverAlca(c, 10, ponto, { x: 0, y: 150 });
  assert.deepEqual(c.chaves[0].caminho.meio[0], p(0, 150, -K, 0));
  const saida = alcas.find((h) => h.tipo === 'saida');
  moverAlca(c, 3, saida, { x: 100, y: 80 });
  assert.deepEqual(c.chaves[0].caminho.saida, { x: 0, y: 80 });
  // Ponto liso: puxar a alça de chegada muda as duas.
  const chega = alcasDoCaminho(c, 3, {}).find((h) => h.tipo === 'chegaNoPonto');
  moverAlca(c, 3, chega, { x: 40, y: 150 });
  assert.deepEqual(JSON.parse(JSON.stringify(c.chaves[0].caminho.meio[0])), p(0, 150, -40, 0));
});

test('trecho de tamanho zero (dois pontos iguais) não vira a direção para 0°', () => {
  const curva = medirCaminho([p(0, 0), p(0, 100), p(0, 100)]);
  perto(noCaminho(curva, 1).ang, 90, 1e-9);
  perto(noCaminho(curva, 0.5).ang, 90, 1e-9);
});

test('exemplos/caminho.json abre sem avisos e passa no modo estrito', () => {
  const texto = readFileSync(new URL('../exemplos/caminho.json', import.meta.url), 'utf8');
  assert.deepEqual(validarProjeto(JSON.parse(texto)), []);
  const { projeto, avisos } = carregarProjeto(texto);
  assert.deepEqual(avisos, []);
  // O avião aponta para onde vai, do começo ao fim.
  const [aviao] = projeto.camadas;
  perto(estadoCamada(aviao, 0).transf.rot, 0, 1e-6);
  for (const q of [10, 20, 30]) {
    const a = pivoNaTela(estadoCamada(aviao, q - 0.5)), b = pivoNaTela(estadoCamada(aviao, q + 0.5));
    mesmoAngulo(estadoCamada(aviao, q).transf.rot, (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, 3);
  }
});
