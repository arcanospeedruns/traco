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

test('validar: exemplo ok, erro com caminho e código 1', () => {
  const ok = rodar('validar', BOLA);
  assert.equal(ok.status, 0); assert.equal(ok.stdout.trim(), 'ok');
  const ruim = join(pasta, 'ruim.json');
  writeFileSync(ruim, JSON.stringify({ largura: 10, altura: 10, fps: 12, quadros: 5, camadas: [{ chaves: { 0: { formas: [], suavizar: 'rapida' } } }] }));
  const r = rodar('validar', ruim);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /camadas\[0\]\.chaves\.0\.suavizar: deve ser uma de:/);
});

test('arquivo que não existe, JSON quebrado e comando errado dão código 2', () => {
  const nada = rodar('validar', join(pasta, 'nao-tem.json'));
  assert.equal(nada.status, 2); assert.match(nada.stderr, /arquivo não existe/);
  const quebrado = join(pasta, 'quebrado.json');
  writeFileSync(quebrado, '{\n  "largura": 10\n  "altura": 5\n}');
  const j = rodar('validar', quebrado);
  assert.equal(j.status, 2); assert.match(j.stderr, /linha 3, coluna 3/);
  assert.equal(rodar('pular', BOLA).status, 2);
  assert.match(rodar('svg', BOLA, '99').stderr, /de 0 a 23/);
});

test('resumo descreve camadas, chaves e caixa', () => {
  const r = rodar('resumo', BOLA);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /palco 160x200, 24 quadros\/s, 24 quadros/);
  assert.match(r.stdout, /camada 0 "bola"/);
  assert.match(r.stdout, /chave 8: .*interpola até 10 \(continuidade\)/);
  assert.match(r.stdout, /caixa em todos os quadros: x [\d.]+\.\.[\d.]+, y/);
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

test('novo cria projeto válido e não sobrescreve', () => {
  const arq = join(pasta, 'novo.json');
  assert.equal(rodar('novo', arq).status, 0);
  assert.equal(rodar('validar', arq).status, 0);
  assert.equal(rodar('novo', arq).status, 2);
  assert.doesNotThrow(() => JSON.parse(rodar('novo').stdout));
});
