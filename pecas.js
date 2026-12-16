// Operações com peças (desenhos reutilizáveis, ver projeto.js): criar uma
// peça a partir de um desenho, saber quem está dentro de quem (para não
// deixar uma peça entrar nela mesma) e medir o tamanho do que aparece.
// Não depende do navegador.
import { novaChave, novaCamada, copiar, chaveAntes } from './projeto.js';
import { estadoCamada, matriz, centro, PROFUNDIDADE_MAXIMA } from './render.js';
import { aplicar, multiplicar, IDENTIDADE } from './matriz.js';

// Peças que as chaves das camadas mostram diretamente (sem descer nelas).
export function pecasMostradas(camadas) {
  const ids = new Set();
  for (const c of camadas) for (const ch of Object.values(c.chaves)) if (ch.peca) ids.add(ch.peca.id);
  return ids;
}

// A peça a mostra a peça b, direta ou indiretamente?
export function contem(pecas, a, b, vistos = new Set()) {
  if (vistos.has(a) || !pecas[a]) return false;
  vistos.add(a);
  for (const id of pecasMostradas(pecas[a].camadas)) if (id === b || contem(pecas, id, b, vistos)) return true;
  return false;
}

// Dá para pôr a peça id dentro de "dentroDe" (id de peça, ou null = cena)?
export const podeInserir = (pecas, id, dentroDe) => dentroDe == null || (id !== dentroDe && !contem(pecas, id, dentroDe));

// A peça aparece em algum lugar (cena ou outra peça)?
export const pecaUsada = (projeto, id) =>
  [projeto, ...Object.values(projeto.pecas ?? {})].some((alvo) => pecasMostradas(alvo.camadas).has(id));

// Id novo e fixo (renomear a peça não muda o id): p1, p2...
export function novoIdPeca(pecas = {}) {
  let n = 1;
  while (pecas['p' + n]) n++;
  return 'p' + n;
}

// "Transformar em peça": o desenho da chave em vigor da camada vira uma peça
// nova de 1 quadro, com origem no centro do desenho, e a chave passa a
// mostrar a peça. As formas ficam nas mesmas coordenadas e o pivô (origem)
// é o mesmo centro de antes, então nada muda na tela. Outras chaves da camada
// com exatamente o mesmo desenho também passam a mostrar a peça, para não
// quebrar uma interpolação de movimento. Devolve o id, ou um texto de erro.
export function transformarEmPeca(projeto, alvo, camada, q) {
  const i = chaveAntes(camada, q), chave = camada.chaves[i];
  if (!chave) return { erro: 'Esta camada não tem quadro-chave aqui.' };
  if (chave.peca) return { erro: 'Esta chave já mostra uma peça.' };
  if (!chave.formas.length) return { erro: 'Não há desenho nesta chave para virar peça.' };
  projeto.pecas ??= {};
  const id = novoIdPeca(projeto.pecas), desenho = JSON.stringify(chave.formas);
  const peca = { nome: 'Peça ' + id.slice(1), origem: centro(chave.formas), quadros: 1, camadas: [novaCamada('Camada 1')] };
  peca.camadas[0].chaves[0] = novaChave(copiar(chave.formas));
  projeto.pecas[id] = peca;
  for (const ch of Object.values(camada.chaves)) {
    if (!ch.peca && JSON.stringify(ch.formas) === desenho) { ch.formas = []; ch.peca = { id, inicio: 0, modo: 'repete' }; }
  }
  return { id };
}

// Caixa {x0, y0, x1, y1} de tudo que as camadas mostram no quadro q, nas
// coordenadas de quem as contém (pelos pontos, sem contar alças), ou null.
export function caixaCamadas(camadas, q, pecas, m = IDENTIDADE, prof = 0) {
  let cx = null;
  const juntar = (p) => {
    cx = cx ? { x0: Math.min(cx.x0, p.x), y0: Math.min(cx.y0, p.y), x1: Math.max(cx.x1, p.x), y1: Math.max(cx.y1, p.y) } : { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  };
  for (const c of camadas) {
    const e = c.visivel ? estadoCamada(c, q, pecas) : null;
    if (!e) continue;
    const mc = multiplicar(m, matriz(e));
    if (e.peca) {
      const p = pecas?.[e.peca.id], dentro = p && prof < PROFUNDIDADE_MAXIMA ? caixaCamadas(p.camadas, e.peca.q, pecas, mc, prof + 1) : null;
      if (dentro) { juntar({ x: dentro.x0, y: dentro.y0 }); juntar({ x: dentro.x1, y: dentro.y1 }); }
    } else for (const f of e.formas) for (const pt of f.pts) juntar(aplicar(mc, pt));
  }
  return cx;
}

// Caixa do que a peça mostra (instância e) nas coordenadas da camada dela.
export function caixaInstancia(e, pecas) {
  const p = e?.peca && pecas?.[e.peca.id];
  return p ? caixaCamadas(p.camadas, e.peca.q, pecas) : null;
}
