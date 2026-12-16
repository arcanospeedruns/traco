// Linha do tempo: uma linha por camada, uma célula por quadro.
// Bolinha = quadro-chave (vazada se não tem desenho); cinza = o quadro repete
// a chave anterior; colorido = interpolação até a próxima chave (com um
// risco azul embaixo se segue um caminho de movimento); quadros que
// mostram uma peça ficam com outra cor. Dentro de uma peça, mostra as
// camadas e os quadros da peça (ed.alvo()), mais células apagadas depois
// do fim (até o número de quadros da cena): clicar numa delas deixa a peça
// mais longa até ali (ed.estender).
import { indices, chaveAntes, chaveDepois } from './projeto.js';

export const LARGURA_CELULA = 14;

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
}

export function montarLinhaDoTempo(raiz, ed) {
  raiz.replaceChildren();
  const alvo = ed.alvo(), total = ed.pilha.length ? Math.max(alvo.quadros, ed.projeto.quadros) : alvo.quadros;
  const clicar = (q, n) => (q < alvo.quadros ? ed.irPara(q, n) : ed.estender(q, n));

  // Régua com os números dos quadros.
  const regua = el('div', 'linha regua');
  regua.append(el('div', 'nome-camada', ''));
  const numeros = el('div', 'celulas');
  for (let q = 0; q < total; q++) {
    const c = el('div', 'celula' + (q < alvo.quadros ? '' : ' alem'), (q + 1) % 5 === 0 || q === 0 ? String(q + 1) : '');
    c.onclick = () => clicar(q, ed.camada);
    numeros.append(c);
  }
  regua.append(numeros);
  raiz.append(regua);

  alvo.camadas.forEach((camada, n) => {
    const linha = el('div', 'linha' + (n === ed.camada ? ' atual' : ''));

    const nome = el('div', 'nome-camada');
    const olho = el('button', 'olho' + (camada.visivel ? '' : ' fechado'), camada.visivel ? '●' : '○');
    olho.title = 'Mostrar/esconder camada';
    olho.onclick = () => { camada.visivel = !camada.visivel; ed.atualizar(); };
    const texto = el('span', '', camada.nome);
    texto.contentEditable = 'true';
    texto.spellcheck = false;
    texto.onblur = () => { camada.nome = texto.textContent.trim() || camada.nome; ed.atualizar(); };
    texto.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); texto.blur(); } e.stopPropagation(); };
    nome.onclick = () => ed.irPara(ed.q, n);
    nome.append(olho, texto);

    const celulas = el('div', 'celulas');
    const chaves = indices(camada);
    for (let q = 0; q < alvo.quadros; q++) {
      const c = el('div', 'celula');
      const i = chaveAntes(camada, q), chave = camada.chaves[i], cheia = i >= 0 && (chave.formas.length || chave.peca);
      if (chaves.includes(q)) c.classList.add(cheia ? 'chave' : 'chave-vazia');
      if (cheia) c.classList.add(chave.peca ? 'peca' : 'ocupado');
      if (i >= 0 && chave.interpolar && chaveDepois(camada, q) >= 0) c.classList.add('interp', ...(chave.caminho ? ['com-caminho'] : []));
      c.onclick = () => clicar(q, n);
      celulas.append(c);
    }
    for (let q = alvo.quadros; q < total; q++) {
      const c = el('div', 'celula alem');
      c.title = 'Depois do fim da peça: clique para ela ficar mais longa até aqui';
      c.onclick = () => clicar(q, n);
      celulas.append(c);
    }
    linha.append(nome, celulas);
    raiz.append(linha);
  });

  const agulha = el('div', 'agulha');
  raiz.append(agulha);
  moverAgulha(raiz, ed.q);
}

// Só move a linha vermelha (usado durante o play, sem remontar tudo).
export function moverAgulha(raiz, q) {
  const agulha = raiz.querySelector('.agulha');
  const inicio = raiz.querySelector('.regua .celulas');
  if (agulha && inicio) agulha.style.left = inicio.offsetLeft + q * LARGURA_CELULA + LARGURA_CELULA / 2 + 'px';
}
