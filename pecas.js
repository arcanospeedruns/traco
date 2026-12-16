// Operações com peças (desenhos reutilizáveis, ver projeto.js): criar uma
// peça a partir de um desenho, saber quem está dentro de quem (para não
// deixar uma peça entrar nela mesma) e medir o tamanho do que aparece.
// Não depende do navegador.
import { novaChave, novaCamada, copiar, chaveAntes, chaveDepois, pecaDe } from './projeto.js';
import { estadoCamada, matriz, centro } from './render.js';
import { aplicar, multiplicar, IDENTIDADE } from './matriz.js';

const ehObjeto = (v) => v !== null && typeof v === 'object';

// Ids das peças que as chaves das camadas mostram diretamente (sem descer
// nelas). Tolera entrada ruim (validar.js usa isto antes de conferir tudo).
export function pecasMostradas(camadas) {
  const ids = new Set();
  for (const c of Array.isArray(camadas) ? camadas : []) {
    if (!ehObjeto(c) || !ehObjeto(c.chaves)) continue;
    for (const ch of Object.values(c.chaves)) if (ehObjeto(ch) && ehObjeto(ch.peca) && typeof ch.peca.id === 'string') ids.add(ch.peca.id);
  }
  return ids;
}

// Ids de todas as peças que a peça id mostra, direta ou indiretamente
// (para numa peça que já foi vista, então ciclos não travam).
export function pecasDentro(pecas, id, achadas = new Set()) {
  for (const outra of pecasMostradas(pecaDe(pecas, id)?.camadas)) {
    if (achadas.has(outra)) continue;
    achadas.add(outra);
    pecasDentro(pecas, outra, achadas);
  }
  return achadas;
}

// A peça a mostra a peça b, direta ou indiretamente? contem(pecas, id, id)
// diz se a peça aparece dentro dela mesma (ciclo). Usado ao abrir
// (carregar.js), no modo estrito (validar.js) e no editor.
export const contem = (pecas, a, b) => pecasDentro(pecas, a).has(b);

// Dá para pôr a peça id dentro de "dentroDe" (id de peça, ou null = cena)?
export const podeInserir = (pecas, id, dentroDe) => dentroDe == null || (id !== dentroDe && !contem(pecas, id, dentroDe));

// A peça aparece em algum lugar (cena ou outra peça)?
export const pecaUsada = (projeto, id) =>
  [projeto, ...Object.values(projeto.pecas ?? {})].some((alvo) => pecasMostradas(alvo.camadas).has(id));

// Id novo e fixo (renomear a peça não muda o id): p1, p2...
export function novoIdPeca(pecas = {}) {
  let n = 1;
  while (Object.hasOwn(pecas, 'p' + n)) n++;
  return 'p' + n;
}

// A chave a passa por uma transformação de forma até b (o desenho muda no
// caminho)? Com a mesma lista de formas dos dois lados só a posição anda.
const mudaDeForma = (a, b) => !!(a?.interpolar && b && !a.peca && !b.peca && JSON.stringify(a.formas) !== JSON.stringify(b.formas));

// Por que a chave em vigor no quadro q não pode virar peça (texto), ou null.
// Uma chave numa transformação de forma é recusada: a peça só tem o desenho
// desta chave, e o caminho até a vizinha deixaria de se transformar.
export function motivoParaNaoTransformar(camada, q) {
  const i = chaveAntes(camada, q), chave = camada?.chaves[i];
  if (!chave) return 'Esta camada não tem quadro-chave aqui.';
  if (chave.peca) return 'Esta chave já mostra uma peça.';
  if (!chave.formas.length) return 'Não há desenho nesta chave para virar peça.';
  if (mudaDeForma(chave, camada.chaves[chaveDepois(camada, i)]) || mudaDeForma(camada.chaves[chaveAntes(camada, i - 1)], chave)) {
    return 'Esta chave faz parte de uma transformação de forma (o desenho muda até a chave vizinha); virar peça mudaria a animação. Desligue "Interpolar" nesse trecho, ou desenhe numa camada só para a peça.';
  }
  return null;
}

// "Transformar em peça": o desenho da chave em vigor da camada vira uma peça
// nova de 1 quadro, com origem no centro do desenho, e a chave passa a
// mostrar a peça. As formas ficam nas mesmas coordenadas e o pivô (origem)
// é o mesmo centro de antes, então a chave aparece igual. Só essa chave muda
// (outras chaves com o mesmo desenho continuam com formas: trocá-las quebraria
// a interpolação de forma com as vizinhas). Devolve { id } ou { erro }.
export function transformarEmPeca(projeto, camada, q) {
  const erro = motivoParaNaoTransformar(camada, q), chave = camada.chaves[chaveAntes(camada, q)];
  if (erro) return { erro };
  projeto.pecas ??= {};
  const id = novoIdPeca(projeto.pecas);
  const peca = { nome: 'Peça ' + id.slice(1), origem: centro(chave.formas), quadros: 1, camadas: [novaCamada('Camada 1')] };
  peca.camadas[0].chaves[0] = novaChave(copiar(chave.formas));
  projeto.pecas[id] = peca;
  chave.formas = [];
  chave.peca = { id, inicio: 0, modo: 'repete' };
  return { id };
}

// Caixa {x0, y0, x1, y1} de tudo que as camadas mostram no quadro q, nas
// coordenadas de quem as contém (pelos pontos, sem contar alças), ou null.
// abertas: ids das peças por fora destas camadas (uma peça não entra nela
// mesma, mesmo num projeto com ciclo).
export function caixaCamadas(camadas, q, pecas, m = IDENTIDADE, abertas = new Set()) {
  let cx = null;
  const juntar = (p) => {
    cx = cx ? { x0: Math.min(cx.x0, p.x), y0: Math.min(cx.y0, p.y), x1: Math.max(cx.x1, p.x), y1: Math.max(cx.y1, p.y) } : { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  };
  for (const c of camadas) {
    const e = c.visivel ? estadoCamada(c, q, pecas) : null;
    if (!e) continue;
    const mc = multiplicar(m, matriz(e));
    if (e.peca) {
      const p = pecaDe(pecas, e.peca.id), dentro = p && !abertas.has(e.peca.id) ? caixaCamadas(p.camadas, e.peca.q, pecas, mc, new Set(abertas).add(e.peca.id)) : null;
      if (dentro) { juntar({ x: dentro.x0, y: dentro.y0 }); juntar({ x: dentro.x1, y: dentro.y1 }); }
    } else for (const f of e.formas) for (const pt of f.pts) juntar(aplicar(mc, pt));
  }
  return cx;
}

// Caixa do que a peça mostra (instância e) nas coordenadas da camada dela.
export function caixaInstancia(e, pecas) {
  const p = e?.peca && pecaDe(pecas, e.peca.id);
  return p ? caixaCamadas(p.camadas, e.peca.q, pecas) : null;
}
