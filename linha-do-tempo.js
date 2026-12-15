// Linha do tempo: uma linha por camada, uma célula por quadro.
// Bolinha = quadro-chave (vazada se não tem desenho); cinza = o quadro repete
// a chave anterior; colorido = interpolação até a próxima chave.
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
  const { projeto } = ed;

  // Régua com os números dos quadros.
  const regua = el('div', 'linha regua');
  regua.append(el('div', 'nome-camada', ''));
  const numeros = el('div', 'celulas');
  for (let q = 0; q < projeto.quadros; q++) {
    const c = el('div', 'celula', (q + 1) % 5 === 0 || q === 0 ? String(q + 1) : '');
    c.onclick = () => ed.irPara(q, ed.camada);
    numeros.append(c);
  }
  regua.append(numeros);
  raiz.append(regua);

  projeto.camadas.forEach((camada, n) => {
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
    for (let q = 0; q < projeto.quadros; q++) {
      const c = el('div', 'celula');
      const i = chaveAntes(camada, q), chave = camada.chaves[i];
      if (chaves.includes(q)) c.classList.add(chave.formas.length ? 'chave' : 'chave-vazia');
      if (i >= 0 && chave.formas.length) c.classList.add('ocupado');
      if (i >= 0 && chave.interpolar && chaveDepois(camada, q) >= 0) c.classList.add('interp');
      c.onclick = () => ed.irPara(q, n);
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
