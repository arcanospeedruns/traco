// Testes do jeito tolerante de abrir projetos (editor e linha de comando).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarProjeto, ErroAbrir } from '../carregar.js';
import { novoProjeto } from '../projeto.js';

const base = () => ({ largura: 100, altura: 100, fps: 12, quadros: 10, camadas: [{ chaves: { 0: { formas: [] } } }] });

test('projeto do editor abre igual e sem avisos', () => {
  const p = novoProjeto();
  const { projeto, avisos } = carregarProjeto(JSON.stringify(p));
  assert.deepEqual(projeto, p);
  assert.deepEqual(avisos, []);
});

test('só recusa o que não dá para desenhar, com mensagem para pessoas', () => {
  assert.throws(() => carregarProjeto('{"largura": 10,,}'), (e) => e instanceof ErroAbrir && /não é um JSON válido/.test(e.message) && !!e.detalhe);
  assert.throws(() => carregarProjeto('[]'), /não tem um projeto/);
  assert.throws(() => carregarProjeto({ ...base(), camadas: 3 }), /não tem camadas/);
});

test('versão mais nova abre com aviso e mantém campos desconhecidos', () => {
  const p = { ...base(), versao: 2, autor: 'z' };
  p.camadas[0].bloqueada = true;
  const { projeto, avisos } = carregarProjeto(p);
  assert.equal(projeto.autor, 'z');
  assert.equal(projeto.camadas[0].bloqueada, true);
  assert.equal(projeto.versao, 2);
  assert.match(avisos[0], /versão mais nova do Traço/);
});

test('consertos com aviso escrito como na interface', () => {
  const p = { ...base(), fundo: '#FFF', BOM: 1 };
  p.camadas[0].chaves = {
    0: { formas: [{ pts: [{ x: 1, y: 1 }] }, { pts: [{ x: 1, y: 1 }, { x: '2', y: 1 }] }, { pts: [{ x: 0, y: 0 }, { x: 5, y: 5 }], traco: 'red' }], suavizar: 'rapido' },
    60: { formas: [] },
  };
  const { projeto, avisos } = carregarProjeto('﻿' + JSON.stringify(p));
  assert.equal(projeto.fundo, '#ffffff');
  const ch = projeto.camadas[0].chaves;
  assert.deepEqual(Object.keys(ch), ['0']);
  assert.equal(ch[0].formas.length, 2, 'forma de 1 ponto fica; a de ponto sem posição sai');
  assert.deepEqual(ch[0].formas[0].pts, [{ x: 1, y: 1, hx: 0, hy: 0 }]);
  assert.equal(ch[0].formas[1].traco, '#000000');
  assert.equal(ch[0].suavizar, 'linear');
  for (const a of [
    'Camada 1, Quadro 61: quadro-chave depois do fim da animação (10 quadros); foi descartado.',
    'Camada 1, Quadro 1, forma 2: tem pontos sem posição; foi descartada.',
    'Camada 1, Quadro 1, forma 3: cor do traço "red" não reconhecida; usei #000000.',
    'Camada 1, Quadro 1: suavização "rapido" desconhecida; usei linear.',
  ]) assert.ok(avisos.includes(a), `faltou: ${a}\nveio: ${avisos.join('\n')}`);
});

test('campos que faltam ganham o valor padrão', () => {
  const p = base();
  p.camadas[0].chaves[0].formas.push({ pts: [{ x: 0, y: 0 }, { x: 5, y: 5, ex: 1 }] });
  const { projeto, avisos } = carregarProjeto(p);
  assert.deepEqual(avisos, []);
  const c = projeto.camadas[0];
  assert.equal(projeto.fundo, '#ffffff');
  assert.equal(c.nome, 'Camada 1');
  assert.equal(c.visivel, true);
  assert.deepEqual(c.chaves[0].transf, { x: 0, y: 0, rot: 0, escala: 1, alfa: 1 });
  assert.deepEqual(c.chaves[0].formas[0], { pts: [{ x: 0, y: 0, hx: 0, hy: 0 }, { x: 5, y: 5, hx: 0, hy: 0 }], fechado: false, traco: '#000000', preench: null, esp: 2 });
});
