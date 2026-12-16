// Teste da folha de sprites do editor com um navegador de mentira (só o
// necessário: canvas, link de download e Blob).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportarFolha } from '../exportar.js';
import { completarProjeto } from '../validar.js';

test('exportarFolha desenha cada quadro na sua célula e baixa PNG + atlas', async () => {
  const projeto = completarProjeto(JSON.parse(readFileSync(new URL('../exemplos/bola.json', import.meta.url), 'utf8')));
  const chamadas = [], baixados = [];
  const ctx = new Proxy({}, { get: (_, k) => (...a) => chamadas.push([k, ...a]), set: () => true });
  const canvas = { getContext: () => ctx, toBlob: (f) => f(new Blob(['png'], { type: 'image/png' })) };
  globalThis.document = { createElement: (t) => (t === 'canvas' ? canvas : { click() { baixados.push(this.download); } }) };
  const urls = new Map();
  URL.createObjectURL = (b) => { const u = 'blob:' + urls.size; urls.set(u, b); return u; };
  URL.revokeObjectURL = () => {};
  try {
    exportarFolha(projeto, 'bola');
  } finally { delete globalThis.document; }
  assert.deepEqual(baixados, ['bola.json', 'bola.png']);
  assert.equal(canvas.width % 160, 0);
  const celulas = chamadas.filter(([k]) => k === 'rect').length;
  assert.equal(celulas, 24);
  assert.ok(chamadas.filter(([k]) => k === 'fill').length >= 48, 'bola e sombra em todos os quadros');
  const atlas = JSON.parse(await [...urls.values()][0].text());
  assert.equal(atlas.meta.image, 'bola.png');
  assert.equal(Object.keys(atlas.frames).length, 24);
});
