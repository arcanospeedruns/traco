// Testes da interpolação de forma com números de pontos diferentes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirSegmento, igualarFormas, alinhar, formasIguais } from '../reamostrar.js';
import { segmentos, misturarFormas, estadoCamada } from '../render.js';
import { retangulo, estrela, elipse } from '../formas.js';
import { novaCamada, novaChave } from '../projeto.js';
import { validarProjeto } from '../validar.js';

// Pontos ao longo do desenho da forma (n por segmento).
function amostrar(f, n = 256) {
  const out = [];
  let x0 = f.pts[0].x, y0 = f.pts[0].y;
  for (const [c1x, c1y, c2x, c2y, x, y] of segmentos(f)) {
    for (let k = 0; k <= n; k++) {
      const t = k / n, s = 1 - t;
      out.push({ x: s ** 3 * x0 + 3 * s * s * t * c1x + 3 * s * t * t * c2x + t ** 3 * x, y: s ** 3 * y0 + 3 * s * s * t * c1y + 3 * s * t * t * c2y + t ** 3 * y });
    }
    x0 = x; y0 = y;
  }
  return out;
}
// Maior distância de um ponto de um desenho até o outro (nos dois sentidos).
function distancia(fa, fb) {
  const A = amostrar(fa), B = amostrar(fb);
  const lado = (P, Q) => Math.max(...P.map((p) => Math.min(...Q.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))));
  return Math.max(lado(A, B), lado(B, A));
}

test('dividir segmento não muda o desenho (de Casteljau)', () => {
  const e = elipse(50, 50, 40, 20);
  let pts = e.pts;
  for (const i of [0, 0, 3, 5]) pts = dividirSegmento(pts, i);
  assert.equal(pts.length, 8);
  assert.ok(distancia(e, { ...e, pts }) < 0.3);
  // O ponto novo fica exatamente no meio da curva original.
  const [c1x, c1y, c2x, c2y, x, y] = segmentos(e)[0], p0 = e.pts[0];
  const meioX = (p0.x + 3 * c1x + 3 * c2x + x) / 8, meioY = (p0.y + 3 * c1y + 3 * c2y + y) / 8;
  const d = dividirSegmento(e.pts, 0)[1];
  assert.ok(Math.abs(d.x - meioX) < 1e-9 && Math.abs(d.y - meioY) < 1e-9);
});

test('quadrado (4 pts) vira estrela (10 pts) e bate nas pontas', () => {
  const q = retangulo(0, 0, 100, 100, { preench: '#ff0000' }), s = estrela(50, 50, 60, 25, 5, { preench: '#0000ff' });
  const [a, b] = igualarFormas(q, s);
  assert.equal(a.pts.length, 10);
  assert.equal(b.pts.length, 10);
  const [f0] = misturarFormas([q], [s], 0), [f1] = misturarFormas([q], [s], 1), [fm] = misturarFormas([q], [s], 0.5);
  assert.ok(distancia(f0, q) < 0.3, 't=0 igual ao quadrado');
  assert.ok(distancia(f1, s) < 0.3, 't=1 igual à estrela');
  assert.equal(fm.pts.length, 10);
  assert.ok(fm.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.hx)));
  assert.equal(f0.preench, '#ff0000');
  assert.equal(f1.preench, '#0000ff');
});

test('alinhar escolhe o ponto inicial e o sentido mais próximos', () => {
  const a = retangulo(0, 0, 10, 10).pts;
  const girado = [a[2], a[3], a[0], a[1]];
  assert.deepEqual(alinhar(a, girado, true), a);
  const ao_contrario = [a[0], a[3], a[2], a[1]];
  assert.deepEqual(alinhar(a, ao_contrario, true).map((p) => [p.x, p.y]), a.map((p) => [p.x, p.y]));
});

test('mesmo número de pontos: ponto i vira ponto i, sem reordenar', () => {
  const a = retangulo(0, 0, 10, 10), b = { ...a, pts: [a.pts[1], a.pts[2], a.pts[3], a.pts[0]] };
  const [x, y] = igualarFormas(a, b);
  assert.equal(x, a); assert.equal(y, b);
});

test('números de formas diferentes: mostra as formas de A e só a transformação anda', () => {
  const c = novaCamada('c');
  const r = retangulo(0, 0, 10, 10), e = elipse(100, 100, 10);
  c.chaves[0] = { ...novaChave([r, e]), interpolar: true };
  c.chaves[10] = novaChave([estrela(0, 0, 10, 5)]);
  c.chaves[10].transf.x = 100;
  const meio = estadoCamada(c, 5);
  assert.deepEqual(meio.formas, [r, e]);
  assert.equal(meio.transf.x, 50);
});

test('no próprio quadro-chave a camada mostra a chave sem reamostrar', () => {
  const c = novaCamada('c'), r = retangulo(0, 0, 10, 10);
  c.chaves[0] = { ...novaChave([r]), interpolar: true };
  c.chaves[10] = novaChave([estrela(0, 0, 10, 5)]);
  assert.equal(estadoCamada(c, 0).formas[0], r);
});

test('cache da reamostragem: mesmo resultado e refeito quando um ponto muda', () => {
  const a = retangulo(0, 0, 10, 10), b = estrela(5, 5, 10, 5);
  const p1 = formasIguais(a, b);
  assert.equal(formasIguais(a, b), p1, 'segunda vez vem do cache');
  assert.deepEqual(p1, igualarFormas(a, b));
  a.pts[0].x = -20; // o editor muda pontos no lugar
  const p2 = formasIguais(a, b);
  assert.notEqual(p2, p1);
  assert.equal(p2[0].pts[0].x, -20);
});

test('alça de entrada (ex, ey) é aceita pelo validador e sai da reamostragem', () => {
  const [a] = igualarFormas(retangulo(0, 0, 10, 10), estrela(0, 0, 10, 5));
  const comCurva = igualarFormas(elipse(0, 0, 10), estrela(0, 0, 10, 5))[0];
  assert.ok(comCurva.pts.some((p) => p.ex !== undefined), 'elipse dividida tem alça de entrada própria');
  const p = { largura: 10, altura: 10, fps: 1, quadros: 1, camadas: [{ chaves: { 0: { formas: [a, comCurva] } } }] };
  assert.deepEqual(validarProjeto(p), []);
});
