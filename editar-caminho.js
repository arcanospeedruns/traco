// O caminho de movimento no editor. Regra: o caminho fica preso às chaves
// pelas pontas. Ao desenhar um caminho, as chaves A e B vão para o começo e
// o fim dele (a camada passa a andar por onde a pessoa desenhou); depois,
// mexer na camada numa dessas chaves leva a ponta junto. Com "orientar", a
// rotação da chave B é a de A mais o quanto o caminho vira, para não haver
// pulo no quadro B. Não depende do navegador.
import { chaveAntes, chaveDepois, indices, pecaDe } from './projeto.js';
import { centro, progresso } from './render.js';
import { noCaminho, dividirCaminho } from './caminho.js';
import { inverterSentido } from './reamostrar.js';

// Onde o pivô da chave fica no nível (cena ou peça): x/y mais o pivô.
export function posicaoChave(ch, pecas) {
  const pivo = ch.peca ? pecaDe(pecas, ch.peca.id)?.origem ?? { x: 0, y: 0 } : centro(ch.formas);
  return { x: ch.transf.x + pivo.x, y: ch.transf.y + pivo.y };
}

// O trecho em que o quadro q está, se ele interpola até uma próxima chave:
// { a, b } (as chaves) ou null. É nele que um caminho pode ser desenhado.
export function trechoNoQuadro(camada, q) {
  const a = camada?.chaves[chaveAntes(camada, q)], j = chaveDepois(camada, q);
  return a?.interpolar && j >= 0 ? { a, b: camada.chaves[j] } : null;
}

// Quanto o caminho vira de ponta a ponta (graus).
export const giroDoCaminho = (cam) => noCaminho(cam, 1).ang - noCaminho(cam, 0).ang;

const moverPara = (pt, alvo) => { pt.x = alvo.x; pt.y = alvo.y; };

// Põe as pontas de cada caminho da camada nas chaves e acerta a rotação de B
// quando há orientar. Chamado depois de cada mudança no editor.
export function encaixarCaminhos(camada, pecas) {
  for (const i of indices(camada)) {
    const a = camada.chaves[i], j = chaveDepois(camada, i);
    if (!a.caminho || !a.interpolar || j < 0) continue;
    const b = camada.chaves[j];
    moverPara(a.caminho.pts[0], posicaoChave(a, pecas));
    moverPara(a.caminho.pts.at(-1), posicaoChave(b, pecas));
    if (a.caminho.orientar) b.transf.rot = a.transf.rot + giroDoCaminho(a.caminho);
  }
}

// Caminho novo (pontos no nível) para o trecho do quadro q. Se a pessoa
// desenhou do lado de B para o lado de A, o caminho é virado. As chaves A e
// B vão para as pontas. Devolve um texto de erro ou null.
export function definirCaminho(camada, q, pts, pecas) {
  const tr = trechoNoQuadro(camada, q);
  if (!tr) return 'O caminho vale entre duas chaves: ligue "Interpolar até a próxima chave" e tenha uma chave depois desta.';
  if (pts.length < 2) return 'O caminho precisa de ao menos dois pontos.';
  const pa = posicaoChave(tr.a, pecas), pb = posicaoChave(tr.b, pecas), d = (p, r) => Math.hypot(p.x - r.x, p.y - r.y);
  if (d(pts[0], pb) + d(pts.at(-1), pa) < d(pts[0], pa) + d(pts.at(-1), pb)) pts = inverterSentido(pts);
  tr.a.caminho = { pts, orientar: tr.a.caminho?.orientar ?? false };
  for (const [ch, de, para] of [[tr.a, pa, pts[0]], [tr.b, pb, pts.at(-1)]]) { ch.transf.x += para.x - de.x; ch.transf.y += para.y - de.y; }
  encaixarCaminhos(camada, pecas);
  return null;
}

// Liga ou desliga "orientar". Desligar tira de B o giro que ligar pôs.
export function mudarOrientar(camada, q, ligar) {
  const tr = trechoNoQuadro(camada, q), cam = tr?.a.caminho;
  if (!cam || cam.orientar === ligar) return;
  cam.orientar = ligar;
  tr.b.transf.rot = ligar ? tr.a.transf.rot + giroDoCaminho(cam) : tr.b.transf.rot - giroDoCaminho(cam);
}

// Apaga o caminho: as chaves ficam onde estão e a camada volta a ir reto.
export function apagarCaminho(camada, q) {
  const tr = trechoNoQuadro(camada, q);
  if (!tr?.a.caminho) return;
  mudarOrientar(camada, q, false);
  delete tr.a.caminho;
}

// Chave nova no quadro q (já criada), no meio de um trecho com caminho que
// começa na chave do quadro i: o caminho é dividido onde a camada está
// agora. A fica com o começo e a chave nova com o resto (e o orientar).
export function dividirTrecho(camada, i, q) {
  const a = camada.chaves[i], j = chaveDepois(camada, q), nova = camada.chaves[q];
  if (!a?.caminho || !a.interpolar || j < 0 || i >= q || !nova) return;
  const t = progresso(a, q - i, j - i);
  if (!(t > 0 && t < 1)) return; // suavização que recua ou passa do ponto: fica como está
  const [comeco, resto] = dividirCaminho(a.caminho, t);
  nova.caminho = { ...a.caminho, pts: resto };
  a.caminho = { ...a.caminho, pts: comeco };
}
