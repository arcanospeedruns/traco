// Testes da interpolação (rodam no Node, sem navegador): node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novaCamada, novaChave } from '../projeto.js';
import { estadoCamada, SUAVIZACOES } from '../render.js';

const quadrado = (x) => ({ pts: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]].map(([a, b]) => ({ x: a, y: b, hx: 0, hy: 0 })), fechado: true, traco: '#000000', esp: 1, preench: '#ff0000' });

test('sem interpolar, a camada repete a chave anterior', () => {
  const c = novaCamada('c');
  c.chaves[0].transf.x = 5;
  c.chaves[10] = novaChave();
  assert.equal(estadoCamada(c, 9).transf.x, 5);
  assert.equal(estadoCamada(c, 10).transf.x, 0);
});

test('interpolação de movimento na metade do caminho', () => {
  const c = novaCamada('c');
  c.chaves[0].interpolar = true;
  c.chaves[10] = novaChave();
  c.chaves[10].transf.x = 100;
  assert.equal(estadoCamada(c, 5).transf.x, 50);
});

test('interpolação de forma e de cor quando os pontos batem', () => {
  const c = novaCamada('c');
  c.chaves[0] = { ...novaChave([quadrado(0)]), interpolar: true };
  c.chaves[4] = novaChave([{ ...quadrado(40), preench: '#0000ff' }]);
  const f = estadoCamada(c, 2).formas[0];
  assert.equal(f.pts[0].x, 20);
  assert.equal(f.preench, '#800080');
});

test('antes da primeira chave a camada não mostra nada', () => {
  const c = novaCamada('c');
  c.chaves = { 3: novaChave() };
  assert.equal(estadoCamada(c, 1), null);
});

test('suavizações começam em 0 e terminam em 1', () => {
  for (const [nome, f] of Object.entries(SUAVIZACOES)) {
    assert.ok(Math.abs(f(0)) < 1e-9 && Math.abs(f(1) - 1) < 1e-9, nome);
  }
});
