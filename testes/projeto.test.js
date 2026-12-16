// Testes do modelo: desfazer/refazer com o lugar da mudança.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarHistorico, pecaDe } from '../projeto.js';

test('desfazer e refazer levam ao lugar onde a mudança aconteceu', () => {
  const h = criarHistorico();
  // Mudança feita dentro da peça p1: dados 0 -> 1.
  h.salvar({ v: 0 }, { pilha: ['p1'] });
  const d = h.desfazer({ v: 1 });
  assert.deepEqual(d, { dados: { v: 0 }, lugar: { pilha: ['p1'] } });
  // A pessoa saiu da peça antes de refazer: refazer volta para p1.
  assert.deepEqual(h.refazer({ v: 0 }), { dados: { v: 1 }, lugar: { pilha: ['p1'] } });
  assert.deepEqual(h.desfazer({ v: 1 }).lugar, { pilha: ['p1'] });
  assert.equal(h.desfazer({ v: 0 }), null);
  h.refazer({ v: 0 });
  assert.equal(h.refazer({ v: 1 }), null);
});

test('pecaDe só acha peças do próprio objeto', () => {
  assert.equal(pecaDe({ p1: 1 }, 'p1'), 1);
  for (const id of ['constructor', 'toString', '__proto__', 'p2', 3]) assert.equal(pecaDe({ p1: 1 }, id), undefined);
  assert.equal(pecaDe(undefined, 'p1'), undefined);
});
