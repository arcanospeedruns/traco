// Desenho e interpolação. Não mexe na tela do editor: recebe um contexto de
// Canvas 2D e desenha. O mesmo arquivo vai dentro do HTML exportado.
import { chaveAntes, chaveDepois } from './projeto.js';
import { IDENTIDADE, transladar, girar, escalar } from './matriz.js';

// Toda forma é um caminho de curvas de Bézier cúbicas. Cada ponto tem uma
// alça (hx, hy): a curva sai do ponto na direção +alça e chega nele vindo de
// -alça. Alça zero dá canto reto (retângulo, linha poligonal).
export function caminho(ctx, f) {
  const p = f.pts;
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  const n = f.fechado ? p.length : p.length - 1;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    ctx.bezierCurveTo(a.x + a.hx, a.y + a.hy, b.x - b.hx, b.y - b.hy, b.x, b.y);
  }
  if (f.fechado) ctx.closePath();
}

export function desenharForma(ctx, f) {
  caminho(ctx, f);
  if (f.preench) { ctx.fillStyle = f.preench; ctx.fill(); }
  if (f.esp > 0) {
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
  const canal = (s) => Math.round(mistura((ca >> s) & 255, (cb >> s) & 255, t)) << s;
  return '#' + (canal(16) | canal(8) | canal(0)).toString(16).padStart(6, '0');
}

// Interpolação de forma: só quando as duas formas têm o mesmo número de pontos.
const compativeis = (a, b) => a.length === b.length && a.every((f, i) => f.pts.length === b[i].pts.length);
const misturaForma = (a, b, t) => ({
  ...a,
  pts: a.pts.map((p, i) => ({ x: mistura(p.x, b.pts[i].x, t), y: mistura(p.y, b.pts[i].y, t), hx: mistura(p.hx, b.pts[i].hx, t), hy: mistura(p.hy, b.pts[i].hy, t) })),
  traco: misturaCor(a.traco, b.traco, t), preench: misturaCor(a.preench, b.preench, t), esp: mistura(a.esp, b.esp, t),
});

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
  const formas = compativeis(a.formas, b.formas) ? a.formas.map((f, n) => misturaForma(f, b.formas[n], t)) : a.formas;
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
