// Lista de peças (painel da direita). Cada peça com miniatura, nome (dois
// cliques renomeia), Pôr no palco, Editar e apagar (só se não aparece em
// lugar nenhum). Dá para arrastar a peça para o palco (TIPO_PECA).
import { desenharCamadas } from './render.js';
import { pecaDe } from './projeto.js';
import { pecaUsada, caixaCamadas, pecasDentro } from './pecas.js';

export const TIPO_PECA = 'application/x-traco-peca';

// acoes: { por(id), editar(id) } (main.js).
export function montarBiblioteca(ed, acoes) {
  const pecas = ed.projeto.pecas ?? {}, ids = Object.keys(pecas), abertas = ed.pilha.map((t) => t.id);
  document.querySelector('#sem-pecas').hidden = ids.length > 0;
  document.querySelector('#lista-pecas').replaceChildren(...ids.map((id) => {
    const peca = pecas[id], li = document.createElement('li'), usada = pecaUsada(ed.projeto, id);
    li.draggable = true;
    li.ondragstart = (e) => { e.dataTransfer.setData(TIPO_PECA, id); e.dataTransfer.effectAllowed = 'copy'; };
    const nomePeca = Object.assign(document.createElement('span'), { textContent: peca.nome, title: 'Dois cliques para renomear' });
    nomePeca.ondblclick = () => renomear(ed, nomePeca, peca);
    const botao = (texto, titulo, acao, desligado = false) => Object.assign(document.createElement('button'), { textContent: texto, title: titulo, onclick: acao, disabled: desligado });
    const botoes = document.createElement('div');
    botoes.append(
      botao('Pôr', 'Pôr no palco numa camada nova, no quadro atual (ou arraste a peça para o palco)', () => acoes.por(id)),
      botao('Editar', 'Editar a peça por dentro', () => acoes.editar(id)),
      botao('×', usada ? 'Só dá para apagar uma peça que não aparece em lugar nenhum' : 'Apagar peça', () => apagar(ed, id), usada || abertas.includes(id)));
    li.append(miniatura(id, pecas), nomePeca, botoes);
    return li;
  }));
}

// Miniatura: o primeiro quadro da peça, encaixado num canvas pequeno. Fica
// guardada e só é refeita quando o desenho da peça (ou de uma peça dentro
// dela) muda.
const miniaturas = new Map();
function miniatura(id, pecas) {
  const peca = pecas[id], texto = JSON.stringify([peca.camadas, ...[...pecasDentro(pecas, id)].map((d) => pecaDe(pecas, d)?.camadas)]);
  const guardada = miniaturas.get(id);
  if (guardada?.texto === texto) return guardada.canvas;
  const c = Object.assign(document.createElement('canvas'), { width: 40, height: 30, className: 'miniatura' });
  miniaturas.set(id, { texto, canvas: c });
  const cx = caixaCamadas(peca.camadas, 0, pecas, undefined, new Set([id]));
  if (!cx) return c;
  const m = c.getContext('2d'), w = Math.max(1, cx.x1 - cx.x0), h = Math.max(1, cx.y1 - cx.y0), s = Math.min(34 / w, 24 / h);
  m.setTransform(s, 0, 0, s, 20 - s * (cx.x0 + w / 2), 15 - s * (cx.y0 + h / 2));
  desenharCamadas(m, peca, 0, pecas);
  return c;
}

function renomear(ed, span, peca) {
  span.contentEditable = 'true';
  span.focus();
  getSelection().selectAllChildren(span);
  span.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); span.blur(); }
    if (e.key === 'Escape') { span.textContent = peca.nome; span.blur(); }
    e.stopPropagation();
  };
  span.onblur = () => {
    span.removeAttribute('contenteditable');
    const nome = span.textContent.trim();
    if (nome && nome !== peca.nome) { ed.antesDeMudar(); peca.nome = nome; }
    ed.atualizar();
  };
}

function apagar(ed, id) {
  if (pecaUsada(ed.projeto, id)) return;
  ed.antesDeMudar();
  delete ed.projeto.pecas[id];
  ed.atualizar();
}
