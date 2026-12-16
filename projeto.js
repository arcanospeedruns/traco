// Modelo de dados. Um projeto tem camadas; a camada 0 fica na frente.
// Cada camada guarda quadros-chave num objeto { número do quadro: chave }.
// Uma chave tem os desenhos (formas) e a transformação da camada naquele
// quadro. Entre duas chaves, a camada repete a primeira ou, se "interpolar"
// estiver ligado, passa de uma para a outra (ver render.js).
// Peças (projeto.pecas) são desenhos reutilizáveis com linha do tempo
// própria: têm camadas e quadros como o projeto. Uma chave pode mostrar uma
// peça (chave.peca) em vez de formas; a transformação da chave a move.

export const novaTransf = () => ({ x: 0, y: 0, rot: 0, escala: 1, alfa: 1 });
export const novaChave = (formas = []) => ({ formas, transf: novaTransf(), interpolar: false, suavizar: 'linear' });
export const novaCamada = (nome) => ({ nome, visivel: true, chaves: { 0: novaChave() } });

export function novoProjeto() {
  return { versao: 1, largura: 640, altura: 360, fps: 12, quadros: 48, fundo: '#ffffff', camadas: [novaCamada('Camada 1')] };
}

// Como o tempo corre dentro de uma peça colocada numa chave.
export const MODOS_PECA = ['repete', 'uma-vez', 'parada'];

// Quadro de dentro da peça, d quadros depois da chave que a mostra. n é o
// número de quadros da peça. "repete" volta ao 0 no fim, "uma-vez" para no
// último e "parada" fica sempre no quadro inicial.
export function tempoPeca(ref, d, n) {
  const inicio = Math.min(Math.max(0, Math.round(ref.inicio ?? 0)), n - 1);
  if (ref.modo === 'parada') return inicio;
  if (ref.modo === 'uma-vez') return Math.min(inicio + d, n - 1);
  return (inicio + d) % n;
}

// Números dos quadros-chave da camada, em ordem.
export const indices = (camada) => Object.keys(camada.chaves).map(Number).sort((a, b) => a - b);

// Quadro-chave em vigor no quadro q (o último que começa em q ou antes), ou -1.
export const chaveAntes = (camada, q) => indices(camada).filter((i) => i <= q).pop() ?? -1;

// Próximo quadro-chave depois de q, ou -1.
export const chaveDepois = (camada, q) => indices(camada).find((i) => i > q) ?? -1;

export const copiar = (x) => structuredClone(x);

// A peça de id "id" em pecas, ou undefined. Só conta o que está no próprio
// objeto: um id como "constructor" ou "toString" não acha nada herdado.
export const pecaDe = (pecas, id) => (pecas && typeof id === 'string' && Object.hasOwn(pecas, id) ? pecas[id] : undefined);

// Desfazer/refazer: guarda o estado inteiro como texto antes de cada mudança
// (o editor guarda o projeto e em que peça a pessoa estava).
export function criarHistorico() {
  const passado = [], futuro = [];
  return {
    salvar(estado) { passado.push(JSON.stringify(estado)); if (passado.length > 100) passado.shift(); futuro.length = 0; },
    desfazer(estado) { if (!passado.length) return estado; futuro.push(JSON.stringify(estado)); return JSON.parse(passado.pop()); },
    refazer(estado) { if (!futuro.length) return estado; passado.push(JSON.stringify(estado)); return JSON.parse(futuro.pop()); },
  };
}
