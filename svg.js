// Desenha quadros como texto SVG, sem precisar de canvas (botão SVG do
// editor e linha de comando). Mesmas regras de render.js. Números
// arredondados (2 casas; 4 nas partes de giro/escala da matriz), então a
// mesma entrada sempre dá o mesmo texto.
import { estadoCamada, matriz, segmentos, PROFUNDIDADE_MAXIMA } from './render.js';
import { montarFolha } from './folha.js';
import { pecaDe } from './projeto.js';

const arred = (v, casas = 2) => { const r = Math.round(v * 10 ** casas) / 10 ** casas; return Object.is(r, -0) ? 0 : r; };

export const caminhoSVG = (f) =>
  `M${arred(f.pts[0].x)} ${arred(f.pts[0].y)}` + segmentos(f).map((s) => 'C' + s.map((v) => arred(v)).join(' ')).join('') + (f.fechado ? 'Z' : '');

function formaSVG(f) {
  let s = `<path d="${caminhoSVG(f)}" fill="${f.preench || 'none'}"`;
  if (f.esp > 0 && f.traco) s += ` stroke="${f.traco}" stroke-width="${arred(f.esp)}" stroke-linecap="round" stroke-linejoin="round"`;
  return s + '/>';
}

// Grupos <g> das camadas no quadro q, de trás para a frente: a camada 0 fica
// por último, por cima. A opacidade vale para cada forma separada, como o
// globalAlpha do canvas; numa peça ela se multiplica pela de fora e vai no
// grupo de dentro (fill-opacity não se multiplica sozinho no SVG). Uma peça
// vira um <g> com a matriz da instância e as camadas dela dentro.
function camadasSVG(alvo, q, pecas, alfaFora = 1, prof = 0) {
  const partes = [];
  for (let i = alvo.camadas.length - 1; i >= 0; i--) {
    const camada = alvo.camadas[i], e = camada.visivel ? estadoCamada(camada, q, pecas) : null;
    const alfa = e ? alfaFora * Math.max(0, Math.min(1, e.transf.alfa)) : 0;
    if (!e || alfa === 0) continue;
    const m = matriz(e).map((v, k) => arred(v, k < 4 ? 4 : 2)).join(' ');
    if (e.peca) {
      const p = pecaDe(pecas, e.peca.id), dentro = p && prof < PROFUNDIDADE_MAXIMA ? camadasSVG(p, e.peca.q, pecas, alfa, prof + 1) : [];
      if (dentro.length) partes.push(`<g transform="matrix(${m})">${dentro.join('')}</g>`);
    } else if (e.formas.length) {
      const opac = alfa < 1 ? ` fill-opacity="${arred(alfa)}" stroke-opacity="${arred(alfa)}"` : '';
      partes.push(`<g transform="matrix(${m})"${opac}>${e.formas.map(formaSVG).join('')}</g>`);
    }
  }
  return partes;
}

// Conteúdo de um quadro (sem a tag <svg>).
export function conteudoQuadro(projeto, q, { fundo = true } = {}) {
  const partes = fundo ? [`<rect width="${projeto.largura}" height="${projeto.altura}" fill="${projeto.fundo}"/>`] : [];
  return [...partes, ...camadasSVG(projeto, q, projeto.pecas)].join('\n');
}

const abrirSVG = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;

// Um quadro (q começa em 0) como documento SVG.
export const quadroSVG = (projeto, q, opcoes) =>
  `${abrirSVG(projeto.largura, projeto.altura)}\n${conteudoQuadro(projeto, q, opcoes)}\n</svg>\n`;

// Folha de sprites: todos os quadros em grade (posições de folha.js). Cada
// quadro fica num <svg> interno, que corta o que passar da borda. Sem fundo
// por padrão (transparente, como se usa em jogos).
export function folhaSVG(projeto, { fundo = false, ...opcoes } = {}) {
  const f = montarFolha(projeto, opcoes), { largura: w, altura: h } = projeto;
  const quadros = f.posicoes.map(({ q, x, y }) =>
    `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${conteudoQuadro(projeto, q, { fundo })}\n</svg>`);
  return { svg: `${abrirSVG(f.largura, f.altura)}\n${quadros.join('\n')}\n</svg>\n`, atlas: f.atlas };
}
