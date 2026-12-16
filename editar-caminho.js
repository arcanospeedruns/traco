// O caminho de movimento no editor. Como as pontas da curva são as próprias
// chaves A e B (caminho.js), mover uma chave já leva a curva junto, e trocar
// qual é a chave B do trecho (apagar uma chave, cortar quadros) só faz a
// curva ir até a nova B. Aqui ficam as ações: desenhar, orientar, apagar e
// dividir o caminho numa chave nova. Não depende do navegador.
import { chaveAntes, chaveDepois } from './projeto.js';
import { progresso, posicaoChave, curvaDoTrecho, giroNaChave } from './render.js';
import { guardarCaminho, dividirCaminho, noCaminho, pontoComAlcas } from './caminho.js';
import { inverterSentido } from './reamostrar.js';

// O trecho em que o quadro q está, se ele interpola até uma próxima chave:
// { i, j, a, b } (índices e chaves) ou null. É nele que um caminho pode ser
// desenhado.
export function trechoNoQuadro(camada, q) {
  const i = chaveAntes(camada, q), a = camada?.chaves[i], j = chaveDepois(camada, q);
  return a?.interpolar && j >= 0 ? { i, j, a, b: camada.chaves[j] } : null;
}

// O trecho cujo caminho a seta mostra e edita no quadro q: o do trecho
// atual ou, num quadro-chave sem caminho próprio, o do trecho que chega nele.
export function trechoEditavel(camada, q) {
  const tr = trechoNoQuadro(camada, q);
  if (tr?.a.caminho || !camada?.chaves[q]) return tr?.a.caminho ? tr : null;
  const antes = trechoNoQuadro(camada, q - 1);
  return antes?.j === q && antes.a.caminho ? antes : null;
}

// A chave que guarda o caminho do quadro q (a chave de antes ou a dele),
// mesmo que o caminho não esteja valendo (Interpolar desligado ou sem chave
// depois): é ela que Orientar e Apagar mudam.
export const chaveComCaminho = (camada, q) => {
  const ch = camada?.chaves[chaveAntes(camada, q)];
  return ch?.caminho ? ch : null;
};

// Caminho novo (pontos no nível) para o trecho do quadro q. Se a pessoa
// desenhou do lado de B para o lado de A, o caminho é virado. As chaves A e
// B vão para as pontas do desenho (a camada passa a andar por onde a pessoa
// desenhou). Devolve um texto de erro ou null.
export function definirCaminho(camada, q, pts, pecas) {
  const tr = trechoNoQuadro(camada, q);
  if (!tr) return 'O caminho vale entre duas chaves: ligue "Interpolar até a próxima chave" e tenha uma chave depois desta.';
  if (pts.length < 2) return 'O caminho precisa de ao menos dois pontos.';
  const pa = posicaoChave(camada, tr.i, pecas), pb = posicaoChave(camada, tr.j, pecas), d = (p, r) => Math.hypot(p.x - r.x, p.y - r.y);
  if (d(pts[0], pb) + d(pts.at(-1), pa) < d(pts[0], pa) + d(pts.at(-1), pb)) pts = inverterSentido(pts);
  for (const [ch, de, para] of [[tr.a, pa, pts[0]], [tr.b, pb, pts.at(-1)]]) { ch.transf.x += para.x - de.x; ch.transf.y += para.y - de.y; }
  tr.a.caminho = guardarCaminho(pts, tr.a.caminho?.orientar ?? false);
  return null;
}

// Liga ou desliga "orientar". Só muda o caminho: as rotações guardadas nas
// chaves continuam as mesmas (render.js, giroNaChave).
export function mudarOrientar(camada, q, ligar) {
  const ch = chaveComCaminho(camada, q);
  if (ch) ch.caminho.orientar = ligar;
}

// Apaga o caminho (valendo ou não): as chaves ficam onde estão e a camada
// volta a ir reto.
export function apagarCaminho(camada, q) {
  const ch = chaveComCaminho(camada, q);
  if (ch) delete ch.caminho;
}

// Chave nova no quadro q (já criada com o que a camada mostrava, F6 ou F7),
// no meio de um trecho com caminho que começa na chave i: o caminho é
// dividido onde a camada estava, e o movimento continua o mesmo. A fica com
// o começo e a chave nova com o resto (e o orientar). Se a suavização tinha
// levado a camada para antes do começo (antecipação) ou depois do fim
// (continuidade), o caminho não é espremido: ganha um pedaço reto até ela.
export function dividirTrecho(camada, i, q, pecas) {
  const a = camada.chaves[i], nova = camada.chaves[q], j = chaveDepois(camada, q);
  if (!a?.caminho || !a.interpolar || j < 0 || i >= q || !nova) return;
  const orientar = !!a.caminho.orientar, t = progresso(a, q - i, j - i);
  // A curva e os giros de A e B de antes da chave nova.
  delete camada.chaves[q];
  const curva = curvaDoTrecho(camada, i, pecas, j), giros = [i, j].map((k) => giroNaChave(camada, k, pecas));
  camada.chaves[q] = nova;
  const pa = curva.pts[0], pb = curva.pts.at(-1), pm = posicaoChave(camada, q, pecas), reto = { x: 0, y: 0 };
  // Com orientar, a rotação da chave nova é guardada relativa à direção do
  // caminho nesse ponto (como a de qualquer chave orientada).
  if (orientar) nova.transf.rot -= noCaminho(curva, t).ang;
  if (t > 0 && t < 1) {
    const [comeco, resto] = dividirCaminho(curva, t);
    a.caminho = guardarCaminho(comeco, orientar, pa, pm);
    nova.caminho = guardarCaminho(resto, orientar, pm, pb);
  } else if (t <= 0) {
    // A → nova: reto (para trás); nova → B: pedaço reto até A e a curva toda.
    const pts = curva.pts.map((p) => ({ ...p }));
    pts[0] = pontoComAlcas(pa, { x: pa.hx, y: pa.hy }, reto);
    nova.caminho = guardarCaminho(t < 0 ? [{ ...pm, hx: 0, hy: 0 }, ...pts] : pts, orientar, pm, pb);
    delete a.caminho;
  } else {
    // A → nova: a curva toda e um pedaço reto de B até ela; nova → B: reto.
    const pts = curva.pts.map((p) => ({ ...p })), fim = pts.at(-1);
    pts[pts.length - 1] = pontoComAlcas(fim, reto, { x: fim.hx, y: fim.hy });
    a.caminho = guardarCaminho([...pts, { ...pm, hx: 0, hy: 0 }], orientar, pa, pm);
  }
  // A e B continuam com o giro que tinham (a rotação que aparece nelas não muda).
  [i, j].forEach((k, n) => {
    const d = giros[n] - giroNaChave(camada, k, pecas);
    if (Math.abs(d) > 1e-6) camada.chaves[k].transf.rot += d;
  });
}

// Alças que a seta arrasta no caminho editável do quadro q: os pontos do
// meio, as alças deles e as das pontas (as pontas em si são as chaves: para
// mudá-las, mova a camada). Cada uma: { tipo, m (índice no meio), x, y, de
// (de onde sai o risco da alça, no nível) }. Alça zero não aparece.
export function alcasDoCaminho(camada, q, pecas) {
  const tr = trechoEditavel(camada, q), curva = tr && curvaDoTrecho(camada, tr.i, pecas, tr.j);
  if (!curva) return [];
  const pts = curva.pts, ini = pts[0], fim = pts.at(-1), r = [];
  const alca = (tipo, m, de, vx, vy) => { if (Math.hypot(vx, vy) > 1e-6) r.push({ tipo, m, x: de.x + vx, y: de.y + vy, de }); };
  alca('saida', -1, ini, ini.hx, ini.hy);
  alca('chegada', -1, fim, -fim.hx, -fim.hy);
  pts.slice(1, -1).forEach((p, m) => {
    alca('saiDoPonto', m, p, p.hx, p.hy);
    alca('chegaNoPonto', m, p, -(p.ex ?? p.hx), -(p.ey ?? p.hy));
    r.push({ tipo: 'ponto', m, x: p.x, y: p.y });
  });
  return r;
}

// Leva a alça (de alcasDoCaminho) para o ponto l do nível. Num ponto liso
// (sem ex/ey), as duas alças andam juntas.
export function moverAlca(camada, q, alca, l) {
  const cam = trechoEditavel(camada, q)?.a.caminho, p = cam?.meio[alca.m];
  if (!cam) return;
  const dx = l.x - alca.x, dy = l.y - alca.y, v = alca.de && { x: l.x - alca.de.x, y: l.y - alca.de.y };
  if (alca.tipo === 'ponto') { p.x += dx; p.y += dy; }
  else if (alca.tipo === 'saida') cam.saida = v;
  else if (alca.tipo === 'chegada') cam.chegada = { x: -v.x, y: -v.y };
  else if (alca.tipo === 'saiDoPonto') Object.assign(p, { hx: v.x, hy: v.y });
  else if (p.ex !== undefined) Object.assign(p, { ex: -v.x, ey: -v.y });
  else Object.assign(p, { hx: -v.x, hy: -v.y });
  Object.assign(alca, { x: l.x, y: l.y });
}
