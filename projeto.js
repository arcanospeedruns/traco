// Modelo de dados. Um projeto tem camadas; a camada 0 fica na frente.
// Cada camada guarda quadros-chave num objeto { número do quadro: chave }.
// Uma chave tem os desenhos (formas) e a transformação da camada naquele
// quadro. Entre duas chaves, a camada repete a primeira ou, se "interpolar"
// estiver ligado, passa de uma para a outra (ver render.js).

export const novaTransf = () => ({ x: 0, y: 0, rot: 0, escala: 1, alfa: 1 });
export const novaChave = (formas = []) => ({ formas, transf: novaTransf(), interpolar: false, suavizar: 'linear' });
export const novaCamada = (nome) => ({ nome, visivel: true, chaves: { 0: novaChave() } });

export function novoProjeto() {
  return { versao: 1, largura: 640, altura: 360, fps: 12, quadros: 48, fundo: '#ffffff', camadas: [novaCamada('Camada 1')] };
}

// Números dos quadros-chave da camada, em ordem.
export const indices = (camada) => Object.keys(camada.chaves).map(Number).sort((a, b) => a - b);

// Quadro-chave em vigor no quadro q (o último que começa em q ou antes), ou -1.
export const chaveAntes = (camada, q) => indices(camada).filter((i) => i <= q).pop() ?? -1;

// Próximo quadro-chave depois de q, ou -1.
export const chaveDepois = (camada, q) => indices(camada).find((i) => i > q) ?? -1;

export const copiar = (x) => structuredClone(x);

// Desfazer/refazer: guarda o projeto inteiro como texto antes de cada mudança.
export function criarHistorico() {
  const passado = [], futuro = [];
  return {
    salvar(projeto) { passado.push(JSON.stringify(projeto)); if (passado.length > 100) passado.shift(); futuro.length = 0; },
    desfazer(projeto) { if (!passado.length) return projeto; futuro.push(JSON.stringify(projeto)); return JSON.parse(passado.pop()); },
    refazer(projeto) { if (!futuro.length) return projeto; passado.push(JSON.stringify(projeto)); return JSON.parse(futuro.pop()); },
  };
}
