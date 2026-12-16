// Liga tudo: estado do editor, tela, painel, teclado e linha do tempo.
import { novoProjeto, novaCamada, novaChave, chaveAntes, criarHistorico } from './projeto.js';
import { desenharCamadas, estadoCamada, caminho } from './render.js';
import { ferramentas, chaveEditavel, matrizAtual } from './ferramentas.js';
import { montarLinhaDoTempo, moverAgulha } from './linha-do-tempo.js';
import { salvarProjeto, abrirProjeto, exportarVideo, exportarHTML, exportarPNG, exportarFolha } from './exportar.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const canvas = $('#palco'), ctx = canvas.getContext('2d');
const tempo = $('#linha-do-tempo');
const historico = criarHistorico();
const GUARDA = 'traco:projeto';

function carregarGuardado() {
  try { return JSON.parse(localStorage.getItem(GUARDA)); } catch { return null; }
}

// Estado do editor. As ferramentas recebem este objeto.
const ed = {
  projeto: carregarGuardado() ?? novoProjeto(),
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
    ed.antesDeMudar(); ed.projeto[k] = v; ed.q = Math.min(ed.q, ed.projeto.quadros - 1);
    // Chaves depois do último quadro não aparecem e o arquivo não valida: saem (Ctrl+Z traz de volta).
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
$('#novo').onclick = () => { if (confirm('Começar um projeto novo? O atual se perde se não foi salvo.')) { ed.antesDeMudar(); trocarProjeto(novoProjeto()); } };
$('#abrir').onclick = () => abrirProjeto().then((p) => { ed.antesDeMudar(); trocarProjeto(p); }, (e) => alert(e.message));
$('#salvar').onclick = () => salvarProjeto(ed.projeto);
const desfazer = () => { ed.projeto = historico.desfazer(ed.projeto); ed.sel = -1; ed.atualizar(); };
const refazer = () => { ed.projeto = historico.refazer(ed.projeto); ed.sel = -1; ed.atualizar(); };
$('#desfazer').onclick = desfazer;
$('#refazer').onclick = refazer;
$('#exp-video').onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Gravando…'; exportarVideo(ed.projeto, () => { e.target.disabled = false; e.target.textContent = 'Vídeo'; }); };
$('#exp-html').onclick = () => exportarHTML(ed.projeto);
$('#exp-folha').onclick = () => exportarFolha(ed.projeto);
$('#exp-png').onclick = () => { const s = ed.sel; ed.sel = -1; desenhar(); exportarPNG(canvas); ed.sel = s; desenhar(); };

// ---- Teclado ----
const ATALHOS = { v: 'selecionar', m: 'mover', p: 'caneta', b: 'pincel', r: 'retangulo', o: 'elipse', k: 'balde', e: 'borracha' };
document.addEventListener('keydown', (e) => {
  // Não rouba teclas de campos de texto/número (cor e checkbox não contam).
  if (e.target.closest('input[type=number], input[type=text], select, [contenteditable]')) return;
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
