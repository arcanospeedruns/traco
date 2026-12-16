// Liga tudo: estado do editor, tela, painel, teclado e linha do tempo.
// O editor edita um "alvo": a cena (o projeto) ou uma peça aberta por dentro.
// ed.alvo() devolve o alvo e ed.q/ed.camada são o quadro e a camada dele;
// ed.pilha guarda o quadro e a camada de cada nível de fora.
import { novoProjeto, novaCamada, novaChave, chaveAntes, indices, criarHistorico, MODOS_PECA, pecaDe } from './projeto.js';
import { desenharCamadas, desenharCamada, desenharQuadro, estadoCamada, caminho, matriz, curvaDoTrecho, giroNaChave } from './render.js';
import { ferramentas, chaveEditavel, matrizAtual, estadoAtual, noNivel, naInstancia, acharForma, COR_CAMINHO } from './ferramentas.js';
import { trechoNoQuadro, definirCaminho, mudarOrientar, apagarCaminho, chaveComCaminho, alcasDoCaminho, dividirTrecho } from './editar-caminho.js';
import { transformarEmPeca, soltarPeca, motivoParaNaoTransformar, podeInserir, caixaInstancia } from './pecas.js';
import { montarBiblioteca, TIPO_PECA } from './biblioteca.js';
import { IDENTIDADE, multiplicar } from './matriz.js';
import { montarLinhaDoTempo, moverAgulha } from './linha-do-tempo.js';
import { salvarProjeto, escolherArquivo, exportarVideo, exportarHTML, exportarPNG, exportarSVG, exportarFolha, nomeArquivo } from './exportar.js';
import { carregarProjeto } from './carregar.js';
import { montarFolha, cabeNoNavegador } from './folha.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const canvas = $('#palco'), ctx = canvas.getContext('2d');
const tempo = $('#linha-do-tempo');
const historico = criarHistorico();
const GUARDA = 'traco:projeto', GUARDA_NOME = 'traco:nome';

// ---- Mensagens ----
// Aviso discreto embaixo do palco; some sozinho (a não ser que a lista esteja aberta).
let tempoAviso;
function mostrarAviso(texto, lista = []) {
  $('#aviso-texto').textContent = texto;
  const ul = $('#aviso-lista ul');
  ul.replaceChildren(...lista.slice(0, 50).map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  if (lista.length > 50) ul.append(Object.assign(document.createElement('li'), { textContent: `e mais ${lista.length - 50}…` }));
  $('#aviso-lista').hidden = !lista.length;
  $('#aviso-lista').open = false;
  $('#aviso').hidden = false;
  clearTimeout(tempoAviso);
  const esconder = () => { if ($('#aviso-lista').open) tempoAviso = setTimeout(esconder, 4000); else $('#aviso').hidden = true; };
  tempoAviso = setTimeout(esconder, 10000);
}
$('#aviso-fechar').onclick = () => { $('#aviso').hidden = true; };

// Erro que impede uma ação: caixa com texto simples e detalhes técnicos escondidos.
function mostrarErro(texto, detalhe = '') {
  $('#erro-texto').textContent = texto;
  $('#erro-detalhe').textContent = detalhe;
  $('#erro-detalhe').parentElement.hidden = !detalhe;
  $('#caixa-erro').showModal();
}

// Avisos de um projeto aberto: um só aparece inteiro; vários viram lista.
const avisarAjustes = (quem, avisos) =>
  avisos.length && mostrarAviso(avisos.length === 1 ? avisos[0] : `${quem} abriu com ${avisos.length} ajustes.`, avisos.length > 1 ? avisos : []);

// Salvamento automático: o mesmo caminho do Abrir. Se estiver danificado,
// guarda uma cópia do texto ao lado e começa um projeto novo.
function carregarGuardado() {
  const texto = localStorage.getItem(GUARDA);
  if (!texto) return novoProjeto();
  try {
    const { projeto, avisos } = carregarProjeto(texto);
    avisarAjustes('O projeto guardado neste navegador', avisos);
    return projeto;
  } catch (e) {
    console.error('Projeto guardado danificado (cópia em traco:projeto:danificado):', e, e.detalhe);
    localStorage.setItem(GUARDA + ':danificado', texto);
    mostrarAviso('O projeto guardado neste navegador estava danificado; comecei um novo.');
    return novoProjeto();
  }
}

// Estado do editor. As ferramentas recebem este objeto.
const ed = {
  projeto: carregarGuardado(),
  nome: localStorage.getItem(GUARDA_NOME) || 'animacao', // vira o nome dos arquivos salvos e exportados
  q: 0, camada: 0, sel: -1, ferramenta: 'pincel',
  traco: '#1d1b26', preench: '#39c5bb', esp: 4,
  ctx, tocando: null,
  // Peças abertas, de fora para dentro: { id, q, camada } com o quadro e a
  // camada do nível de fora (camada = onde está a instância; -1 se a peça
  // foi aberta pela lista de peças).
  pilha: [],
  alvo() { const t = ed.pilha.at(-1); return t ? ed.projeto.pecas[t.id] : ed.projeto; },
  contexto: () => niveis().at(-1).m,
  avisar: (texto) => mostrarAviso(texto),
  // Desfazer guarda também em que peça a pessoa estava.
  antesDeMudar() { historico.salvar(ed.projeto, lugar()); },
  atualizar() {
    ajustarNiveis();
    montarLinhaDoTempo(tempo, ed);
    preencherPainel();
    montarTrilha();
    montarBiblioteca(ed, { por: porNoPalco, editar: (id) => { sairPara(0); entrarNaPeca(id); } });
    desenhar();
    localStorage.setItem(GUARDA, JSON.stringify(ed.projeto));
    localStorage.setItem(GUARDA_NOME, ed.nome);
  },
  // Peça aberta: deixa a peça mais longa até o quadro q e vai para ele
  // (células apagadas da linha do tempo, F6/F7 no último quadro).
  estender(q, camada) {
    terminarCanetas();
    if (!ed.pilha.length || q < ed.alvo().quadros) return ed.irPara(q, camada);
    ed.antesDeMudar();
    ed.alvo().quadros = q + 1;
    mostrarAviso(`A peça agora tem ${q + 1} quadros.`);
    ed.irPara(q, camada);
  },
  // Ferramenta Caminho (ferramentas.js): só num trecho com interpolação.
  podeDesenharCaminho() {
    if (trechoNoQuadro(ed.alvo().camadas[ed.camada], ed.q)) return true;
    mostrarAviso('O caminho vale entre duas chaves: ligue "Interpolar até a próxima chave" e tenha uma chave depois desta.');
    return false;
  },
  definirCaminho(pts) {
    const camada = ed.alvo().camadas[ed.camada];
    if (!ed.podeDesenharCaminho()) return;
    ed.antesDeMudar();
    definirCaminho(camada, ed.q, pts, ed.projeto.pecas);
    if (ed.ferramenta === 'caminho') escolherFerramenta('selecionar'); else ed.atualizar();
    mostrarAviso('Pronto: entre estas duas chaves a camada vai do começo ao fim do caminho. Com a seta (Selecionar), arraste os quadradinhos e as bolinhas azuis para ajustar a curva.');
  },
  irPara(q, camada) {
    terminarCanetas();
    ed.q = Math.max(0, Math.min(ed.alvo().quadros - 1, q));
    ed.camada = camada; ed.sel = -1;
    ed.atualizar();
  },
};

// Termina o que a caneta (ou a ferramenta Caminho) estiver desenhando.
function terminarCanetas() { ferramentas.caneta.terminar(ed); ferramentas.caminho.terminar(ed); }
const canetaPendente = () => ferramentas.caneta.pendente() || ferramentas.caminho.pendente();

// ---- Níveis (cena e peças abertas) ----
const lugar = () => ({ pilha: ed.pilha, q: ed.q, camada: ed.camada });
const qCena = () => (ed.pilha.length ? ed.pilha[0].q : ed.q);

// Níveis de fora para dentro até o atual: o alvo, o quadro, a camada da
// instância e a matriz que leva do nível ao palco. Se a peça de dentro não
// está na camada guardada (aberta pela lista), os níveis de fora ficam
// escondidos (fora) e a peça aparece sem transformação.
function niveis() {
  const lista = [];
  let alvo = ed.projeto, m = IDENTIDADE;
  for (const t of ed.pilha) {
    lista.push({ alvo, q: t.q, camada: t.camada, m });
    const c = alvo.camadas[t.camada], e = c && estadoCamada(c, t.q, ed.projeto.pecas);
    if (e?.peca?.id === t.id) m = multiplicar(m, matriz(e));
    else { lista.forEach((n) => { n.fora = true; }); m = IDENTIDADE; }
    alvo = ed.projeto.pecas[t.id];
  }
  lista.push({ alvo, q: ed.q, camada: ed.camada, m });
  return lista;
}

// Depois de desfazer, apagar ou mudar quadros: tira da pilha peças que não
// existem mais e põe cada quadro e camada dentro do seu nível.
function ajustarNiveis() {
  const k = ed.pilha.findIndex((t) => !pecaDe(ed.projeto.pecas, t.id));
  if (k >= 0) { ed.q = ed.pilha[k].q; ed.camada = ed.pilha[k].camada; ed.pilha.length = k; }
  let alvo = ed.projeto;
  for (const t of ed.pilha) { t.q = Math.min(t.q, alvo.quadros - 1); alvo = ed.projeto.pecas[t.id]; }
  ed.q = Math.max(0, Math.min(ed.q, alvo.quadros - 1));
  ed.camada = Math.max(0, Math.min(ed.camada, alvo.camadas.length - 1));
}

function entrarNaPeca(id, camada = -1) {
  if (!pecaDe(ed.projeto.pecas, id)) return;
  terminarCanetas();
  const c = ed.alvo().camadas[camada], e = c && estadoCamada(c, ed.q, ed.projeto.pecas);
  ed.pilha.push({ id, q: ed.q, camada });
  // Abre no quadro de dentro que a instância mostrava.
  ed.q = e?.peca?.id === id ? e.peca.q : 0;
  ed.camada = 0; ed.sel = -1;
  ed.atualizar();
}

// Volta até o nível n (0 = cena).
function sairPara(n) {
  terminarCanetas();
  while (ed.pilha.length > n) { const t = ed.pilha.pop(); ed.q = t.q; ed.camada = Math.max(0, t.camada); }
  ed.sel = -1;
  ed.atualizar();
}

// Trilha em cima do palco: Cena › Peça › Peça de dentro. Clique volta.
function montarTrilha() {
  const trilha = $('#trilha');
  trilha.hidden = !ed.pilha.length;
  const nomes = ['Cena', ...ed.pilha.map((t) => ed.projeto.pecas[t.id].nome)];
  trilha.replaceChildren(...nomes.flatMap((nome, n) => {
    const atual = n === nomes.length - 1, item = document.createElement(atual ? 'strong' : 'button');
    item.textContent = nome;
    if (!atual) item.onclick = () => sairPara(n);
    return n ? [Object.assign(document.createElement('span'), { textContent: '›' }), item] : [item];
  }), Object.assign(document.createElement('span'), { className: 'rotulo', textContent: 'Esc volta' }));
}

// ---- Tela ----
function desenhar() {
  const p = ed.projeto, alvo = ed.alvo(), ns = niveis(), nivel = ns.at(-1);
  if (canvas.width !== p.largura || canvas.height !== p.altura) { canvas.width = p.largura; canvas.height = p.altura; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = p.fundo;
  ctx.fillRect(0, 0, p.largura, p.altura);
  // Dentro de uma peça: o resto da cena esmaecido por baixo, no lugar.
  for (const n of ns.slice(0, -1)) {
    if (n.fora) continue;
    ctx.setTransform(...n.m);
    for (let i = n.alvo.camadas.length - 1; i >= 0; i--) if (i !== n.camada) desenharCamada(ctx, n.alvo.camadas[i], n.q, p.pecas, 0.25);
  }
  ctx.setTransform(...nivel.m);
  // Papel vegetal: quadros vizinhos bem claros, por baixo do atual.
  if ($('#cebola').checked && !ed.tocando) {
    for (const d of [-2, -1, 1, 2]) if (ed.q + d >= 0 && ed.q + d < alvo.quadros) desenharCamadas(ctx, alvo, ed.q + d, p.pecas, 0.3 / Math.abs(d));
  }
  desenharCamadas(ctx, alvo, ed.q, p.pecas);
  if (ed.tocando) return;

  // Caminhos de movimento da camada atual, tracejados (só aqui, nunca nas
  // exportações); o que se edita neste quadro com os pontos do meio
  // (quadradinhos) e as alças (bolinhas) que se arrastam com a seta.
  const camada = alvo.camadas[ed.camada], z = 1 / Math.hypot(nivel.m[0], nivel.m[1]);
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = COR_CAMINHO; ctx.lineWidth = 2 * z; ctx.setLineDash([7 * z, 5 * z]);
  for (const i of camada.visivel ? indices(camada) : []) {
    const curva = curvaDoTrecho(camada, i, p.pecas);
    if (curva) { caminho(ctx, { pts: curva.pts, fechado: false }); ctx.stroke(); }
  }
  ctx.setLineDash([]); ctx.lineWidth = z;
  for (const h of camada.visivel ? alcasDoCaminho(camada, ed.q, p.pecas) : []) {
    if (h.de) { ctx.beginPath(); ctx.moveTo(h.de.x, h.de.y); ctx.lineTo(h.x, h.y); ctx.stroke(); ctx.beginPath(); ctx.arc(h.x, h.y, 3 * z, 0, 7); ctx.fill(); }
    else { ctx.fillStyle = '#ffffff'; ctx.fillRect(h.x - 3.5 * z, h.y - 3.5 * z, 7 * z, 7 * z); ctx.fillStyle = COR_CAMINHO; ctx.strokeRect(h.x - 3.5 * z, h.y - 3.5 * z, 7 * z, 7 * z); }
  }
  ctx.restore();

  // Por cima: forma selecionada e prévia da ferramenta, no espaço da camada.
  ctx.save();
  ctx.setTransform(...matrizAtual(ed));
  ctx.strokeStyle = '#ff8c7a'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  const e = estadoAtual(ed), forma = e.formas[ed.sel], caixa = ed.sel >= 0 && caixaInstancia(e, p.pecas);
  if (forma) { caminho(ctx, forma); ctx.stroke(); forma.pts.forEach((q) => ctx.strokeRect(q.x - 3, q.y - 3, 6, 6)); }
  if (caixa) ctx.strokeRect(caixa.x0 - 4, caixa.y0 - 4, caixa.x1 - caixa.x0 + 8, caixa.y1 - caixa.y0 + 8);
  ferramentas[ed.ferramenta].previa?.(ctx, ed);
  ctx.restore();
}

// Ponto do mouse em coordenadas do palco (o canvas aparece reduzido na tela).
function pontoDoMouse(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
}

let apertado = false;
canvas.onpointerdown = (e) => {
  if (ed.tocando) parar();
  apertado = true;
  canvas.setPointerCapture(e.pointerId);
  ferramentas[ed.ferramenta].baixo(ed, pontoDoMouse(e));
  desenhar();
};
canvas.onpointermove = (e) => {
  if (!apertado) return;
  ferramentas[ed.ferramenta].arrastar?.(ed, pontoDoMouse(e));
  desenhar();
  if (ed.ferramenta === 'mover') preencherPainel();
};
canvas.onpointerup = (e) => {
  if (!apertado) return;
  apertado = false;
  ferramentas[ed.ferramenta].cima?.(ed, pontoDoMouse(e));
  ed.atualizar();
};

// Dois cliques numa peça (com Selecionar ou Mover) abre a peça para editar
// por dentro. Procura da camada da frente para a de trás. Dois cliques no
// vazio, com uma peça aberta, voltam um nível.
canvas.ondblclick = (e) => {
  if (ed.ferramenta !== 'selecionar' && ed.ferramenta !== 'mover') return;
  const ponto = pontoDoMouse(e), camadas = ed.alvo().camadas;
  const n = camadas.findIndex((c, i) => c.visivel && naInstancia(ed, ponto, i));
  if (n >= 0) return entrarNaPeca(estadoAtual(ed, n).peca.id, n);
  if (ed.pilha.length && camadas.every((c, i) => !c.visivel || acharForma(ed, ponto, i) < 0)) sairPara(ed.pilha.length - 1);
};

// Arrastar uma peça da lista para o palco.
canvas.ondragover = (e) => { if (e.dataTransfer.types.includes(TIPO_PECA)) e.preventDefault(); };
canvas.ondrop = (e) => { e.preventDefault(); porNoPalco(e.dataTransfer.getData(TIPO_PECA), pontoDoMouse(e)); };

function escolherFerramenta(nome) {
  if (nome === 'caminho' && !ed.podeDesenharCaminho()) return;
  terminarCanetas();
  ed.ferramenta = nome;
  $$('[data-f]').forEach((b) => b.classList.toggle('ativo', b.dataset.f === nome));
  canvas.style.cursor = nome === 'mover' ? 'move' : nome === 'selecionar' ? 'default' : 'crosshair';
  ed.atualizar();
}
$$('[data-f]').forEach((b) => (b.onclick = () => escolherFerramenta(b.dataset.f)));

// ---- Painel de propriedades ----
function preencherPainel() {
  const p = ed.projeto, alvo = ed.alvo(), camada = alvo.camadas[ed.camada];
  $('#cor-traco').value = ed.traco;
  $('#cor-preench').value = ed.preench ?? '#ffffff';
  $('#sem-preench').checked = !ed.preench;
  $('#esp').value = ed.esp;
  const t = estadoCamada(camada, ed.q, p.pecas)?.transf;
  $$('[data-t]').forEach((i) => { i.value = t ? Math.round(t[i.dataset.t] * 100) / 100 : ''; });
  const chave = camada.chaves[chaveAntes(camada, ed.q)];
  $('#interpolar').checked = !!chave?.interpolar;
  $('#suavizar').value = chave?.suavizar ?? 'linear';
  $('#interpolar').disabled = $('#suavizar').disabled = !chave;
  // Caminho de movimento do trecho atual. Orientar e Apagar valem também
  // para um caminho guardado que não está valendo (sem Interpolar).
  const trecho = trechoNoQuadro(camada, ed.q), cam = chaveComCaminho(camada, ed.q)?.caminho;
  $('#desenhar-caminho').disabled = !trecho;
  $('#desenhar-caminho').textContent = cam ? 'Redesenhar caminho' : 'Desenhar caminho';
  $('#desenhar-caminho').classList.toggle('ativo', ed.ferramenta === 'caminho');
  const porque = !chave ? 'Crie um quadro-chave antes de desenhar um caminho' : !chave.interpolar ? 'Ligue Interpolar nesta chave para desenhar um caminho'
    : 'O caminho vai até a próxima chave: crie uma chave depois desta (F6)';
  $('[data-f="caminho"]').disabled = !trecho;
  $('[data-f="caminho"]').title = (trecho ? 'Caminho de movimento: desenhe a curva que a camada segue até a próxima chave' : porque) + ' (C)';
  $('#desenhar-caminho').title = trecho ? 'Desenhe com cliques (arraste para curvar) a curva que a camada vai seguir até a próxima chave' : porque;
  $('#orientar').checked = !!cam?.orientar;
  $('#orientar').disabled = $('#apagar-caminho').disabled = !cam;
  $('#caminho-dica').textContent = cam && !trecho ? 'Esta chave guarda um caminho, mas ele só vale com Interpolar ligado e uma chave depois.'
    : !trecho ? 'Para a camada seguir um caminho, ligue Interpolar e tenha uma chave depois desta.'
    : ed.ferramenta === 'caminho' ? 'Clique no palco para pôr pontos (arraste para curvar). Enter termina.'
    : cam ? 'Com a seta, arraste os quadradinhos e as bolinhas azuis para ajustar a curva. Para mudar as pontas, mova a camada nas chaves.'
    : 'Aqui a camada vai em linha reta. Desenhe um caminho para ela fazer uma curva.';
  // Chave que mostra uma peça: como o tempo corre dentro dela.
  const peca = chave?.peca && pecaDe(p.pecas, chave.peca.id);
  $('#campos-peca').hidden = !peca;
  if (peca) {
    $('#peca-nome').textContent = peca.nome;
    $('#peca-modo').value = chave.peca.modo;
    $('#peca-inicio').value = Math.min(chave.peca.inicio, peca.quadros - 1) + 1;
    $('#peca-inicio').max = peca.quadros;
    $('#peca-inicio').disabled = peca.quadros < 2;
  }
  // Dentro de uma peça: nome e quadros dela.
  $('#secao-peca').hidden = !ed.pilha.length;
  if (ed.pilha.length) { $('#peca-titulo').value = alvo.nome; $('#peca-quadros').value = alvo.quadros; }
  for (const k of ['largura', 'altura', 'fps', 'quadros', 'fundo']) $('#' + k).value = p[k];
  $('#contador').textContent = `Quadro ${ed.q + 1} de ${alvo.quadros}`;
}

$('#cor-traco').oninput = (e) => { ed.traco = e.target.value; };
$('#cor-preench').oninput = (e) => { ed.preench = e.target.value; $('#sem-preench').checked = false; };
$('#sem-preench').onchange = (e) => { ed.preench = e.target.checked ? null : $('#cor-preench').value; };
$('#esp').onchange = (e) => { ed.esp = Math.max(0, Number(e.target.value)); };

// Mudar X, Y, rotação... cria um quadro-chave no quadro atual, se preciso.
$$('[data-t]').forEach((i) => (i.onchange = () => {
  if (i.value === '' || !Number.isFinite(Number(i.value))) return preencherPainel();
  ed.antesDeMudar();
  const k = i.dataset.t, camada = ed.alvo().camadas[ed.camada];
  // A rotação aparece como se vê; com Orientar, a guardada é relativa ao caminho.
  chaveEditavel(ed).transf[k] = Number(i.value) - (k === 'rot' ? giroNaChave(camada, ed.q, ed.projeto.pecas) : 0);
  ed.atualizar();
}));

// Interpolar e suavização valem para o trecho entre a chave anterior e a próxima.
function mudarTrecho(muda) {
  const camada = ed.alvo().camadas[ed.camada], chave = camada.chaves[chaveAntes(camada, ed.q)];
  if (!chave) return;
  ed.antesDeMudar();
  muda(chave);
  ed.atualizar();
}
$('#interpolar').onchange = (e) => mudarTrecho((c) => { c.interpolar = e.target.checked; });
$('#desenhar-caminho').onclick = () => escolherFerramenta('caminho');
const mudarCaminho = (muda) => { ed.antesDeMudar(); muda(ed.alvo().camadas[ed.camada]); ed.atualizar(); };
$('#orientar').onchange = (e) => mudarCaminho((c) => mudarOrientar(c, ed.q, e.target.checked));
$('#apagar-caminho').onclick = () => mudarCaminho((c) => apagarCaminho(c, ed.q));
$('#suavizar').onchange = (e) => mudarTrecho((c) => { c.suavizar = e.target.value; });
$('#peca-modo').onchange = (e) => mudarTrecho((c) => { if (c.peca && MODOS_PECA.includes(e.target.value)) c.peca.modo = e.target.value; });
$('#peca-inicio').onchange = (e) => {
  const v = Math.round(Number(e.target.value));
  if (!(v >= 1)) return preencherPainel();
  mudarTrecho((c) => { if (c.peca) c.peca.inicio = Math.min(v, ed.projeto.pecas[c.peca.id].quadros) - 1; });
};
$('#editar-peca').onclick = () => {
  const e = estadoAtual(ed);
  if (e.peca) entrarNaPeca(e.peca.id, ed.camada);
};
$('#peca-titulo').onchange = (e) => {
  const nome = e.target.value.trim();
  if (!nome) return preencherPainel();
  ed.antesDeMudar(); ed.alvo().nome = nome; ed.atualizar();
};
$('#peca-quadros').onchange = (e) => {
  const v = Math.round(Number(e.target.value));
  if (!(v >= 1 && v <= 2000) || !mudarQuadros(ed.alvo(), v)) return preencherPainel();
  ed.atualizar();
};

// Muda o número de quadros da cena ou de uma peça. Chaves depois do último
// quadro não aparecem: saem (Ctrl+Z traz de volta). Devolve false se a
// pessoa desistiu.
function mudarQuadros(alvo, v) {
  const somem = alvo.camadas.reduce((s, c) => s + Object.keys(c.chaves).filter((n) => Number(n) >= v).length, 0);
  if (somem && !confirm(`Isso apaga ${somem} quadro${somem > 1 ? 's' : ''}-chave depois do quadro ${v}. Continuar?`)) return false;
  ed.antesDeMudar();
  alvo.quadros = v;
  for (const c of alvo.camadas) for (const n in c.chaves) if (Number(n) >= v) delete c.chaves[n];
  return true;
}

for (const k of ['largura', 'altura', 'fps', 'quadros']) {
  $('#' + k).onchange = (e) => {
    const v = Math.round(Number(e.target.value));
    if (!(v >= Number(e.target.min) && v <= Number(e.target.max))) return preencherPainel();
    if (k === 'quadros') { if (!mudarQuadros(ed.projeto, v)) return preencherPainel(); } else { ed.antesDeMudar(); ed.projeto[k] = v; }
    ed.atualizar();
  };
}
$('#fundo').onchange = (e) => { ed.antesDeMudar(); ed.projeto.fundo = e.target.value; ed.atualizar(); };

// Põe a peça numa camada nova, no quadro atual, com a origem dela no ponto
// (do palco) ou no meio do palco. Não deixa pôr uma peça dentro dela mesma.
function porNoPalco(id, ponto) {
  const peca = pecaDe(ed.projeto.pecas, id);
  if (!peca) return;
  if (!podeInserir(ed.projeto.pecas, id, ed.pilha.at(-1)?.id ?? null)) return mostrarAviso(`Não dá para pôr "${peca.nome}" aqui: ela ficaria dentro dela mesma.`);
  const l = noNivel(ed, ponto ?? { x: ed.projeto.largura / 2, y: ed.projeto.altura / 2 });
  terminarCanetas();
  ed.antesDeMudar();
  const camada = novaCamada(peca.nome), chave = { ...novaChave(), peca: { id, inicio: 0, modo: 'repete' } };
  chave.transf.x = Math.round(l.x - peca.origem.x);
  chave.transf.y = Math.round(l.y - peca.origem.y);
  camada.chaves = { [ed.q]: chave };
  ed.alvo().camadas.splice(ed.camada, 0, camada);
  ed.sel = -1;
  ed.atualizar();
}

// ---- Quadros e camadas ----
function mudarCamadas(muda) { const cs = ed.alvo().camadas; ed.antesDeMudar(); muda(cs[ed.camada], cs); ed.atualizar(); }
const ehChave = (c, q) => Object.hasOwn(c.chaves, q);

// F6 e F7. Num quadro que já é chave, como no Animate, a chave nova vai para
// o quadro seguinte (nada é sobrescrito). No fim de uma peça ela cresce um
// quadro; no fim da cena, só avisa.
function novaChaveAqui(vazia) {
  const alvo = ed.alvo(), c = alvo.camadas[ed.camada];
  let q = ed.q;
  if (ehChave(c, q)) {
    q++;
    if (ehChave(c, q)) return mostrarAviso('Este quadro e o seguinte já são quadros-chave.');
    if (q >= alvo.quadros && !ed.pilha.length) return mostrarAviso('Este já é o último quadro. Para continuar, aumente "Quadros" em Projeto.');
  }
  terminarCanetas();
  ed.antesDeMudar();
  if (q >= alvo.quadros) { alvo.quadros = q + 1; mostrarAviso(`A peça agora tem ${q + 1} quadros.`); }
  ed.q = q; ed.sel = -1;
  // A chave vazia fica com a transformação que a camada tinha (como F6, mas
  // sem desenho) e continua a interpolação; no meio de um caminho de
  // movimento, divide o caminho.
  if (vazia) {
    const i = chaveAntes(c, q), antes = c.chaves[i], e = antes && estadoAtual(ed);
    c.chaves[q] = novaChave();
    if (e) {
      Object.assign(c.chaves[q], { interpolar: antes.interpolar, suavizar: antes.suavizar });
      c.chaves[q].transf = { ...e.transf };
      dividirTrecho(c, i, q, ed.projeto.pecas);
    }
  } else chaveEditavel(ed);
  ed.atualizar();
}

const comandos = {
  chave: () => novaChaveAqui(false),
  chaveVazia: () => novaChaveAqui(true),
  // Shift+F6. A única chave de uma camada fica (apagá-la sumiria com tudo).
  apagarChave: () => {
    const c = ed.alvo().camadas[ed.camada];
    if (!ehChave(c, ed.q)) return mostrarAviso('Este quadro não é um quadro-chave.');
    if (Object.keys(c.chaves).length === 1) return mostrarAviso('Esta é a única chave da camada: apagá-la sumiria com o desenho todo. Para tirar a camada, use "− Camada".');
    mudarCamadas(() => { delete c.chaves[ed.q]; });
  },
  maisCamada: () => mudarCamadas((_, cs) => { cs.splice(ed.camada, 0, novaCamada('Camada ' + (cs.length + 1))); }),
  menosCamada: () => { if (ed.alvo().camadas.length > 1) mudarCamadas((_, cs) => { cs.splice(ed.camada, 1); }); },
  subirCamada: () => trocarCamada(-1),
  descerCamada: () => trocarCamada(1),
  transformar: () => {
    const alvo = ed.alvo(), camada = alvo.camadas[ed.camada], motivo = motivoParaNaoTransformar(camada, ed.q);
    if (motivo) return mostrarAviso(motivo);
    terminarCanetas();
    ed.antesDeMudar();
    const { id } = transformarEmPeca(ed.projeto, camada, ed.q);
    ed.sel = -1;
    ed.atualizar();
    mostrarAviso(`O desenho todo desta camada (nesta chave) virou a peça "${ed.projeto.pecas[id].nome}". Para editar por dentro, dê dois cliques nela com a seta (Selecionar).`);
  },
  // Ctrl+Shift+B: a peça vira desenho solto, igual ao que aparece agora.
  soltar: () => {
    if (!estadoAtual(ed).peca) return mostrarAviso('Esta camada não mostra uma peça neste quadro.');
    terminarCanetas();
    ed.antesDeMudar();
    chaveEditavel(ed);
    const { opacidade } = soltarPeca(ed.projeto, ed.alvo().camadas[ed.camada], ed.q);
    ed.sel = -1;
    ed.atualizar();
    mostrarAviso('A peça virou desenho solto nesta chave' + (opacidade ? '; a transparência das camadas de dentro dela se perdeu.' : '.'));
  },
};
function trocarCamada(d) {
  const cs = ed.alvo().camadas, n = ed.camada + d;
  if (n < 0 || n >= cs.length) return;
  mudarCamadas(() => { [cs[ed.camada], cs[n]] = [cs[n], cs[ed.camada]]; });
  ed.irPara(ed.q, n);
}
$('#chave').onclick = comandos.chave;
$('#chave-vazia').onclick = comandos.chaveVazia;
$('#apagar-chave').onclick = comandos.apagarChave;
$('#mais-camada').onclick = comandos.maisCamada;
$('#menos-camada').onclick = comandos.menosCamada;
$('#subir-camada').onclick = comandos.subirCamada;
$('#descer-camada').onclick = comandos.descerCamada;
$('#transformar').onclick = $('#transformar-f').onclick = comandos.transformar;
$('#soltar-peca').onclick = comandos.soltar;
$('#cebola').onchange = desenhar;

// ---- Tocar ----
function tocar() {
  terminarCanetas();
  ed.sel = -1;
  $('#tocar').textContent = '⏸';
  ed.tocando = setInterval(() => {
    const n = ed.alvo().quadros;
    ed.q = (ed.q + 1) % n;
    desenhar();
    moverAgulha(tempo, ed.q);
    $('#contador').textContent = `Quadro ${ed.q + 1} de ${n}`;
  }, 1000 / ed.projeto.fps);
}
function parar() { clearInterval(ed.tocando); ed.tocando = null; $('#tocar').textContent = '▶'; ed.atualizar(); }
$('#tocar').onclick = () => (ed.tocando ? parar() : tocar());
$('#inicio').onclick = () => ed.irPara(0, ed.camada);

// ---- Arquivo, desfazer, exportar ----
function trocarProjeto(p) { ed.projeto = p; ed.pilha = []; ed.q = 0; ed.camada = 0; ed.sel = -1; ed.atualizar(); }
$('#novo').onclick = () => { if (confirm('Começar um projeto novo? O atual se perde se não foi salvo.')) { ed.antesDeMudar(); ed.nome = 'animacao'; trocarProjeto(novoProjeto()); } };
$('#abrir').onclick = async () => {
  const arquivo = await escolherArquivo();
  try {
    const { projeto, avisos } = carregarProjeto(await arquivo.text());
    ed.antesDeMudar();
    $('#aviso').hidden = true;
    ed.nome = arquivo.name.replace(/(\.traco)?\.json$/i, '');
    trocarProjeto(projeto);
    avisarAjustes(arquivo.name, avisos);
  } catch (e) {
    console.error(e, e.detalhe);
    mostrarErro(`Não deu para abrir ${arquivo.name}: ele não parece um projeto do Traço ou está danificado.`, [e.message, e.detalhe].filter(Boolean).join('\n'));
  }
};
$('#salvar').onclick = () => salvarProjeto(ed.projeto, ed.nome);
// Volta o projeto; se a mudança foi feita em outra peça, vai para ela
// (e para o quadro e a camada de então). Vale para desfazer e refazer.
function voltarPara(passo) {
  if (!passo) return;
  terminarCanetas();
  const { dados, lugar: l } = passo;
  ed.projeto = dados;
  if (JSON.stringify(l.pilha) !== JSON.stringify(ed.pilha)) Object.assign(ed, { pilha: l.pilha, q: l.q, camada: l.camada });
  ed.sel = -1;
  ed.atualizar();
}
const desfazer = () => voltarPara(historico.desfazer(ed.projeto));
const refazer = () => voltarPara(historico.refazer(ed.projeto));
$('#desfazer').onclick = desfazer;
$('#refazer').onclick = refazer;
const nome = () => nomeArquivo(ed.nome);
$('#exp-video').onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Gravando…'; exportarVideo(ed.projeto, nome(), () => { e.target.disabled = false; e.target.textContent = 'Vídeo'; }); };
$('#exp-html').onclick = () => exportarHTML(ed.projeto, nome());
// PNG e SVG: o quadro atual da cena (mesmo com uma peça aberta).
$('#exp-png').onclick = () => {
  const c = Object.assign(document.createElement('canvas'), { width: ed.projeto.largura, height: ed.projeto.altura });
  desenharQuadro(c.getContext('2d'), ed.projeto, qCena());
  exportarPNG(c, `${nome()}_quadro${qCena() + 1}`);
};
$('#exp-svg').onclick = () => exportarSVG(ed.projeto, qCena(), nome());

// Folha de sprites: caixa com colunas, intervalo de quadros e fundo; o
// tamanho final aparece enquanto a pessoa mexe.
const caixaFolha = $('#caixa-folha');
function opcoesFolha() {
  const n = ed.projeto.quadros;
  const inteiro = (id, padrao) => { const el = $(id), v = Math.round(Number(el.value)); return el.value !== '' && v >= 1 ? v : padrao; };
  const de = Math.min(inteiro('#folha-de', 1), n), ate = Math.max(de, Math.min(inteiro('#folha-ate', n), n));
  return { nome: nome(), colunas: inteiro('#folha-colunas', 0), fundo: $('#folha-fundo').checked, de: de - 1, ate: ate - 1 };
}
function mostrarTamanhoFolha() {
  const o = opcoesFolha(), f = montarFolha(ed.projeto, o), cabe = cabeNoNavegador(f.largura, f.altura);
  const plural = (n, palavra) => `${n} ${palavra}${n > 1 ? 's' : ''}`;
  $('#folha-tamanho').textContent = `${plural(o.ate - o.de + 1, 'quadro')} em ${plural(f.colunas, 'coluna')} e ${plural(f.linhas, 'linha')}: imagem de ${f.largura} × ${f.altura} px.`
    + (cabe ? '' : ' Grande demais para o navegador: use menos quadros ou outro número de colunas.');
  $('#folha-tamanho').classList.toggle('ruim', !cabe);
  $('#folha-exportar').disabled = !cabe;
}
$('#exp-folha').onclick = () => {
  for (const id of ['#folha-de', '#folha-ate', '#folha-colunas']) $(id).max = ed.projeto.quadros;
  $('#folha-de').value = 1; $('#folha-ate').value = ed.projeto.quadros;
  mostrarTamanhoFolha();
  caixaFolha.showModal();
};
caixaFolha.oninput = mostrarTamanhoFolha;
$('#folha-exportar').onclick = (e) => {
  e.preventDefault();
  const botao = e.target;
  botao.disabled = true; botao.textContent = 'Gerando…';
  exportarFolha(ed.projeto, opcoesFolha())
    .then(() => caixaFolha.close(), (erro) => mostrarErro(erro.message))
    .finally(() => { botao.textContent = 'Exportar'; mostrarTamanhoFolha(); });
};

// ---- Teclado ----
const ATALHOS = { v: 'selecionar', m: 'mover', p: 'caneta', b: 'pincel', r: 'retangulo', o: 'elipse', k: 'balde', e: 'borracha', c: 'caminho' };
document.addEventListener('keydown', (e) => {
  // Não rouba teclas de campos de texto/número (cor e checkbox não contam).
  // Esc num campo do painel solta o campo e segue (sai da peça, termina a caneta).
  const campo = e.target.closest('input[type=number], input[type=text], select, [contenteditable], dialog');
  if (campo) { if (e.key !== 'Escape' || campo.closest('dialog') || !campo.matches('input, select')) return; campo.blur(); }
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return e.shiftKey ? refazer() : desfazer(); }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); return refazer(); }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'b') { e.preventDefault(); return comandos.soltar(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (ATALHOS[k]) return escolherFerramenta(ATALHOS[k]);
  if (e.key === 'F6') { e.preventDefault(); return e.shiftKey ? comandos.apagarChave() : comandos.chave(); }
  if (e.key === 'F7') { e.preventDefault(); return comandos.chaveVazia(); }
  if (e.key === 'F8') { e.preventDefault(); return comandos.transformar(); }
  if (e.key === ' ') { e.preventDefault(); return ed.tocando ? parar() : tocar(); }
  // Esc: termina a caneta (ou o caminho); sem nada pendente, sai da peça aberta.
  if (e.key === 'Escape' && !canetaPendente() && ed.pilha.length) return sairPara(ed.pilha.length - 1);
  if (e.key === 'Enter' || e.key === 'Escape') { terminarCanetas(); return ed.atualizar(); }
  if (e.key === ',' || e.key === 'ArrowLeft') return ed.irPara(ed.q - 1, ed.camada);
  if (e.key === '.' || e.key === 'ArrowRight') {
    if (ed.pilha.length && ed.q === ed.alvo().quadros - 1) return mostrarAviso('Último quadro da peça. Para ela ficar mais longa, clique numa célula apagada da linha do tempo ou aperte F6.');
    return ed.irPara(ed.q + 1, ed.camada);
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.sel >= 0) {
    ed.antesDeMudar();
    const chave = chaveEditavel(ed);
    if (chave.peca) delete chave.peca; else chave.formas.splice(ed.sel, 1);
    ed.sel = -1;
    ed.atualizar();
  }
});

escolherFerramenta('pincel');
