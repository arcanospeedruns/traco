// Desenho e interpolação. Não mexe na tela do editor: recebe um contexto de
// Canvas 2D e desenha. O mesmo arquivo vai dentro do HTML exportado.
import { chaveAntes, chaveDepois } from './projeto.js';
import { IDENTIDADE, transladar, girar, escalar } from './matriz.js';
import { igualarFormas } from './reamostrar.js';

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

// Forma encolhida até virar um ponto no próprio centro, sem traço.
const recolhida = (f) => { const c = centro([f]); return { ...f, esp: 0, pts: f.pts.map(() => ({ x: c.x, y: c.y, hx: 0, hy: 0 })) }; };

// Interpolação de forma: a forma i da chave A vira a forma i da chave B. Com
// números de pontos diferentes, reamostrar.js iguala os dois lados. Forma que
// só existe em A encolhe até sumir no próprio centro; forma que só existe em B
// cresce a partir do próprio centro.
export function misturarFormas(A, B, t) {
  const formas = [];
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const [a, b] = igualarFormas(A[i] ?? recolhida(B[i]), B[i] ?? recolhida(A[i]));
    formas.push(misturaForma(a, b, t));
  }
  return formas;
}

// Centro das formas: a camada gira e muda de escala em volta dele.
export function centro(formas) {
  const pts = formas.flatMap((f) => f.pts);
  if (!pts.length) return { x: 0, y: 0 };
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

// O que a camada mostra no quadro q: formas, transformação e pivô.
export function estadoCamada(camada, q) {
  const i = chaveAntes(camada, q);
  if (i < 0) return null;
  const a = camada.chaves[i], j = chaveDepois(camada, q);
  if (!a.interpolar || j < 0) return { formas: a.formas, transf: a.transf, pivo: centro(a.formas) };
  const b = camada.chaves[j];
  const t = (SUAVIZACOES[a.suavizar] ?? SUAVIZACOES.linear)((q - i) / (j - i));
  const transf = { ...a.transf };
  for (const k in transf) transf[k] = mistura(a.transf[k], b.transf[k], t);
  const formas = misturarFormas(a.formas, b.formas, t);
  const ca = centro(a.formas), cb = centro(b.formas);
  return { formas, transf, pivo: { x: mistura(ca.x, cb.x, t), y: mistura(ca.y, cb.y, t) } };
}

// Matriz da camada ([a,b,c,d,e,f], ver matriz.js): move para (x, y) e
// gira/escala em volta do pivô.
export function matriz(e) {
  const { x, y, rot, escala: s } = e.transf;
  return transladar(escalar(girar(transladar(IDENTIDADE, x + e.pivo.x, y + e.pivo.y), rot), s), -e.pivo.x, -e.pivo.y);
}

export function desenharCamada(ctx, camada, q, alfa = 1) {
  const e = estadoCamada(camada, q);
  if (!e || !camada.visivel) return;
  ctx.save();
  ctx.transform(...matriz(e));
  ctx.globalAlpha = alfa * Math.max(0, Math.min(1, e.transf.alfa));
  e.formas.forEach((f) => desenharForma(ctx, f));
  ctx.restore();
}

// Desenha as camadas de trás para a frente (a camada 0 fica por cima).
export function desenharCamadas(ctx, projeto, q, alfa = 1) {
  for (let i = projeto.camadas.length - 1; i >= 0; i--) desenharCamada(ctx, projeto.camadas[i], q, alfa);
}

export function desenharQuadro(ctx, projeto, q) {
  ctx.fillStyle = projeto.fundo;
  ctx.fillRect(0, 0, projeto.largura, projeto.altura);
  desenharCamadas(ctx, projeto, q);
}
