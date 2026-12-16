// Salvar, abrir e exportar (vídeo WebM, página HTML, imagem PNG, folha de sprites).
import { desenharQuadro, desenharCamadas } from './render.js';
import { montarFolha } from './folha.js';
import { validarProjeto, completarProjeto } from './validar.js';

export function baixar(nome, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const salvarProjeto = (projeto) =>
  baixar('animacao.traco.json', new Blob([JSON.stringify(projeto)], { type: 'application/json' }));

export function abrirProjeto() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      try {
        const p = JSON.parse(await input.files[0].text());
        const erros = validarProjeto(p);
        if (erros.length) throw new Error('Arquivo não é um projeto válido do Traço:\n' + erros.slice(0, 10).join('\n') + (erros.length > 10 ? `\n(e mais ${erros.length - 10})` : ''));
        resolve(completarProjeto(p));
      } catch (e) { reject(e); }
    };
    input.click();
  });
}

export const exportarPNG = (canvas) => canvas.toBlob((b) => baixar('quadro.png', b));

// Folha de sprites: todos os quadros numa grade PNG de fundo transparente e o
// atlas JSON (folha.js, o mesmo da linha de comando) para Phaser/PixiJS.
export function exportarFolha(projeto, nome = 'animacao') {
  const f = montarFolha(projeto, { nome });
  const canvas = document.createElement('canvas');
  canvas.width = f.largura; canvas.height = f.altura;
  const ctx = canvas.getContext('2d');
  for (const { q, x, y } of f.posicoes) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, x, y);
    ctx.beginPath(); ctx.rect(0, 0, projeto.largura, projeto.altura); ctx.clip();
    desenharCamadas(ctx, projeto, q);
    ctx.restore();
  }
  baixar(nome + '.json', new Blob([JSON.stringify(f.atlas, null, 2)], { type: 'application/json' }));
  canvas.toBlob((b) => baixar(nome + '.png', b));
}

// Vídeo: desenha cada quadro num canvas escondido e grava com o MediaRecorder
// do navegador, no ritmo do fps do projeto.
export function exportarVideo(projeto, aoTerminar) {
  const canvas = document.createElement('canvas');
  canvas.width = projeto.largura; canvas.height = projeto.altura;
  const ctx = canvas.getContext('2d');
  desenharQuadro(ctx, projeto, 0);
  const gravador = new MediaRecorder(canvas.captureStream(projeto.fps), { mimeType: 'video/webm' });
  const partes = [];
  gravador.ondataavailable = (e) => partes.push(e.data);
  gravador.onstop = () => { baixar('animacao.webm', new Blob(partes, { type: 'video/webm' })); aoTerminar?.(); };
  gravador.start();
  let q = 0;
  const passo = setInterval(() => {
    if (++q >= projeto.quadros) { clearInterval(passo); gravador.stop(); return; }
    desenharQuadro(ctx, projeto, q);
  }, 1000 / projeto.fps);
}

// Arquivos que vão dentro do HTML exportado: render.js e tudo que ele importa.
// Todos viram um script só, então não podem repetir nomes no nível de cima.
export const ARQUIVOS_TOCADOR = ['./projeto.js', './matriz.js', './reamostrar.js', './render.js'];

// Junta os textos dos arquivos tirando as linhas import/export.
export const juntarCodigo = (textos) => textos.join('\n').replace(/^import .*$/gm, '').replace(/^export /gm, '');

// HTML: uma página só, que roda sozinha. Leva o projeto em JSON e o próprio
// código de desenho, sem import/export.
export async function exportarHTML(projeto) {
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
  baixar('animacao.html', new Blob([html], { type: 'text/html' }));
}
