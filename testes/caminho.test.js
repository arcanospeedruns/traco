// Testes do caminho de movimento (contas, desenho, abrir, validar, SVG, HTML).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { medirCaminho, noCaminho, desvioCaminho, dividirCaminho } from '../caminho.js';
import { estadoCamada, matriz, SUAVIZACOES } from '../render.js';
import { aplicar } from '../matriz.js';
import { novaCamada, novaChave } from '../projeto.js';
import { elipse, K_CIRCULO } from '../formas.js';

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

