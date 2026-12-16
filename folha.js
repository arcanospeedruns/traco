// Folha de sprites: onde cada quadro fica na grade e o atlas JSON no formato
// "JSON Hash" do TexturePacker, que Phaser e PixiJS leem. Só faz contas; quem
// desenha é svg.js (linha de comando) ou exportar.js (PNG no navegador).

// Nome de cada quadro no atlas: animacao_000, animacao_001...
export const nomeQuadro = (nome, q, total) => `${nome}_${String(q).padStart(Math.max(3, String(total - 1).length), '0')}`;

// Colunas que deixam a imagem mais perto de um quadrado (em pixels).
const colunasPadrao = (p) => Math.max(1, Math.min(p.quadros, Math.round(Math.sqrt((p.quadros * p.altura) / p.largura))));

export function montarFolha(projeto, { nome = 'animacao', imagem = nome + '.png', colunas } = {}) {
  const { quadros: n, largura: w, altura: h, fps } = projeto;
  const cols = Math.max(1, Math.min(n, colunas ?? colunasPadrao(projeto))), linhas = Math.ceil(n / cols);
  const posicoes = [], frames = {};
  for (let q = 0; q < n; q++) {
    const x = (q % cols) * w, y = Math.floor(q / cols) * h;
    posicoes.push({ q, x, y });
    frames[nomeQuadro(nome, q, n)] = {
      frame: { x, y, w, h }, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h },
      duration: Math.round(1000 / fps),
    };
  }
  // "animations" é lido pelo PixiJS (AnimatedSprite); o Phaser ignora.
  const atlas = {
    frames,
    animations: { [nome]: Object.keys(frames) },
    meta: {
      app: 'Traço', version: '1.0', image: imagem, format: 'RGBA8888',
      size: { w: cols * w, h: linhas * h }, scale: '1',
      frameTags: [{ name: nome, from: 0, to: n - 1, direction: 'forward' }],
    },
  };
  return { colunas: cols, linhas, largura: cols * w, altura: linhas * h, posicoes, atlas };
}
