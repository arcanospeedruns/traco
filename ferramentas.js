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
import { dividirTrecho, alcasDoCaminho, moverAlca } from './editar-caminho.js';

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
// quadro de dentro em que estava (a não ser parada), para não pular. No
// meio de um caminho de movimento, o caminho é dividido na chave nova.
export function chaveEditavel(ed) {
  const c = camadaAtual(ed);
  if (!c.chaves[ed.q]) {
    const e = estadoAtual(ed), i = chaveAntes(c, ed.q), antes = c.chaves[i];
    c.chaves[ed.q] = { formas: copiar(e.formas), transf: { ...e.transf }, interpolar: antes?.interpolar ?? false, suavizar: antes?.suavizar ?? 'linear' };
    if (antes?.peca && e.peca) c.chaves[ed.q].peca = { ...antes.peca, inicio: antes.peca.modo === 'parada' ? antes.peca.inicio : e.peca.q };
    dividirTrecho(c, i, ed.q, ed.projeto.pecas);
  }
  return c.chaves[ed.q];
}

// A peça que a camada n mostra está sob o ponto p (do palco)? Usa a caixa
// do desenho da peça, com uma folga.
export function naInstancia(ed, p, n = ed.camada) {
  const cx = caixaInstancia(estadoAtual(ed, n), ed.projeto.pecas), l = local(ed, p, n), folga = 4;
  return !!cx && l.x >= cx.x0 - folga && l.x <= cx.x1 + folga && l.y >= cx.y0 - folga && l.y <= cx.y1 + folga;
}

// Índice da forma da camada n (padrão: a atual) sob o ponto p (a de cima
// primeiro), ou -1.
export function acharForma(ed, p, n) {
  const { ctx } = ed, formas = estadoAtual(ed, n).formas;
  ctx.save();
  ctx.setTransform(...matrizAtual(ed, n));
  let achou = -1;
  for (let i = formas.length - 1; i >= 0 && achou < 0; i--) {
    caminho(ctx, formas[i]);
    ctx.lineWidth = Math.max(formas[i].esp, 10);
    if ((formas[i].preench && ctx.isPointInPath(p.x, p.y)) || ctx.isPointInStroke(p.x, p.y)) achou = i;
  }
  ctx.restore();
  return achou;
}

// Camada que mostra uma peça não recebe desenho: avisa logo ao apertar o
// mouse (antes de a pessoa traçar à toa) e devolve true.
function naPeca(ed) {
  if (!estadoAtual(ed).peca) return false;
  ed.avisar?.('Esta camada mostra uma peça. Dê dois cliques nela com a seta (Selecionar) para desenhar dentro, ou desenhe em outra camada.');
  return true;
}

function adicionar(ed, forma) {
  if (naPeca(ed)) return;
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
    baixo(ed, p) { a = b = naPeca(ed) ? null : local(ed, p); },
    arrastar(ed, p) { if (a) b = local(ed, p); },
    cima(ed) { if (a && dist(a, b) > 3) adicionar(ed, novaForma(ed, gerar(a, b), true)); a = null; },
    previa(ctx, ed) { if (a) { caminho(ctx, { pts: gerar(a, b), fechado: true }); ctx.stroke(); } },
  };
}

// Alça do caminho de movimento (editar-caminho.js) sob o ponto p do palco,
// ou null. O raio é de uns 7 pixels na tela, com qualquer zoom. Camada
// escondida não mostra o caminho, então não o pega.
export function alcaSob(ed, p) {
  const c = camadaAtual(ed);
  if (!c?.visivel) return null;
  const [a, b] = ed.contexto(), tela = ed.ctx.canvas?.getBoundingClientRect?.().width || 0;
  const raio = (7 * (tela ? ed.ctx.canvas.width / tela : 1)) / Math.hypot(a, b), l = noNivel(ed, p);
  let melhor = null;
  for (const h of alcasDoCaminho(c, ed.q, ed.projeto.pecas)) if (dist(h, l) < raio && (!melhor || dist(h, l) < dist(melhor, l))) melhor = h;
  return melhor;
}

// Caneta Bézier, usada para formas e para o caminho de movimento.
// comecar(ed): pode começar aqui? converter: do palco para o espaço dos
// pontos. fechar: clicar no primeiro ponto fecha a forma. noNivel: a prévia
// é desenhada no espaço do nível, não no da camada.
function canetaBezier({ comecar, converter, fechar = false, noNivel: prevNoNivel = false, terminar: concluir }) {
  let pts = [], puxando = false;
  const terminar = (ed, fechado) => { const lista = pts; pts = []; if (lista.length >= 2) concluir(ed, lista, fechado); };
  return {
    baixo(ed, p) {
      if (!pts.length && !comecar(ed)) return;
      const l = converter(ed, p);
      if (fechar && pts.length > 2 && dist(l, pts[0]) < 8) return terminar(ed, true);
      if (pts.length >= 2 && dist(l, pts.at(-1)) < 4) return terminar(ed, false); // clicar de novo no último ponto termina
      pts.push(ponto(l.x, l.y)); puxando = true;
    },
    arrastar(ed, p) { if (!puxando) return; const l = converter(ed, p), u = pts.at(-1); u.hx = (l.x - u.x) / 3; u.hy = (l.y - u.y) / 3; },
    cima() { puxando = false; },
    terminar(ed) { terminar(ed, false); },
    pendente: () => pts.length > 0,
    previa(ctx, ed) {
      if (!pts.length) return;
      if (prevNoNivel) { ctx.setTransform(...ed.contexto()); ctx.strokeStyle = COR_CAMINHO; }
      caminho(ctx, { pts, fechado: false }); ctx.stroke();
      pts.forEach((q) => ctx.strokeRect(q.x - 3, q.y - 3, 6, 6));
    },
  };
}

// Cor do caminho de movimento na tela (não vai para as exportações).
export const COR_CAMINHO = '#6f8cff';

export const ferramentas = {
  // Seleciona e arrasta uma forma. Na forma já selecionada, arrastar um dos
  // quadradinhos move só aquele ponto (é assim que se prepara uma
  // interpolação de forma). Delete apaga a selecionada (main.js).
  // Uma peça se seleciona inteira (ed.sel = 0) e arrastar muda x/y da chave,
  // como a ferramenta Mover. Clicar numa peça de outra camada passa para
  // aquela camada. Os pontos do caminho de movimento (quadradinhos azuis) e
  // as alças deles também se arrastam.
  selecionar: (() => {
    let ultimo = null, inicio = null, no = -1, peca = false, alca = null;
    return {
      baixo(ed, p) {
        inicio = p; ultimo = null; no = -1;
        alca = alcaSob(ed, p);
        if (alca) { ultimo = noNivel(ed, p); return; }
        peca = !!estadoAtual(ed).peca;
        if (!peca) {
          const l = local(ed, p), atual = estadoAtual(ed).formas[ed.sel];
          no = atual ? atual.pts.findIndex((q) => dist(q, l) < 6) : -1;
          if (no < 0) ed.sel = acharForma(ed, p);
          if (ed.sel >= 0) { ultimo = l; return; }
        } else if (naInstancia(ed, p)) { ed.sel = 0; ultimo = noNivel(ed, p); return; }
        const n = ed.alvo().camadas.findIndex((c, i) => c.visivel && naInstancia(ed, p, i));
        if (n >= 0) { ed.camada = n; ed.sel = 0; peca = true; ultimo = noNivel(ed, p); } else ed.sel = -1;
      },
      arrastar(ed, p) {
        if (!ultimo) return;
        // Só muda (e só cria quadro-chave) quando o mouse anda de verdade:
        // dois cliques parados não mexem em nada.
        if (inicio) { if (dist(p, inicio) < 2) return; inicio = null; ed.antesDeMudar(); }
        if (alca) {
          const agora = noNivel(ed, p);
          moverAlca(camadaAtual(ed), ed.q, alca, { x: alca.x + agora.x - ultimo.x, y: alca.y + agora.y - ultimo.y });
          ultimo = agora;
          return;
        }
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
      cima() { ultimo = null; alca = null; },
    };
  })(),

  // Move a camada inteira: muda x/y do quadro-chave. É o que se interpola.
  // A chave só é criada no primeiro movimento de verdade.
  mover: (() => {
    let inicio = null, palco = null, x0 = 0, y0 = 0;
    return {
      baixo(ed, p) { const t = estadoAtual(ed).transf; inicio = noNivel(ed, p); palco = p; x0 = t.x; y0 = t.y; },
      arrastar(ed, p) {
        if (!inicio) return;
        if (palco) { if (dist(p, palco) < 2) return; palco = null; ed.antesDeMudar(); }
        const t = chaveEditavel(ed).transf, l = noNivel(ed, p);
        t.x = x0 + l.x - inicio.x; t.y = y0 + l.y - inicio.y;
      },
      cima() { inicio = null; },
    };
  })(),

  // Caneta Bézier: clique cria um ponto reto; clique e arraste cria um ponto
  // com alça (curva). Clicar no primeiro ponto fecha; Enter, Esc ou clicar de
  // novo no último ponto termina.
  caneta: canetaBezier({
    comecar: (ed) => !naPeca(ed),
    converter: local,
    fechar: true,
    terminar: (ed, pts, fechado) => adicionar(ed, novaForma(ed, pts, fechado)),
  }),

  // Caminho de movimento: a mesma caneta, mas os pontos ficam no nível (fora
  // da camada) e viram o caminho do trecho atual (main.js: ed.definirCaminho).
  caminho: canetaBezier({
    comecar: (ed) => ed.podeDesenharCaminho(),
    converter: noNivel,
    noNivel: true,
    terminar: (ed, pts) => ed.definirCaminho(pts),
  }),

  // Pincel: guarda os pontos do traço e calcula alças suaves (Catmull-Rom).
  pincel: (() => {
    let pts = null;
    return {
      baixo(ed, p) { pts = naPeca(ed) ? null : [local(ed, p)]; },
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
      if (naPeca(ed)) return;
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
      if (naPeca(ed)) return;
      const i = acharForma(ed, p);
      if (i < 0) return;
      ed.antesDeMudar();
      chaveEditavel(ed).formas.splice(i, 1);
      ed.sel = -1;
      ed.atualizar();
    },
  },
};
