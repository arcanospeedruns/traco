// Testes da linha de comando (roda node cli.js de verdade).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../cli.js', import.meta.url));
const BOLA = fileURLToPath(new URL('../exemplos/bola.json', import.meta.url));
const rodar = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
const pasta = mkdtempSync(join(tmpdir(), 'traco-'));

test('validar abre como o editor e lista os ajustes; --estrito confere o formato', () => {
  const ok = rodar('validar', BOLA);
  assert.equal(ok.status, 0); assert.equal(ok.stdout.trim(), 'ok');
  assert.equal(rodar('validar', BOLA, '--estrito').stdout.trim(), 'ok');
  const ruim = join(pasta, 'ruim.json');
  writeFileSync(ruim, JSON.stringify({ largura: 10, altura: 10, fps: 12, quadros: 5, camadas: [{ chaves: { 0: { formas: [], suavizar: 'rapida' } } }] }));
  const r = rodar('validar', ruim);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /abre com 1 ajuste/);
  assert.match(r.stderr, /aviso: Camada 1, Quadro 1: suavização "rapida" desconhecida/);
  const e = rodar('validar', ruim, '--estrito');
  assert.equal(e.status, 1);
  assert.match(e.stdout, /camadas\[0\]\.chaves\.0\.suavizar: deve ser uma de:/);
});

test('arquivo que não existe, JSON quebrado, comando e quadro errados', () => {
  const nada = rodar('validar', join(pasta, 'nao-tem.json'));
  assert.equal(nada.status, 2); assert.match(nada.stderr, /arquivo não existe/);
  const quebrado = join(pasta, 'quebrado.json');
  writeFileSync(quebrado, '{\n  "largura": 10\n  "altura": 5\n}');
  const j = rodar('validar', quebrado);
  assert.equal(j.status, 1); assert.match(j.stderr, /não é um JSON válido/);
  assert.doesNotMatch(j.stderr, /node cli.js svg/, 'sem a ajuda inteira depois do erro');
  assert.equal(rodar('pular', BOLA).status, 2);
  assert.match(rodar('svg', BOLA, '99').stderr, /de 0 a 23/);
  for (const q of ['', 'abc', '1.5']) assert.equal(rodar('svg', BOLA, q).status, 2, `quadro "${q}"`);
  assert.equal(rodar('svg', BOLA).status, 2);
});

test('svg grava o quadro; "-" imprime', () => {
  const saida = join(pasta, 'b.svg');
  assert.equal(rodar('svg', BOLA, '5', saida).status, 0);
  assert.match(readFileSync(saida, 'utf8'), /^<svg xmlns/);
  assert.equal(rodar('svg', BOLA, '5', '-').stdout, readFileSync(saida, 'utf8'));
});

test('folha grava svg e atlas JSON Hash', () => {
  const r = rodar('folha', BOLA, join(pasta, 'pulo'), '--colunas', '6');
  assert.equal(r.status, 0, r.stderr);
  const atlas = JSON.parse(readFileSync(join(pasta, 'pulo.json'), 'utf8'));
  assert.equal(Object.keys(atlas.frames).length, 24);
  assert.equal(atlas.frames.pulo_023.frame.x, 5 * 160);
  assert.equal(atlas.meta.image, 'pulo.svg');
  assert.deepEqual(atlas.meta.size, { w: 960, h: 800 });
  assert.ok(existsSync(join(pasta, 'pulo.svg')));
});
