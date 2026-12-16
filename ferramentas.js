// Ferramentas da tela. Cada uma responde a baixo/arrastar/cima (mouse ou
// caneta) e pode desenhar uma prévia. Os pontos chegam em coordenadas do
// palco e são convertidos para as da camada, que pode estar movida ou girada.
// Dentro de uma peça, "camada" é uma camada da peça (ed.alvo()) e a matriz
// leva junto a da instância por fora (ed.contexto()).
import { copiar, chaveAntes } from './projeto.js';
import { estadoCamada, matriz, caminho } from './render.js';
import { inverter, aplicar, multiplicar } from './matriz.js';
import { ponto, retangulo, elipse } from './formas.js';
import { caixaInstancia } from './pecas.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// n: número da camada (padrão: a atual).
const camadaAtual = (ed, n = ed.camada) => ed.alvo().camadas[n];
export const estadoAtual = (ed, n) => estadoCamada(camadaAtual(ed, n), ed.q, ed.projeto.pecas) ?? { formas: [], transf: { x: 0, y: 0, rot: 0, escala: 1, alfa: 1 }, pivo: { x: 0, y: 0 } };
export const matrizAtual = (ed, n) => multiplicar(ed.contexto(), matriz(estadoAtual(ed, n)));
const local = (ed, p, n) => aplicar(inverter(matrizAtual(ed, n)), p);
// Ponto nas coordenadas do nível em edição (cena ou peça), antes da camada.
export const noNivel = (ed, p) => aplicar(inverter(ed.contexto()), p);

// Garante um quadro-chave no quadro atual. Se não houver, cria um com o que
// a camada mostra agora (como a tecla F6 do editor). Uma peça continua do
// quadro de dentro em que estava (a não ser parada), para não pular.
export function chaveEditavel(ed) {
  const c = camadaAtual(ed);
  if (!c.chaves[ed.q]) {
    const e = estadoAtual(ed), antes = c.chaves[chaveAntes(c, ed.q)];
    c.chaves[ed.q] = { formas: copiar(e.formas), transf: { ...e.transf }, interpolar: antes?.interpolar ?? false, suavizar: antes?.suavizar ?? 'linear' };
    if (antes?.peca && e.peca) c.chaves[ed.q].peca = { ...antes.peca, inicio: antes.peca.modo === 'parada' ? antes.peca.inicio : e.peca.q };
  }
  return c.chaves[ed.q];
}

// A peça que a camada n mostra está sob o ponto p (do palco)? Usa a caixa
// do desenho da peça, com uma folga.
export function naInstancia(ed, p, n = ed.camada) {
  const cx = caixaInstancia(estadoAtual(ed, n), ed.projeto.pecas), l = local(ed, p, n), folga = 4;
  return !!cx && l.x >= cx.x0 - folga && l.x <= cx.x1 + folga && l.y >= cx.y0 - folga && l.y <= cx.y1 + folga;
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
  if (estadoAtual(ed).peca) return ed.avisar?.('Esta camada mostra uma peça. Dê dois cliques nela (com Selecionar) para desenhar dentro, ou desenhe em outra camada.');
  ed.antesDeMudar();
  const chave = chaveEditavel(ed);
  chave.formas.push(forma);
  ed.sel = chave.formas.length - 1;
  ed.atualizar();
}

const novaForma = (ed, pts, fechado) => ({ pts, fechado, traco: ed.traco, esp: ed.esp, preench: fechado ? ed.preench : null });

// Pontos das formas de arrastar, do canto a ao canto b (formas.js).
const ptsRetangulo = (a, b) => retangulo(a.x, a.y, b.x - a.x, b.y - a.y).pts;
const ptsElipse = (a, b) => elipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2).pts;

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
  // Uma peça se seleciona inteira (ed.sel = 0) e arrastar muda x/y da chave,
  // como a ferramenta Mover.
  selecionar: (() => {
    let ultimo = null, mudou = false, no = -1, peca = false;
    return {
      baixo(ed, p) {
        peca = !!estadoAtual(ed).peca;
        if (peca) { ed.sel = naInstancia(ed, p) ? 0 : -1; ultimo = ed.sel >= 0 ? noNivel(ed, p) : null; mudou = false; return; }
        const l = local(ed, p), atual = estadoAtual(ed).formas[ed.sel];
        no = atual ? atual.pts.findIndex((q) => dist(q, l) < 6) : -1;
        if (no < 0) ed.sel = acharForma(ed, p);
        ultimo = ed.sel >= 0 ? l : null; mudou = false;
      },
      arrastar(ed, p) {
        if (!ultimo) return;
        if (!mudou) { ed.antesDeMudar(); mudou = true; }
        if (peca) {
          const agora = noNivel(ed, p), t = chaveEditavel(ed).transf;
          t.x += agora.x - ultimo.x; t.y += agora.y - ultimo.y; ultimo = agora;
          return;
        }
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
      baixo(ed, p) { ed.antesDeMudar(); const t = chaveEditavel(ed).transf; inicio = noNivel(ed, p); x0 = t.x; y0 = t.y; },
      arrastar(ed, p) { if (!inicio) return; const t = chaveEditavel(ed).transf, l = noNivel(ed, p); t.x = x0 + l.x - inicio.x; t.y = y0 + l.y - inicio.y; },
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
      pendente: () => pts.length > 0,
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

  retangulo: arrastarForma(ptsRetangulo),
  elipse: arrastarForma(ptsElipse),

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
