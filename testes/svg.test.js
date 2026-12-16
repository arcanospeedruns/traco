// Testes do SVG e da folha de sprites (sem navegador).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quadroSVG, folhaSVG, caminhoSVG } from '../svg.js';
import { montarFolha, nomeQuadro } from '../folha.js';
import { novoProjeto, novaCamada, novaChave } from '../projeto.js';
import { retangulo, elipse } from '../formas.js';

function projetoDeTeste() {
  const p = novoProjeto();
  p.largura = 100; p.altura = 50; p.quadros = 10;
  p.camadas[0].nome = 'frente';
  p.camadas[0].chaves[0] = { ...novaChave([elipse(10, 10, 5, 5, { preench: '#ff0000' })]), interpolar: true };
  p.camadas[0].chaves[9] = novaChave([elipse(10, 10, 5, 5, { preench: '#ff0000' })]);
  p.camadas[0].chaves[9].transf.x = 90;
  p.camadas[0].chaves[0].transf.alfa = 0.5;
  p.camadas.push(novaCamada('fundo'));
  p.camadas[1].chaves[0] = novaChave([retangulo(0, 40, 100, 10, { preench: '#00ff00', esp: 0 })]);
  return p;
}

test('caminho SVG com curvas e números arredondados', () => {
  assert.equal(caminhoSVG(retangulo(0, 0, 1 / 3, 1)), 'M0 0C0 0 0.33 0 0.33 0C0.33 0 0.33 1 0.33 1C0.33 1 0 1 0 1C0 1 0 0 0 0Z');
});

test('quadro SVG: fundo, ordem das camadas, matriz e opacidade', () => {
  const p = projetoDeTeste(), s = quadroSVG(p, 0);
  assert.match(s, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="100" height="50"/);
  assert.match(s, /<rect width="100" height="50" fill="#ffffff"\/>/);
  assert.ok(s.indexOf('#00ff00') < s.indexOf('#ff0000'), 'camada 1 (atrás) vem antes da camada 0');
  assert.match(s, /fill-opacity="0.5"/);
  assert.doesNotMatch(s, /stroke="#000000" stroke-width="0"/);
  assert.match(quadroSVG(p, 9), /matrix\(1 0 0 1 90 0\)/);
  assert.equal(quadroSVG(p, 4), quadroSVG(p, 4), 'determinístico');
  assert.doesNotMatch(quadroSVG(p, 4, { fundo: false }), /<rect/);
  assert.doesNotMatch(s, /\d\.\d{3,}/, 'no máximo 2 casas fora da matriz');
});

test('camada escondida e quadro antes da primeira chave não aparecem', () => {
  const p = projetoDeTeste();
  p.camadas[1].visivel = false;
  assert.doesNotMatch(quadroSVG(p, 0), /#00ff00/);
  p.camadas[0].chaves = { 5: novaChave([retangulo(0, 0, 5, 5, { preench: '#123456' })]) };
  assert.doesNotMatch(quadroSVG(p, 2), /#123456/);
  assert.match(quadroSVG(p, 5), /#123456/);
});

test('folha: grade e atlas no formato JSON Hash', () => {
  const p = projetoDeTeste(), f = montarFolha(p, { nome: 'bola' });
  assert.equal(f.colunas * f.linhas >= 10, true);
  const a = f.atlas;
  assert.deepEqual(Object.keys(a.frames).slice(0, 2), ['bola_000', 'bola_001']);
  const q3 = a.frames.bola_003;
  assert.deepEqual(q3.frame, { x: f.posicoes[3].x, y: f.posicoes[3].y, w: 100, h: 50 });
  assert.equal(q3.rotated, false); assert.equal(q3.trimmed, false);
  assert.deepEqual(q3.sourceSize, { w: 100, h: 50 });
  assert.deepEqual(a.meta.size, { w: f.largura, h: f.altura });
  assert.equal(a.meta.image, 'bola.png');
  assert.equal(a.animations.bola.length, 10);
  assert.deepEqual(a.meta.frameTags, [{ name: 'bola', from: 0, to: 9, direction: 'forward' }]);
  // Nenhum quadro passa da imagem nem encosta em outro.
  for (const { frame: r } of Object.values(a.frames)) assert.ok(r.x + r.w <= f.largura && r.y + r.h <= f.altura);
  assert.equal(new Set(f.posicoes.map((o) => `${o.x},${o.y}`)).size, 10);
  assert.equal(nomeQuadro('x', 5, 1200), 'x_0005');
});

test('folha SVG tem um svg interno por quadro e é transparente', () => {
  const p = projetoDeTeste(), { svg, atlas } = folhaSVG(p, { nome: 'bola', imagem: 'bola.svg', colunas: 5 });
  assert.equal((svg.match(/<svg /g) || []).length, 11);
  assert.doesNotMatch(svg, /fill="#ffffff"/);
  assert.equal(atlas.meta.size.w, 500);
  assert.equal(atlas.meta.image, 'bola.svg');
});
