// Ferramentas da tela. Cada uma responde a baixo/arrastar/cima (mouse ou
// caneta) e pode desenhar uma prévia. Os pontos chegam em coordenadas do
// palco e são convertidos para as da camada, que pode estar movida ou girada.
import { copiar, chaveAntes } from './projeto.js';
import { estadoCamada, matriz, caminho } from './render.js';
import { inverter, aplicar } from './matriz.js';

const K = 0.5523; // alça que faz um quarto de círculo com Bézier cúbica
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ponto = (x, y, hx = 0, hy = 0) => ({ x, y, hx, hy });

const camadaAtual = (ed) => ed.projeto.camadas[ed.camada];
const estadoAtual = (ed) => estadoCamada(camadaAtual(ed), ed.q) ?? { formas: [], transf: { x: 0, y: 0, rot: 0, escala: 1, alfa: 1 }, pivo: { x: 0, y: 0 } };
export const matrizAtual = (ed) => matriz(estadoAtual(ed));
const local = (ed, p) => aplicar(inverter(matrizAtual(ed)), p);

// Garante um quadro-chave no quadro atual. Se não houver, cria um com o que
// a camada mostra agora (como a tecla F6 do editor).
export function chaveEditavel(ed) {
  const c = camadaAtual(ed);
  if (!c.chaves[ed.q]) {
    const e = estadoAtual(ed), antes = c.chaves[chaveAntes(c, ed.q)];
    c.chaves[ed.q] = { formas: copiar(e.formas), transf: { ...e.transf }, interpolar: antes?.interpolar ?? false, suavizar: antes?.suavizar ?? 'linear' };
  }
  return c.chaves[ed.q];
}

// Índice da forma sob o ponto p (a de cima primeiro), ou -1.
export function acharForma(ed, p) {
  const { ctx } = ed, formas = estadoAtual(ed).formas;
  ctx.save();
  ctx.setTransform(...matrizAtual(ed));
  let achou = -1;
  for (let i = formas.length - 1; i >= 0 && achou < 0; i--) {
    caminho(ctx, formas[i]);
    ctx.lineWidth = Math.max(formas[i].esp, 10);
    if ((formas[i].preench && ctx.isPointInPath(p.x, p.y)) || ctx.isPointInStroke(p.x, p.y)) achou = i;
  }
  ctx.restore();
  return achou;
}

function adicionar(ed, forma) {
  ed.antesDeMudar();
  const chave = chaveEditavel(ed);
  chave.formas.push(forma);
  ed.sel = chave.formas.length - 1;
  ed.atualizar();
}

const novaForma = (ed, pts, fechado) => ({ pts, fechado, traco: ed.traco, esp: ed.esp, preench: fechado ? ed.preench : null });

function retangulo(a, b) {
  return [ponto(a.x, a.y), ponto(b.x, a.y), ponto(b.x, b.y), ponto(a.x, b.y)];
}
function elipse(a, b) {
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
  return [ponto(cx + rx, cy, 0, K * ry), ponto(cx, cy + ry, -K * rx, 0), ponto(cx - rx, cy, 0, -K * ry), ponto(cx, cy - ry, K * rx, 0)];
}

// Ferramenta de arrastar para criar uma forma (retângulo ou elipse).
function arrastarForma(gerar) {
  let a = null, b = null;
  return {
    baixo(ed, p) { a = b = local(ed, p); },
    arrastar(ed, p) { b = local(ed, p); },
    cima(ed) { if (a && dist(a, b) > 3) adicionar(ed, novaForma(ed, gerar(a, b), true)); a = null; },
    previa(ctx, ed) { if (a) { caminho(ctx, { pts: gerar(a, b), fechado: true }); ctx.stroke(); } },
  };
}

export const ferramentas = {
  // Seleciona e arrasta uma forma. Na forma já selecionada, arrastar um dos
  // quadradinhos move só aquele ponto (é assim que se prepara uma
  // interpolação de forma). Delete apaga a selecionada (main.js).
  selecionar: (() => {
    let ultimo = null, mudou = false, no = -1;
    return {
      baixo(ed, p) {
        const l = local(ed, p), atual = estadoAtual(ed).formas[ed.sel];
        no = atual ? atual.pts.findIndex((q) => dist(q, l) < 6) : -1;
        if (no < 0) ed.sel = acharForma(ed, p);
        ultimo = ed.sel >= 0 ? l : null; mudou = false;
      },
      arrastar(ed, p) {
        if (!ultimo) return;
        if (!mudou) { ed.antesDeMudar(); mudou = true; }
        const agora = local(ed, p), dx = agora.x - ultimo.x, dy = agora.y - ultimo.y;
        const pts = chaveEditavel(ed).formas[ed.sel].pts;
        (no >= 0 ? [pts[no]] : pts).forEach((q) => { q.x += dx; q.y += dy; });
        ultimo = agora;
      },
      cima() { ultimo = null; },
    };
  })(),

  // Move a camada inteira: muda x/y do quadro-chave. É o que se interpola.
  mover: (() => {
    let inicio = null, x0 = 0, y0 = 0;
    return {
      baixo(ed, p) { ed.antesDeMudar(); const t = chaveEditavel(ed).transf; inicio = p; x0 = t.x; y0 = t.y; },
      arrastar(ed, p) { if (!inicio) return; const t = chaveEditavel(ed).transf; t.x = x0 + p.x - inicio.x; t.y = y0 + p.y - inicio.y; },
      cima() { inicio = null; },
    };
  })(),

  // Caneta Bézier: clique cria um ponto reto; clique e arraste cria um ponto
  // com alça (curva). Clicar no primeiro ponto fecha; Enter ou Esc termina.
  caneta: (() => {
    let pts = [], puxando = false;
    const terminar = (ed, fechado) => { if (pts.length >= 2) adicionar(ed, novaForma(ed, pts, fechado)); pts = []; };
    return {
      baixo(ed, p) {
        const l = local(ed, p);
        if (pts.length > 2 && dist(l, pts[0]) < 8) return terminar(ed, true);
        pts.push(ponto(l.x, l.y)); puxando = true;
      },
      arrastar(ed, p) { if (!puxando) return; const l = local(ed, p), u = pts.at(-1); u.hx = (l.x - u.x) / 3; u.hy = (l.y - u.y) / 3; },
      cima() { puxando = false; },
      terminar(ed) { terminar(ed, false); },
      previa(ctx) {
        if (!pts.length) return;
        caminho(ctx, { pts, fechado: false }); ctx.stroke();
        pts.forEach((q) => ctx.strokeRect(q.x - 3, q.y - 3, 6, 6));
      },
    };
  })(),

  // Pincel: guarda os pontos do traço e calcula alças suaves (Catmull-Rom).
  pincel: (() => {
    let pts = null;
    return {
      baixo(ed, p) { pts = [local(ed, p)]; },
      arrastar(ed, p) { const l = local(ed, p); if (pts && dist(l, pts.at(-1)) >= 4) pts.push(l); },
      cima(ed) {
        if (!pts) return;
        if (pts.length === 1) pts.push({ x: pts[0].x + 0.5, y: pts[0].y });
        const suaves = pts.map((q, i) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
          return ponto(q.x, q.y, (b.x - a.x) / 6, (b.y - a.y) / 6);
        });
        adicionar(ed, novaForma(ed, suaves, false));
        pts = null;
      },
      previa(ctx) { if (pts) { caminho(ctx, { pts: pts.map((q) => ponto(q.x, q.y)), fechado: false }); ctx.stroke(); } },
    };
  })(),

  retangulo: arrastarForma(retangulo),
  elipse: arrastarForma(elipse),

  // Balde: pinta o preenchimento da forma clicada.
  balde: {
    baixo(ed, p) {
      const i = acharForma(ed, p);
      if (i < 0) return;
      ed.antesDeMudar();
      chaveEditavel(ed).formas[i].preench = ed.preench;
      ed.atualizar();
    },
  },

  // Borracha: apaga a forma clicada.
  borracha: {
    baixo(ed, p) {
      const i = acharForma(ed, p);
      if (i < 0) return;
      ed.antesDeMudar();
      chaveEditavel(ed).formas.splice(i, 1);
      ed.sel = -1;
      ed.atualizar();
    },
  },
};
