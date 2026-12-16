// Testes do caminho de movimento (contas, desenho, abrir, validar, SVG, HTML).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { medirCaminho, noCaminho, desvioCaminho, dividirCaminho } from '../caminho.js';
import { estadoCamada, matriz, SUAVIZACOES } from '../render.js';
import { aplicar } from '../matriz.js';
import { novaCamada, novaChave } from '../projeto.js';
import { elipse, K_CIRCULO } from '../formas.js';
import { carregarProjeto } from '../carregar.js';
import { validarProjeto } from '../validar.js';
import { quadroSVG } from '../svg.js';
import { ARQUIVOS_TOCADOR, juntarCodigo } from '../exportar.js';
import { definirCaminho, encaixarCaminhos, posicaoChave, mudarOrientar, apagarCaminho, dividirTrecho } from '../editar-caminho.js';

const perto = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const p = (x, y, hx = 0, hy = 0) => ({ x, y, hx, hy });
// Meia volta de raio 100 em volta de (0, 0): de (100, 0) por baixo até (−100, 0).
const meiaVolta = () => ({ pts: [p(100, 0, 0, K_CIRCULO * 100), p(0, 100, -K_CIRCULO * 100, 0), p(-100, 0, 0, -K_CIRCULO * 100)] });

test('comprimento de arco: reta com alças desiguais anda com velocidade constante', () => {
  // Bézier reta de 0 a 100 com os controles em 90 e 99: sem medir, o meio do
  // parâmetro ficaria perto do fim.
  const cam = { pts: [p(0, 0, 90, 0), p(100, 0, 1, 0)] };
  perto(medirCaminho(cam).total, 100, 1e-6);
  for (const u of [0.1, 0.25, 0.5, 0.75, 0.9]) perto(noCaminho(cam, u).x, 100 * u, 0.2);
});

test('comprimento de arco: na meia volta, distância ao centro e ângulo batem com a fração', () => {
  const cam = meiaVolta();
  perto(medirCaminho(cam).total, Math.PI * 100, 0.2);
  for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const q = noCaminho(cam, u), a = Math.atan2(q.y, q.x);
    perto(Math.hypot(q.x, q.y), 100, 0.05);
    perto(a, u * Math.PI, 0.01);
  }
});

test('t = 0 e t = 1 caem nas pontas; fora disso segue reto pela direção da ponta', () => {
  const cam = meiaVolta();
  assert.deepEqual([noCaminho(cam, 0).x, noCaminho(cam, 0).y], [100, 0]);
  const fim = noCaminho(cam, 1);
  perto(fim.x, -100, 1e-9); perto(fim.y, 0, 1e-9);
  const antes = noCaminho(cam, -0.1); // anda para trás na direção de saída (para baixo)
  perto(antes.x, 100, 1e-6); perto(antes.y, -0.1 * medirCaminho(cam).total, 1e-6);
});

test('direção (orientar): tangente conhecida e sem pulo de 360', () => {
  const cam = meiaVolta();
  perto(noCaminho(cam, 0).ang, 90, 1e-6);     // saindo para baixo
  perto(noCaminho(cam, 0.5).ang, 180, 0.5);   // no ponto de baixo, indo para a esquerda
  perto(noCaminho(cam, 1).ang, 270, 1e-6);    // chegando para cima: 270, não −90
  const reta = { pts: [p(0, 0), p(10, 10)] };
  perto(noCaminho(reta, 0.5).ang, 45, 1e-9);
});

test('cache: a tabela só é refeita quando um ponto muda', () => {
  const cam = meiaVolta(), t1 = medirCaminho(cam);
  assert.equal(medirCaminho(cam), t1);
  cam.pts[1].y = 50;
  const t2 = medirCaminho(cam);
  assert.notEqual(t2, t1);
  assert.ok(t2.total < t1.total);
});

test('dividir o caminho não muda o desenho', () => {
  const cam = meiaVolta(), [a, b] = dividirCaminho(cam, 0.3), total = medirCaminho(cam).total;
  const ca = { pts: a }, cb = { pts: b }, la = medirCaminho(ca).total;
  perto(la, 0.3 * total, 0.1);
  perto(la + medirCaminho(cb).total, total, 0.1);
  for (const u of [0.2, 0.6]) {
    const q = noCaminho(ca, u), r = noCaminho(cam, 0.3 * u);
    perto(q.x, r.x, 0.1); perto(q.y, r.y, 0.1);
    const s = noCaminho(cb, u), w = noCaminho(cam, 0.3 + 0.7 * u);
    perto(s.x, w.x, 0.1); perto(s.y, w.y, 0.1);
  }
});

// Camada com uma bola de raio 10 em (0, 0): chave 0 com o caminho meia volta, chave 10.
function camadaComCaminho(suavizar = 'linear', orientar = false) {
  const c = novaCamada('c');
  c.chaves[0] = { ...novaChave([elipse(0, 0, 10, 10)]), interpolar: true, suavizar, caminho: { ...meiaVolta(), orientar } };
  c.chaves[0].transf.x = 100;
  c.chaves[10] = novaChave([elipse(0, 0, 10, 10)]);
  c.chaves[10].transf.x = -100;
  if (orientar) c.chaves[10].transf.rot = 180;
  return c;
}
const pivoNaTela = (e) => aplicar(matriz(e), e.pivo);

test('a camada segue o caminho, com velocidade constante', () => {
  const c = camadaComCaminho();
  for (const q of [0, 2, 5, 7, 10]) {
    const pv = pivoNaTela(estadoCamada(c, q));
    perto(Math.hypot(pv.x, pv.y), 100, 0.05);
    perto(Math.atan2(pv.y, pv.x), (q / 10) * Math.PI, 0.01);
  }
});

test('a suavização vale antes do comprimento de arco', () => {
  const c = camadaComCaminho('entrada'), t = SUAVIZACOES.entrada(0.5);
  const pv = pivoNaTela(estadoCamada(c, 5));
  perto(Math.atan2(pv.y, pv.x), t * Math.PI, 0.01);
});

test('orientar gira junto com a direção; sem orientar a rotação não muda', () => {
  const c = camadaComCaminho('linear', true);
  perto(estadoCamada(c, 5).transf.rot, 90, 0.5); // A.rot 0 + (180 − 90): metade da volta
  perto(estadoCamada(c, 2).transf.rot, 36, 0.5);
  assert.equal(estadoCamada(c, 10).transf.rot, 180);
  assert.equal(estadoCamada(camadaComCaminho(), 5).transf.rot, 0);
});

test('caminho reto entre as chaves dá o mesmo que sem caminho', () => {
  const c = camadaComCaminho(), sem = camadaComCaminho();
  c.chaves[0].caminho = { pts: [p(100, 0), p(-100, 0)] };
  delete sem.chaves[0].caminho;
  for (let q = 0; q <= 10; q++) {
    const a = estadoCamada(c, q), b = estadoCamada(sem, q);
    perto(a.transf.x, b.transf.x, 1e-9); perto(a.transf.y, b.transf.y, 1e-9);
  }
});

test('desvio é zero nas pontas', () => {
  const cam = { ...meiaVolta(), orientar: true };
  for (const t of [0, 1]) for (const v of Object.values(desvioCaminho(cam, t))) perto(v, 0, 1e-9);
});


// Projeto pequeno com uma camada que segue a meia volta (deslocada para caber no palco).
function projetoComCaminho() {
  const c = camadaComCaminho('linear', true);
  return { versao: 1, largura: 300, altura: 200, fps: 12, quadros: 11, fundo: '#ffffff', camadas: [c] };
}

test('abrir: caminho bom fica, caminho ilegível sai com aviso', () => {
  const p = projetoComCaminho();
  p.camadas[0].chaves[0].caminho.pts[1] = { x: 0, y: 100, hx: -55.23 }; // hy falta: vira 0
  const { projeto, avisos } = carregarProjeto(JSON.stringify(p));
  assert.deepEqual(avisos, []);
  assert.equal(projeto.camadas[0].chaves[0].caminho.pts[1].hy, 0);
  assert.equal(projeto.camadas[0].chaves[0].caminho.orientar, true);
  for (const ruim of [{ pts: [{ x: 0, y: 0 }] }, { pts: 'abc' }, 7, { pts: [{ x: 0, y: 0 }, { x: 'a', y: 1 }] }]) {
    const q = projetoComCaminho();
    q.camadas[0].chaves[0].caminho = ruim;
    const r = carregarProjeto(q);
    assert.deepEqual(r.avisos, ['C, Quadro 1: caminho de movimento ilegível (precisa de ao menos 2 pontos com x e y); foi descartado.']);
    assert.equal(r.projeto.camadas[0].chaves[0].caminho, undefined);
  }
});

test('validar estrito: caminho certo passa; erros com o lugar exato', () => {
  assert.deepEqual(validarProjeto(projetoComCaminho()), []);
  const p = projetoComCaminho(), cam = p.camadas[0].chaves[0].caminho;
  cam.orientar = 'sim'; cam.cor = 'azul'; cam.pts[2].hx = '1';
  assert.deepEqual(validarProjeto(p).sort(), [
    'camadas[0].chaves.0.caminho.cor: campo desconhecido (aceitos: pts, orientar)',
    'camadas[0].chaves.0.caminho.orientar: deve ser true ou false',
    'camadas[0].chaves.0.caminho.pts[2].hx: deve ser número',
  ]);
  cam.pts = [cam.pts[0]];
  assert.ok(validarProjeto(p).includes('camadas[0].chaves.0.caminho.pts: deve ser uma lista com ao menos 2 pontos {x, y, hx, hy}'));
});

test('SVG segue o caminho (o caminho em si não aparece)', () => {
  const p = projetoComCaminho(), s = quadroSVG(p, 5);
  // No quadro 5: pivô em (0, 100), girado 90°: matriz(0 1 −1 0 0 100).
  assert.match(s, /<g transform="matrix\(0 1 -1 0 0 100\)">/);
  assert.equal((s.match(/<path /g) || []).length, 1);
});

test('HTML exportado: o código juntado segue o caminho', () => {
  const codigo = juntarCodigo(ARQUIVOS_TOCADOR.map((u) => readFileSync(new URL('../' + u, import.meta.url), 'utf8')));
  const nomes = [...codigo.matchAll(/^(?:async )?(?:function\*?|const|let|var|class) +([\w$]+)/gm)].map((m) => m[1]);
  assert.deepEqual(nomes.filter((n, i) => nomes.indexOf(n) !== i), []);
  const transformacoes = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'transform' ? (...a) => transformacoes.push(a) : () => {}), set: () => true });
  new Function(codigo + '\nreturn desenharQuadro;')()(ctx, projetoComCaminho(), 5);
  const [a, b, c, d, e, f] = transformacoes[0];
  perto(a, 0, 1e-3); perto(b, 1, 1e-3); perto(e, 0, 0.05); perto(f, 100, 0.05);
});

test('editor: desenhar o caminho põe A e B nas pontas (e vira o caminho desenhado ao contrário)', () => {
  const c = novaCamada('c');
  c.chaves[0] = { ...novaChave([elipse(5, 5, 10, 10)]), interpolar: true };
  c.chaves[10] = novaChave([elipse(5, 5, 10, 10)]);
  c.chaves[10].transf.x = 300;
  // Desenhado do lado de B (perto de 305) para o lado de A (perto de 5).
  const erro = definirCaminho(c, 3, [p(300, 0, 0, 50), p(150, 120), p(0, 0, 0, -50)], {});
  assert.equal(erro, null);
  const cam = c.chaves[0].caminho;
  assert.deepEqual([cam.pts[0].x, cam.pts.at(-1).x], [0, 300]);
  assert.deepEqual(posicaoChave(c.chaves[0]), { x: 0, y: 0 });
  assert.deepEqual(posicaoChave(c.chaves[10]), { x: 300, y: 0 });
  const meio = pivoNaTela(estadoCamada(c, 5));
  perto(meio.x, 150, 0.01); perto(meio.y, 120, 0.01); // no meio do tempo, no ponto do meio (caminho simétrico)
  // Mexer na chave B leva a ponta do caminho junto.
  c.chaves[10].transf.y += 40;
  encaixarCaminhos(c, {});
  assert.deepEqual([cam.pts.at(-1).x, cam.pts.at(-1).y], [300, 40]);
  assert.match(definirCaminho(novaCamada('x'), 0, [p(0, 0), p(1, 1)], {}), /Interpolar/);
});

test('editor: orientar acerta a rotação de B; desligar e apagar desfazem', () => {
  const c = camadaComCaminho();
  c.chaves[10].transf.rot = 0;
  mudarOrientar(c, 4, true);
  perto(c.chaves[10].transf.rot, 180, 1e-6);
  mudarOrientar(c, 4, false);
  perto(c.chaves[10].transf.rot, 0, 1e-6);
  mudarOrientar(c, 4, true);
  apagarCaminho(c, 4);
  assert.equal(c.chaves[0].caminho, undefined);
  perto(c.chaves[10].transf.rot, 0, 1e-6);
});

test('editor: chave nova no meio divide o caminho sem mudar o movimento', () => {
  const c = camadaComCaminho('linear', true), antes = [3, 7, 9].map((q) => estadoCamada(c, q));
  const e = estadoCamada(c, 4);
  c.chaves[4] = { formas: structuredClone(e.formas), transf: { ...e.transf }, interpolar: true, suavizar: 'linear' };
  dividirTrecho(c, 0, 4);
  encaixarCaminhos(c, {});
  assert.ok(c.chaves[0].caminho && c.chaves[4].caminho?.orientar);
  [3, 7, 9].forEach((q, k) => {
    const d = estadoCamada(c, q);
    for (const campo of ['x', 'y', 'rot']) perto(d.transf[campo], antes[k].transf[campo], 0.05);
  });
});

test('trecho de tamanho zero (dois pontos iguais) não vira a direção para 0°', () => {
  const cam = { pts: [p(0, 0), p(0, 100), p(0, 100)], orientar: true };
  perto(noCaminho(cam, 1).ang, 90, 1e-9);
  perto(noCaminho(cam, 0.5).ang, 90, 1e-9);
});

test('exemplos/caminho.json abre sem avisos e passa no modo estrito', () => {
  const texto = readFileSync(new URL('../exemplos/caminho.json', import.meta.url), 'utf8');
  assert.deepEqual(validarProjeto(JSON.parse(texto)), []);
  const { projeto, avisos } = carregarProjeto(texto);
  assert.deepEqual(avisos, []);
  // O avião começa e termina nas pontas do caminho dele.
  const [aviao] = projeto.camadas, cam = aviao.chaves[0].caminho;
  for (const [q, pt] of [[0, cam.pts[0]], [47, cam.pts.at(-1)]]) {
    const pv = pivoNaTela(estadoCamada(aviao, q));
    perto(pv.x, pt.x, 0.01); perto(pv.y, pt.y, 0.01);
  }
});
