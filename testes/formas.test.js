// Testes das formas prontas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retangulo, elipse, poligono, estrela, linha } from '../formas.js';

// Ponto da Bézier entre a e b no parâmetro t (mesma regra de render.js).
function naCurva(a, b, t) {
  const s = 1 - t, c1 = { x: a.x + a.hx, y: a.y + a.hy }, c2 = { x: b.x - b.hx, y: b.y - b.hy };
  const f = (k) => s ** 3 * a[k] + 3 * s * s * t * c1[k] + 3 * s * t * t * c2[k] + t ** 3 * b[k];
  return { x: f('x'), y: f('y') };
}

test('retângulo tem 4 cantos retos e fecha', () => {
  const r = retangulo(10, 20, 30, 40, { preench: '#ff0000' });
  assert.equal(r.pts.length, 4);
  assert.deepEqual(r.pts[2], { x: 40, y: 60, hx: 0, hy: 0 });
  assert.equal(r.fechado, true);
  assert.equal(r.preench, '#ff0000');
  assert.equal(r.traco, '#000000');
});

test('elipse de raio 1 fica perto do círculo em toda a curva', () => {
  const e = elipse(0, 0, 1);
  for (let i = 0; i < 4; i++) {
    for (const t of [0.25, 0.5, 0.75]) {
      const p = naCurva(e.pts[i], e.pts[(i + 1) % 4], t);
      assert.ok(Math.abs(Math.hypot(p.x, p.y) - 1) < 0.001);
    }
  }
});

test('polígono, estrela e linha', () => {
  const p = poligono(0, 0, 10, 6);
  assert.equal(p.pts.length, 6);
  assert.ok(Math.abs(p.pts[0].y + 10) < 1e-9);
  const s = estrela(0, 0, 10, 4, 5);
  assert.equal(s.pts.length, 10);
  assert.ok(Math.abs(Math.hypot(s.pts[1].x, s.pts[1].y) - 4) < 1e-9);
  const l = linha([[0, 0], [5, 5], [10, 0]], { preench: '#ffffff' });
  assert.equal(l.fechado, false);
  assert.equal(l.preench, null);
  assert.equal(l.pts.length, 3);
});
