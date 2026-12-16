// Desenho e interpolação. Não mexe na tela do editor: recebe um contexto de
// Canvas 2D e desenha. O mesmo arquivo vai dentro do HTML exportado.
import { chaveAntes, chaveDepois, indices, tempoPeca, pecaDe } from './projeto.js';
import { IDENTIDADE, transladar, girar, escalar } from './matriz.js';
import { formasIguais } from './reamostrar.js';
import { curvaDoCaminho, noCaminho } from './caminho.js';

// Toda forma é um caminho de curvas de Bézier cúbicas. Cada ponto tem uma
// alça (hx, hy): a curva sai do ponto na direção +alça e chega nele vindo de
// -alça. Alça zero dá canto reto (retângulo, linha poligonal). Opcional: ex, ey
// é uma alça de entrada diferente da de saída (a curva chega vindo de -e).
// segmentos(f) dá cada trecho como [c1x, c1y, c2x, c2y, x, y].
export function segmentos(f) {
  const p = f.pts, n = f.fechado ? p.length : p.length - 1, segs = [];
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    segs.push([a.x + a.hx, a.y + a.hy, b.x - (b.ex ?? b.hx), b.y - (b.ey ?? b.hy), b.x, b.y]);
  }
  return segs;
}

export function caminho(ctx, f) {
  ctx.beginPath();
  ctx.moveTo(f.pts[0].x, f.pts[0].y);
  for (const s of segmentos(f)) ctx.bezierCurveTo(...s);
  if (f.fechado) ctx.closePath();
}

export function desenharForma(ctx, f) {
  caminho(ctx, f);
  if (f.preench) { ctx.fillStyle = f.preench; ctx.fill(); }
  if (f.esp > 0 && f.traco) {
    ctx.strokeStyle = f.traco; ctx.lineWidth = f.esp;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

// Curvas de suavização (t de 0 a 1). Os nomes seguem os princípios da
// animação, os mesmos dos blocos do Animablocos.
export const SUAVIZACOES = {
  linear: (t) => t,
  entrada: (t) => t * t * t,                       // começa devagar (slow in)
  saida: (t) => 1 - (1 - t) ** 3,                  // termina devagar (slow out)
  ambos: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  antecipacao: (t) => t * t * (2.7 * t - 1.7),     // recua antes de ir
  continuidade: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, // passa do ponto e volta
};

const mistura = (a, b, t) => a + (b - a) * t;
function misturaCor(a, b, t) {
  if (!a || !b) return t < 0.5 ? a : b;
  const ca = parseInt(a.slice(1), 16), cb = parseInt(b.slice(1), 16);
  const canal = (s) => Math.max(0, Math.min(255, Math.round(mistura((ca >> s) & 255, (cb >> s) & 255, t)))) << s;
  return '#' + (canal(16) | canal(8) | canal(0)).toString(16).padStart(6, '0');
}

// Mistura duas formas com o mesmo número de pontos, ponto a ponto.
function misturaForma(a, b, t) {
  const pts = a.pts.map((p, i) => {
    const q = b.pts[i], r = { x: mistura(p.x, q.x, t), y: mistura(p.y, q.y, t), hx: mistura(p.hx, q.hx, t), hy: mistura(p.hy, q.hy, t) };
    if (p.ex !== undefined || q.ex !== undefined) { r.ex = mistura(p.ex ?? p.hx, q.ex ?? q.hx, t); r.ey = mistura(p.ey ?? p.hy, q.ey ?? q.hy, t); }
    return r;
  });
  return { ...a, pts, traco: misturaCor(a.traco, b.traco, t), preench: misturaCor(a.preench, b.preench, t), esp: mistura(a.esp, b.esp, t) };
}

// Interpolação de forma: só quando as duas chaves têm o mesmo número de
// formas. A forma i de A vira a forma i de B; se os números de pontos forem
// diferentes, reamostrar.js iguala os dois lados (resultado guardado em cache).
// Com números de formas diferentes, a camada mostra as formas de A e só a
// transformação anda.
export function misturarFormas(A, B, t) {
  if (A.length !== B.length) return A;
  return A.map((a, i) => misturaForma(...formasIguais(a, B[i]), t));
}

// Centro das formas: a camada gira e muda de escala em volta dele.
export function centro(formas) {
  const pts = formas.flatMap((f) => f.pts);
  if (!pts.length) return { x: 0, y: 0 };
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

// Uma peça dentro de outra só é desenhada até esta profundidade. Abrir o
// projeto já tira ciclos (carregar.js); isto é só uma segurança.
export const PROFUNDIDADE_MAXIMA = 8;

// O que a chave ch mostra d quadros depois de começar: formas e pivô, ou a
// peça (id e quadro de dentro dela). O pivô da peça é a origem dela, fixa,
// para a rotação não tremer quando o desenho de dentro muda.
function conteudoChave(ch, d, pecas) {
  if (!ch.peca) return { formas: ch.formas, pivo: centro(ch.formas) };
  const p = pecaDe(pecas, ch.peca.id);
  return { formas: [], pivo: p?.origem ?? { x: 0, y: 0 }, peca: { id: ch.peca.id, q: tempoPeca(ch.peca, d, p?.quadros ?? 1) } };
}

// Progresso (t, de 0 a 1, já suavizado) d quadros depois da chave a, num
// trecho de n quadros até a chave seguinte.
export const progresso = (a, d, n) => (SUAVIZACOES[a.suavizar] ?? SUAVIZACOES.linear)(d / n);

// Pivô da chave k: o centro das formas ou a origem da peça. Uma chave sem
// desenho (F7) usa o da última chave antes dela que tem desenho, para a
// interpolação e o caminho de movimento não irem para o canto (0, 0).
export function pivoDaChave(camada, k, pecas) {
  for (const i of [k, ...indices(camada).filter((i) => i < k).reverse()]) {
    const ch = camada.chaves[i];
    if (ch.peca) return pecaDe(pecas, ch.peca.id)?.origem ?? { x: 0, y: 0 };
    if (ch.formas.length) return centro(ch.formas);
  }
  return { x: 0, y: 0 };
}

// Onde fica o pivô da chave k no nível (cena ou peça): x/y mais o pivô.
export function posicaoChave(camada, k, pecas) {
  const t = camada.chaves[k].transf, pivo = pivoDaChave(camada, k, pecas);
  return { x: t.x + pivo.x, y: t.y + pivo.y };
}

// Curva do caminho de movimento que começa na chave i (caminho.js), se ele
// vale: a chave tem caminho, interpola e há uma chave depois. Senão, null.
export function curvaDoTrecho(camada, i, pecas, j = chaveDepois(camada, i)) {
  const a = camada.chaves[i];
  if (!a?.caminho || !a.interpolar || j < 0) return null;
  return curvaDoCaminho(a.caminho, posicaoChave(camada, i, pecas), posicaoChave(camada, j, pecas));
}

// Ângulo entre −180 e 180.
const embrulhar = (a) => a - 360 * Math.round(a / 360);

// Orientar pelo caminho: a rotação guardada numa chave passa a contar a
// partir da direção do caminho (0 = alinhada com ele). Vale a direção de
// chegada, se o trecho que termina na chave orienta; senão a de saída, se o
// trecho que começa nela orienta. Devolve quanto somar à rotação guardada
// da chave i (0 sem orientar). h: a chave antes de i.
export function giroNaChave(camada, i, pecas, h = chaveAntes(camada, i - 1)) {
  const chega = h >= 0 && camada.chaves[h].caminho?.orientar ? curvaDoTrecho(camada, h, pecas, i) : null;
  if (chega) return embrulhar(chega.amostras.at(-1).ang);
  const sai = camada.chaves[i].caminho?.orientar ? curvaDoTrecho(camada, i, pecas) : null;
  return sai ? sai.amostras[0].ang : 0;
}

// O que a camada mostra no quadro q: formas (ou peça), transformação e pivô.
// pecas: projeto.pecas, para as chaves que mostram uma peça.
// Com caminho (caminho.js), x/y continuam indo de A a B e somam a diferença
// entre a curva e a reta de A a B: o pivô anda sobre a curva. Com orientar,
// a rotação é a direção da curva mais a rotação de A (relativa à direção de
// saída) indo até a de B (relativa à de chegada): sem pulo em A nem em B.
export function estadoCamada(camada, q, pecas) {
  const i = chaveAntes(camada, q);
  if (i < 0) return null;
  const a = camada.chaves[i], j = chaveDepois(camada, q), ca = conteudoChave(a, q - i, pecas);
  const giroA = giroNaChave(camada, i, pecas);
  // No próprio quadro-chave mostra a chave como ela é (é ela que se edita).
  if (!a.interpolar || j < 0 || q === i) return { ...ca, transf: giroA ? { ...a.transf, rot: a.transf.rot + giroA } : a.transf };
  const b = camada.chaves[j];
  const t = progresso(a, q - i, j - i);
  const transf = { ...a.transf };
  for (const k in transf) transf[k] = mistura(a.transf[k], b.transf[k], t);
  const curva = curvaDoTrecho(camada, i, pecas, j), p = curva && noCaminho(curva, t);
  if (p) {
    const pa = curva.pts[0], pb = curva.pts.at(-1);
    transf.x += p.x - mistura(pa.x, pb.x, t);
    transf.y += p.y - mistura(pa.y, pb.y, t);
  }
  if (p && a.caminho.orientar) transf.rot = p.ang + mistura(a.transf.rot + giroA - curva.amostras[0].ang, b.transf.rot, t);
  else {
    const giroB = giroNaChave(camada, j, pecas, i);
    if (giroA || giroB) transf.rot = mistura(a.transf.rot + giroA, b.transf.rot + giroB, t);
  }
  // Com peça de um dos lados só a transformação anda; o conteúdo é o de A
  // (o tempo de dentro da peça continua correndo).
  if (a.peca || b.peca) return { ...ca, transf };
  const formas = misturarFormas(a.formas, b.formas, t);
  const pa = pivoDaChave(camada, i, pecas), pb = pivoDaChave(camada, j, pecas);
  return { formas, transf, pivo: { x: mistura(pa.x, pb.x, t), y: mistura(pa.y, pb.y, t) } };
}

// Matriz da camada ([a,b,c,d,e,f], ver matriz.js): move para (x, y) e
// gira/escala em volta do pivô.
export function matriz(e) {
  const { x, y, rot, escala: s } = e.transf;
  return transladar(escalar(girar(transladar(IDENTIDADE, x + e.pivo.x, y + e.pivo.y), rot), s), -e.pivo.x, -e.pivo.y);
}

// pecas: projeto.pecas (pode faltar se o projeto não tem peças).
// prof: quantas peças já estão abertas por fora desta camada.
export function desenharCamada(ctx, camada, q, pecas, alfa = 1, prof = 0) {
  const e = estadoCamada(camada, q, pecas);
  if (!e || !camada.visivel) return;
  ctx.save();
  ctx.transform(...matriz(e));
  const a = alfa * Math.max(0, Math.min(1, e.transf.alfa));
  if (e.peca) {
    const p = pecaDe(pecas, e.peca.id);
    if (p && prof < PROFUNDIDADE_MAXIMA) desenharCamadas(ctx, p, e.peca.q, pecas, a, prof + 1);
  } else {
    ctx.globalAlpha = a;
    e.formas.forEach((f) => desenharForma(ctx, f));
  }
  ctx.restore();
}

// Desenha as camadas de trás para a frente (a camada 0 fica por cima).
// alvo é o projeto ou uma peça (os dois têm camadas); pecas é sempre a do
// projeto.
export function desenharCamadas(ctx, alvo, q, pecas, alfa = 1, prof = 0) {
  for (let i = alvo.camadas.length - 1; i >= 0; i--) desenharCamada(ctx, alvo.camadas[i], q, pecas, alfa, prof);
}

export function desenharQuadro(ctx, projeto, q) {
  ctx.fillStyle = projeto.fundo;
  ctx.fillRect(0, 0, projeto.largura, projeto.altura);
  desenharCamadas(ctx, projeto, q, projeto.pecas);
}
