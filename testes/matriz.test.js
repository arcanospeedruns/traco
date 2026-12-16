// Testes da matriz 2D e do desenho sem navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDENTIDADE, multiplicar, transladar, girar, escalar, inverter, aplicar } from '../matriz.js';
import { matriz } from '../render.js';
import { ARQUIVOS_TOCADOR, juntarCodigo } from '../exportar.js';
import { novoProjeto } from '../projeto.js';

const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('transladar, girar e escalar na ordem do canvas', () => {
  const m = escalar(girar(transladar(IDENTIDADE, 10, 20), 90), 2);
  const p = aplicar(m, { x: 1, y: 0 });
  perto(p.x, 10); perto(p.y, 22);
});

test('inversa desfaz a matriz', () => {
  const m = transladar(escalar(girar(IDENTIDADE, 33), 1.5, 0.5), 7, -3);
  const p = aplicar(inverter(m), aplicar(m, { x: 4, y: 9 }));
  perto(p.x, 4); perto(p.y, 9);
  assert.deepEqual(multiplicar(IDENTIDADE, m), m);
});

test('matriz da camada gira em volta do pivô', () => {
  const m = matriz({ transf: { x: 0, y: 0, rot: 180, escala: 1, alfa: 1 }, pivo: { x: 5, y: 5 } });
  const p = aplicar(m, { x: 5, y: 5 });
  perto(p.x, 5); perto(p.y, 5);
});

test('código do HTML exportado roda sozinho, sem nomes repetidos', () => {
  const textos = ARQUIVOS_TOCADOR.map((u) => readFileSync(new URL('../' + u, import.meta.url), 'utf8'));
  const codigo = juntarCodigo(textos);
  assert.doesNotMatch(codigo, /^\s*(import|export)\s/m);
  // Função repetida não dá erro num script comum (a última vence), então confere os nomes.
  const nomes = [...codigo.matchAll(/^(?:async )?(?:function\*?|const|let|var|class) +([\w$]+)/gm)].map((m) => m[1]);
  assert.deepEqual(nomes.filter((n, i) => nomes.indexOf(n) !== i), []);
  const chamadas = [];
  const ctx = new Proxy({}, { get: (_, k) => (k in ctx ? undefined : (...a) => chamadas.push(k)), set: () => true });
  const desenhar = new Function(codigo + '\nreturn desenharQuadro;')();
  desenhar(ctx, novoProjeto(), 0);
  assert.ok(chamadas.includes('fillRect'));
});
