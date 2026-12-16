// Teste da folha de sprites do editor com um navegador de mentira (só o
// necessário: canvas, link de download e Blob).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportarFolha, nomeArquivo } from '../exportar.js';
import { carregarProjeto } from '../carregar.js';

const { projeto } = carregarProjeto(readFileSync(new URL('../exemplos/bola.json', import.meta.url), 'utf8'));

// Roda f com um document falso; devolve o que foi baixado e desenhado.
async function comNavegador(f, { blobNulo = false } = {}) {
  const chamadas = [], baixados = [], urls = new Map();
  const ctx = new Proxy({}, { get: (_, k) => (...a) => chamadas.push([k, ...a]), set: () => true });
  const canvas = { getContext: () => ctx, toBlob: (cb) => cb(blobNulo ? null : new Blob(['png'], { type: 'image/png' })) };
  globalThis.document = { createElement: (t) => (t === 'canvas' ? canvas : { click() { baixados.push([this.download, urls.get(this.href)]); } }) };
  URL.createObjectURL = (b) => { const u = 'blob:' + urls.size; urls.set(u, b); return u; };
  URL.revokeObjectURL = () => {};
  try { await f(); } finally { delete globalThis.document; }
  return { chamadas, baixados, canvas };
}

test('exportarFolha desenha cada quadro na sua célula e baixa PNG + atlas', async () => {
  const { chamadas, baixados, canvas } = await comNavegador(() => exportarFolha(projeto, { nome: 'bola' }));
  assert.deepEqual(baixados.map(([n]) => n), ['bola.png', 'bola.json']);
  assert.equal(canvas.width % 160, 0);
  assert.equal(chamadas.filter(([k]) => k === 'rect').length, 24);
  assert.ok(chamadas.filter(([k]) => k === 'fill').length >= 48, 'bola e sombra em todos os quadros');
  const atlas = JSON.parse(await baixados[1][1].text());
  assert.equal(atlas.meta.image, 'bola.png');
  assert.equal(Object.keys(atlas.frames).length, 24);
});

test('exportarFolha: só um intervalo de quadros, com fundo', async () => {
  const { chamadas, baixados } = await comNavegador(() => exportarFolha(projeto, { nome: 'b', de: 4, ate: 9, colunas: 3, fundo: true }));
  const atlas = JSON.parse(await baixados[1][1].text());
  assert.deepEqual(Object.keys(atlas.frames), ['b_000', 'b_001', 'b_002', 'b_003', 'b_004', 'b_005']);
  assert.deepEqual(atlas.meta.size, { w: 480, h: 400 });
  assert.equal(chamadas.filter(([k]) => k === 'fillRect').length, 6, 'fundo em cada quadro');
});

test('exportarFolha recusa folha grande demais e imagem que não foi criada', async () => {
  const grande = { ...projeto, largura: 1920, altura: 1080, quadros: 240 };
  await comNavegador(() => assert.rejects(exportarFolha(grande, { colunas: 240 }), /grande demais/));
  const { baixados } = await comNavegador(() => assert.rejects(exportarFolha(projeto), /não conseguiu criar a imagem/), { blobNulo: true });
  assert.deepEqual(baixados, []);
});

test('nome de arquivo sem caracteres proibidos', () => {
  assert.equal(nomeArquivo('pulo/da: bola?'), 'pulo-da- bola-');
  assert.equal(nomeArquivo(''), 'animacao');
});
