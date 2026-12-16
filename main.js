// Liga tudo: estado do editor, tela, painel, teclado e linha do tempo.
import { novoProjeto, novaCamada, novaChave, chaveAntes, criarHistorico } from './projeto.js';
import { desenharCamadas, estadoCamada, caminho } from './render.js';
import { ferramentas, chaveEditavel, matrizAtual } from './ferramentas.js';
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
  antesDeMudar() { historico.salvar(ed.projeto); },
  atualizar() {
    ed.camada = Math.min(ed.camada, ed.projeto.camadas.length - 1);
    montarLinhaDoTempo(tempo, ed);
    preencherPainel();
    desenhar();
    localStorage.setItem(GUARDA, JSON.stringify(ed.projeto));
    localStorage.setItem(GUARDA_NOME, ed.nome);
  },
  irPara(q, camada) {
    ferramentas.caneta.terminar(ed);
    ed.q = Math.max(0, Math.min(ed.projeto.quadros - 1, q));
    ed.camada = camada; ed.sel = -1;
    ed.atualizar();
  },
};

// ---- Tela ----
function desenhar() {
  const p = ed.projeto;
  if (canvas.width !== p.largura || canvas.height !== p.altura) { canvas.width = p.largura; canvas.height = p.altura; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = p.fundo;
  ctx.fillRect(0, 0, p.largura, p.altura);
  // Papel vegetal: quadros vizinhos bem claros, por baixo do atual.
  if ($('#cebola').checked && !ed.tocando) {
    for (const d of [-2, -1, 1, 2]) if (ed.q + d >= 0 && ed.q + d < p.quadros) desenharCamadas(ctx, p, ed.q + d, 0.3 / Math.abs(d));
  }
  desenharCamadas(ctx, p, ed.q);
  if (ed.tocando) return;

  // Por cima: forma selecionada e prévia da ferramenta, no espaço da camada.
  ctx.save();
  ctx.setTransform(...matrizAtual(ed));
  ctx.strokeStyle = '#ff8c7a'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  const forma = estadoCamada(p.camadas[ed.camada], ed.q)?.formas[ed.sel];
  if (forma) { caminho(ctx, forma); ctx.stroke(); forma.pts.forEach((q) => ctx.strokeRect(q.x - 3, q.y - 3, 6, 6)); }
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

function escolherFerramenta(nome) {
  ferramentas.caneta.terminar(ed);
  ed.ferramenta = nome;
  $$('[data-f]').forEach((b) => b.classList.toggle('ativo', b.dataset.f === nome));
  canvas.style.cursor = nome === 'mover' ? 'move' : nome === 'selecionar' ? 'default' : 'crosshair';
  ed.atualizar();
}
$$('[data-f]').forEach((b) => (b.onclick = () => escolherFerramenta(b.dataset.f)));

// ---- Painel de propriedades ----
function preencherPainel() {
  const p = ed.projeto, camada = p.camadas[ed.camada];
  $('#cor-traco').value = ed.traco;
  $('#cor-preench').value = ed.preench ?? '#ffffff';
  $('#sem-preench').checked = !ed.preench;
  $('#esp').value = ed.esp;
  const t = estadoCamada(camada, ed.q)?.transf;
  $$('[data-t]').forEach((i) => { i.value = t ? Math.round(t[i.dataset.t] * 100) / 100 : ''; });
  const chave = camada.chaves[chaveAntes(camada, ed.q)];
  $('#interpolar').checked = !!chave?.interpolar;
  $('#suavizar').value = chave?.suavizar ?? 'linear';
  $('#interpolar').disabled = $('#suavizar').disabled = !chave;
  for (const k of ['largura', 'altura', 'fps', 'quadros', 'fundo']) $('#' + k).value = p[k];
  $('#contador').textContent = `Quadro ${ed.q + 1} de ${p.quadros}`;
}

$('#cor-traco').oninput = (e) => { ed.traco = e.target.value; };
$('#cor-preench').oninput = (e) => { ed.preench = e.target.value; $('#sem-preench').checked = false; };
$('#sem-preench').onchange = (e) => { ed.preench = e.target.checked ? null : $('#cor-preench').value; };
$('#esp').onchange = (e) => { ed.esp = Math.max(0, Number(e.target.value)); };

// Mudar X, Y, rotação... cria um quadro-chave no quadro atual, se preciso.
$$('[data-t]').forEach((i) => (i.onchange = () => {
  if (i.value === '' || !Number.isFinite(Number(i.value))) return preencherPainel();
  ed.antesDeMudar();
  chaveEditavel(ed).transf[i.dataset.t] = Number(i.value);
  ed.atualizar();
}));

// Interpolar e suavização valem para o trecho entre a chave anterior e a próxima.
function mudarTrecho(muda) {
  const camada = ed.projeto.camadas[ed.camada], chave = camada.chaves[chaveAntes(camada, ed.q)];
  if (!chave) return;
  ed.antesDeMudar();
  muda(chave);
  ed.atualizar();
}
$('#interpolar').onchange = (e) => mudarTrecho((c) => { c.interpolar = e.target.checked; });
$('#suavizar').onchange = (e) => mudarTrecho((c) => { c.suavizar = e.target.value; });

for (const k of ['largura', 'altura', 'fps', 'quadros']) {
  $('#' + k).onchange = (e) => {
    const v = Math.round(Number(e.target.value));
    if (!(v >= Number(e.target.min) && v <= Number(e.target.max))) return preencherPainel();
    if (k === 'quadros') {
      const somem = ed.projeto.camadas.reduce((s, c) => s + Object.keys(c.chaves).filter((n) => Number(n) >= v).length, 0);
      if (somem && !confirm(`Isso apaga ${somem} quadro${somem > 1 ? 's' : ''}-chave depois do quadro ${v}. Continuar?`)) return preencherPainel();
    }
    ed.antesDeMudar(); ed.projeto[k] = v; ed.q = Math.min(ed.q, ed.projeto.quadros - 1);
    // Chaves depois do último quadro não aparecem: saem (Ctrl+Z traz de volta).
    if (k === 'quadros') for (const c of ed.projeto.camadas) for (const n in c.chaves) if (Number(n) >= v) delete c.chaves[n];
    ed.atualizar();
  };
}
$('#fundo').onchange = (e) => { ed.antesDeMudar(); ed.projeto.fundo = e.target.value; ed.atualizar(); };

// ---- Quadros e camadas ----
function mudarCamadas(muda) { ed.antesDeMudar(); muda(ed.projeto.camadas[ed.camada], ed.projeto.camadas); ed.atualizar(); }
const comandos = {
  chave: () => mudarCamadas(() => chaveEditavel(ed)),
  chaveVazia: () => mudarCamadas((c) => { c.chaves[ed.q] = novaChave(); }),
  apagarChave: () => mudarCamadas((c) => { delete c.chaves[ed.q]; }),
  maisCamada: () => mudarCamadas((_, cs) => { cs.splice(ed.camada, 0, novaCamada('Camada ' + (cs.length + 1))); }),
  menosCamada: () => { if (ed.projeto.camadas.length > 1) mudarCamadas((_, cs) => { cs.splice(ed.camada, 1); }); },
  subirCamada: () => trocarCamada(-1),
  descerCamada: () => trocarCamada(1),
};
function trocarCamada(d) {
  const cs = ed.projeto.camadas, n = ed.camada + d;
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
$('#cebola').onchange = desenhar;

// ---- Tocar ----
function tocar() {
  ferramentas.caneta.terminar(ed);
  ed.sel = -1;
  $('#tocar').textContent = '⏸';
  ed.tocando = setInterval(() => {
    ed.q = (ed.q + 1) % ed.projeto.quadros;
    desenhar();
    moverAgulha(tempo, ed.q);
    $('#contador').textContent = `Quadro ${ed.q + 1} de ${ed.projeto.quadros}`;
  }, 1000 / ed.projeto.fps);
}
function parar() { clearInterval(ed.tocando); ed.tocando = null; $('#tocar').textContent = '▶'; ed.atualizar(); }
$('#tocar').onclick = () => (ed.tocando ? parar() : tocar());
$('#inicio').onclick = () => ed.irPara(0, ed.camada);

// ---- Arquivo, desfazer, exportar ----
function trocarProjeto(p) { ed.projeto = p; ed.q = 0; ed.camada = 0; ed.sel = -1; ed.atualizar(); }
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
const desfazer = () => { ed.projeto = historico.desfazer(ed.projeto); ed.sel = -1; ed.atualizar(); };
const refazer = () => { ed.projeto = historico.refazer(ed.projeto); ed.sel = -1; ed.atualizar(); };
$('#desfazer').onclick = desfazer;
$('#refazer').onclick = refazer;
const nome = () => nomeArquivo(ed.nome);
$('#exp-video').onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Gravando…'; exportarVideo(ed.projeto, nome(), () => { e.target.disabled = false; e.target.textContent = 'Vídeo'; }); };
$('#exp-html').onclick = () => exportarHTML(ed.projeto, nome());
$('#exp-png').onclick = () => { const s = ed.sel; ed.sel = -1; desenhar(); exportarPNG(canvas, `${nome()}_quadro${ed.q + 1}`); ed.sel = s; desenhar(); };
$('#exp-svg').onclick = () => exportarSVG(ed.projeto, ed.q, nome());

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
const ATALHOS = { v: 'selecionar', m: 'mover', p: 'caneta', b: 'pincel', r: 'retangulo', o: 'elipse', k: 'balde', e: 'borracha' };
document.addEventListener('keydown', (e) => {
  // Não rouba teclas de campos de texto/número (cor e checkbox não contam).
  if (e.target.closest('input[type=number], input[type=text], select, [contenteditable], dialog')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return e.shiftKey ? refazer() : desfazer(); }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); return refazer(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (ATALHOS[k]) return escolherFerramenta(ATALHOS[k]);
  if (e.key === 'F6') { e.preventDefault(); return e.shiftKey ? comandos.apagarChave() : comandos.chave(); }
  if (e.key === 'F7') { e.preventDefault(); return comandos.chaveVazia(); }
  if (e.key === ' ') { e.preventDefault(); return ed.tocando ? parar() : tocar(); }
  if (e.key === 'Enter' || e.key === 'Escape') { ferramentas.caneta.terminar(ed); return ed.atualizar(); }
  if (e.key === ',' || e.key === 'ArrowLeft') return ed.irPara(ed.q - 1, ed.camada);
  if (e.key === '.' || e.key === 'ArrowRight') return ed.irPara(ed.q + 1, ed.camada);
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.sel >= 0) {
    ed.antesDeMudar();
    chaveEditavel(ed).formas.splice(ed.sel, 1);
    ed.sel = -1;
    ed.atualizar();
  }
});

escolherFerramenta('pincel');
