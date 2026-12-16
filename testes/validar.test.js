// Testes do validador de projetos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarProjeto, completarProjeto } from '../validar.js';
import { novoProjeto, novaChave } from '../projeto.js';
import { elipse } from '../formas.js';

const base = () => ({ largura: 100, altura: 100, fps: 12, quadros: 10, camadas: [{ chaves: { 0: { formas: [] } } }] });

test('projeto novo do editor é válido', () => {
  const p = novoProjeto();
  p.camadas[0].chaves[5] = novaChave([elipse(10, 10, 5, 5, { preench: '#ff0000' })]);
  assert.deepEqual(validarProjeto(p), []);
});

test('mínimo com campos opcionais faltando é válido e completar preenche', () => {
  const p = base();
  p.camadas[0].chaves[0].formas.push({ pts: [{ x: 0, y: 0 }, { x: 5, y: 5 }] });
  assert.deepEqual(validarProjeto(p), []);
  const c = completarProjeto(p);
  assert.equal(c.fundo, '#ffffff');
  assert.equal(c.camadas[0].nome, 'Camada 1');
  assert.equal(c.camadas[0].visivel, true);
  assert.deepEqual(c.camadas[0].chaves[0].transf, { x: 0, y: 0, rot: 0, escala: 1, alfa: 1 });
  assert.equal(c.camadas[0].chaves[0].formas[0].pts[1].hx, 0);
  assert.deepEqual(validarProjeto(c), []);
});

test('caminho exato de cada erro', () => {
  const p = base();
  p.fundo = 'branco';
  p.camadas.push({ chaves: { 12: { formas: [{ pts: [{ x: 0, y: 0, hx: '1' }, { x: 1 }] }] }, abc: { formas: [], suavizar: 'rapido' } } });
  const erros = validarProjeto(p);
  for (const e of [
    'fundo: deve ser cor "#rrggbb"',
    'camadas[1].chaves.12: quadro fora do projeto (vai de 0 a 9)',
    'camadas[1].chaves.12.formas[0].pts[0].hx: deve ser número',
    'camadas[1].chaves.12.formas[0].pts[1].y: falta (obrigatório)',
    'camadas[1].chaves.abc: o nome da chave deve ser o número do quadro (0, 1, 2…)',
  ]) assert.ok(erros.includes(e), `faltou: ${e}\nveio: ${erros.join('\n')}`);
  assert.ok(erros.some((e) => e.startsWith('camadas[1].chaves.abc.suavizar: deve ser uma de: linear')));
});

test('campos desconhecidos, tipos e mínimos', () => {
  const p = base();
  p.camadas[0].chaves[0] = { formas: [{ pts: [{ x: 0, y: 0 }], cor: '#000000', esp: -1, preench: '#fff' }], interpolar: 'sim', transf: { x: 'a' } };
  p.quadros = 0;
  const erros = validarProjeto(p);
  for (const e of [
    'quadros: deve ser ≥ 1',
    'camadas[0].chaves.0.interpolar: deve ser true ou false',
    'camadas[0].chaves.0.transf.x: deve ser número',
    'camadas[0].chaves.0.formas[0].pts: precisa de ao menos 2 pontos (tem 1)',
    'camadas[0].chaves.0.formas[0].esp: deve ser ≥ 0',
    'camadas[0].chaves.0.formas[0].preench: deve ser cor "#rrggbb" ou null',
  ]) assert.ok(erros.includes(e), `faltou: ${e}\nveio: ${erros.join('\n')}`);
  assert.ok(erros.some((e) => e.startsWith('camadas[0].chaves.0.formas[0].cor: campo desconhecido')));
  assert.deepEqual(validarProjeto(null), ['(raiz): deve ser um objeto {…}']);
  assert.deepEqual(validarProjeto({ ...base(), camadas: 3 }), ['camadas: deve ser uma lista [...] com ao menos uma camada']);
});
