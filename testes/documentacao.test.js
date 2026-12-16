// Confere que o exemplo do FORMATO.md é o mesmo arquivo de exemplos/ e valida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarProjeto } from '../validar.js';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('exemplo do FORMATO.md é igual a exemplos/bola.json e é válido', () => {
  const bloco = ler('FORMATO.md').match(/```json\n([\s\S]*?)```/)[1];
  const bola = JSON.parse(ler('exemplos/bola.json'));
  assert.deepEqual(JSON.parse(bloco), bola);
  assert.deepEqual(validarProjeto(bola), []);
});
