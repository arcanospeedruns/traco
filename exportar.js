// Salvar, abrir e exportar (vídeo WebM, página HTML, imagem PNG e SVG, folha de sprites).
import { desenharQuadro, desenharCamadas } from './render.js';
import { montarFolha, cabeNoNavegador } from './folha.js';
import { quadroSVG } from './svg.js';

export function baixar(nome, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Nome do projeto pronto para nome de arquivo (tira / \ : * ? " < > |).
export const nomeArquivo = (nome) => (nome || '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'animacao';

export const salvarProjeto = (projeto, nome) =>
  baixar(nomeArquivo(nome) + '.traco.json', new Blob([JSON.stringify(projeto)], { type: 'application/json' }));

// Pede um arquivo à pessoa. Resolve com o File (quem chama lê e confere).
export function escolherArquivo() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => input.files[0] && resolve(input.files[0]);
    input.click();
  });
}

export const exportarPNG = (canvas, nome) => canvas.toBlob((b) => b && baixar(nome + '.png', b));

export const exportarSVG = (projeto, q, nome) =>
  baixar(`${nome}_quadro${q + 1}.svg`, new Blob([quadroSVG(projeto, q)], { type: 'image/svg+xml' }));

// Folha de sprites: os quadros de "de" a "ate" numa grade PNG (fundo
// transparente, ou o do projeto com fundo: true) e o atlas JSON (folha.js, o
// mesmo da linha de comando) para Phaser/PixiJS. Resolve quando baixou;
// rejeita com uma mensagem para pessoas se a imagem não puder ser criada.
export function exportarFolha(projeto, { nome = 'animacao', fundo = false, ...opcoes } = {}) {
  const f = montarFolha(projeto, { nome, ...opcoes });
  if (!cabeNoNavegador(f.largura, f.altura)) return Promise.reject(new Error(`A folha ficaria com ${f.largura} × ${f.altura} px, grande demais para o navegador. Escolha menos quadros ou outro número de colunas.`));
  const canvas = document.createElement('canvas');
  canvas.width = f.largura; canvas.height = f.altura;
  const ctx = canvas.getContext('2d');
  for (const { q, x, y } of f.posicoes) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, x, y);
    ctx.beginPath(); ctx.rect(0, 0, projeto.largura, projeto.altura); ctx.clip();
    if (fundo) desenharQuadro(ctx, projeto, q); else desenharCamadas(ctx, projeto, q, projeto.pecas);
    ctx.restore();
  }
  return new Promise((resolve, reject) => canvas.toBlob((png) => {
    if (!png) return reject(new Error('O navegador não conseguiu criar a imagem da folha (falta de memória?). Tente com menos quadros.'));
    baixar(nome + '.png', png);
    baixar(nome + '.json', new Blob([JSON.stringify(f.atlas, null, 2)], { type: 'application/json' }));
    resolve();
  }));
}

// Vídeo: desenha cada quadro num canvas escondido e grava com o MediaRecorder
// do navegador, no ritmo do fps do projeto.
export function exportarVideo(projeto, nome, aoTerminar) {
  const canvas = document.createElement('canvas');
  canvas.width = projeto.largura; canvas.height = projeto.altura;
  const ctx = canvas.getContext('2d');
  desenharQuadro(ctx, projeto, 0);
  const gravador = new MediaRecorder(canvas.captureStream(projeto.fps), { mimeType: 'video/webm' });
  const partes = [];
  gravador.ondataavailable = (e) => partes.push(e.data);
  gravador.onstop = () => { baixar(nome + '.webm', new Blob(partes, { type: 'video/webm' })); aoTerminar?.(); };
  gravador.start();
  let q = 0;
  const passo = setInterval(() => {
    if (++q >= projeto.quadros) { clearInterval(passo); gravador.stop(); return; }
    desenharQuadro(ctx, projeto, q);
  }, 1000 / projeto.fps);
}

// Arquivos que vão dentro do HTML exportado: render.js e tudo que ele importa.
// Todos viram um script só, então não podem repetir nomes no nível de cima.
export const ARQUIVOS_TOCADOR = ['./projeto.js', './matriz.js', './reamostrar.js', './caminho.js', './render.js'];

// Junta os textos dos arquivos tirando as linhas import/export.
export const juntarCodigo = (textos) => textos.join('\n').replace(/^import .*$/gm, '').replace(/^export /gm, '');

// HTML: uma página só, que roda sozinha. Leva o projeto em JSON e o próprio
// código de desenho, sem import/export.
export async function exportarHTML(projeto, nome) {
  const codigo = juntarCodigo(await Promise.all(ARQUIVOS_TOCADOR.map((u) => fetch(new URL(u, import.meta.url)).then((r) => r.text()))));
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Animação</title>
<style>body{margin:0;height:100vh;display:grid;place-items:center;background:#111}canvas{max-width:100vw;max-height:100vh}</style></head>
<body><canvas width="${projeto.largura}" height="${projeto.altura}"></canvas>
<script>
${codigo}
const projeto = ${JSON.stringify(projeto).replace(/</g, '\\u003c')};
const ctx = document.querySelector('canvas').getContext('2d');
let q = 0;
setInterval(() => { desenharQuadro(ctx, projeto, q); q = (q + 1) % projeto.quadros; }, 1000 / projeto.fps);
</script></body></html>`;
  baixar(nome + '.html', new Blob([html], { type: 'text/html' }));
}
