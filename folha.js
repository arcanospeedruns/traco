// Folha de sprites: onde cada quadro fica na grade e o atlas JSON no formato
// "JSON Hash" do TexturePacker, que Phaser e PixiJS leem. Só faz contas; quem
// desenha é svg.js (linha de comando) ou exportar.js (PNG no navegador).

// Nome de cada quadro no atlas: animacao_000, animacao_001...
export const nomeQuadro = (nome, q, total) => `${nome}_${String(q).padStart(Math.max(3, String(total - 1).length), '0')}`;

// Maior imagem que os navegadores costumam conseguir criar: 16384 px de
// lado e 16384² px de área.
export const LADO_MAXIMO = 16384, AREA_MAXIMA = 16384 * 16384;
export const cabeNoNavegador = (largura, altura) => largura <= LADO_MAXIMO && altura <= LADO_MAXIMO && largura * altura <= AREA_MAXIMA;

// Colunas que deixam a imagem mais perto de um quadrado (em pixels).
const colunasPadrao = (n, w, h) => Math.max(1, Math.min(n, Math.round(Math.sqrt((n * h) / w))));

// de/ate: primeiro e último quadro (começam em 0). Os nomes no atlas
// recomeçam em _000 no primeiro quadro escolhido.
export function montarFolha(projeto, { nome = 'animacao', imagem = nome + '.png', colunas, de = 0, ate = projeto.quadros - 1 } = {}) {
  const { largura: w, altura: h, fps } = projeto, n = ate - de + 1;
  const cols = Math.max(1, Math.min(n, colunas || colunasPadrao(n, w, h))), linhas = Math.ceil(n / cols);
  const posicoes = [], frames = {};
  for (let k = 0; k < n; k++) {
    const x = (k % cols) * w, y = Math.floor(k / cols) * h;
    posicoes.push({ q: de + k, x, y });
    frames[nomeQuadro(nome, k, n)] = {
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
