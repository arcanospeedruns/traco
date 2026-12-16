// Abre um projeto (texto JSON ou objeto) do jeito mais tolerante possível.
// Só recusa o que impede de desenhar (não é um objeto, "camadas" não é uma
// lista). O resto é consertado com o valor padrão e vira um aviso escrito
// como na interface ("Camada 1, Quadro 61: ..."). Campos que o Traço não
// conhece são mantidos. O editor (Abrir e salvamento automático) e a linha
// de comando usam este mesmo caminho. O modo estrito fica em validar.js.
import { novoProjeto, novaTransf, novaCamada, MODOS_PECA, pecaDe } from './projeto.js';
import { SUAVIZACOES } from './render.js';
import { contem } from './pecas.js';

// Erro que impede de abrir. message: para pessoas; detalhe: técnico.
export class ErroAbrir extends Error {
  constructor(message, detalhe) { super(message); this.detalhe = detalhe; }
}

const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);

// Cor "#rrggbb" ou "#rgb" (vira "#rrggbb"). Qualquer outra coisa: undefined.
export function lerCor(v) {
  if (typeof v !== 'string') return undefined;
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + [...v.slice(1)].map((c) => c + c).join('').toLowerCase();
  return undefined;
}

export function carregarProjeto(entrada) {
  let p = entrada;
  if (typeof entrada === 'string') {
    try { p = JSON.parse(entrada.replace(/^﻿/, '')); } catch (e) {
      throw new ErroAbrir('o texto do arquivo não é um JSON válido', e.message);
    }
  }
  if (!ehObjeto(p)) throw new ErroAbrir('o arquivo não tem um projeto dentro', 'o JSON não é um objeto {…}');
  if (!Array.isArray(p.camadas)) throw new ErroAbrir('o arquivo não tem camadas', '"camadas" não é uma lista');

  const avisos = [], padrao = novoProjeto();
  const avisar = (lugar, texto) => { const t = lugar ? `${lugar}: ${texto}` : texto; avisos.push(t[0].toUpperCase() + t.slice(1)); };
  const projeto = { ...p };
  if (ehNumero(p.versao) && p.versao > 1) avisar('', 'este arquivo foi feito numa versão mais nova do Traço; algumas coisas podem não aparecer.');
  const NOMES = { largura: 'largura', altura: 'altura', fps: 'quadros por segundo', quadros: 'número de quadros' };
  for (const k of ['largura', 'altura', 'fps', 'quadros']) {
    if (ehNumero(p[k]) && p[k] >= 1) projeto[k] = Math.round(p[k]);
    else { projeto[k] = padrao[k]; avisar('', `${NOMES[k]} inválido; usei ${padrao[k]}.`); }
  }
  projeto.fundo = cor(p.fundo, padrao.fundo, false, '', 'cor de fundo');
  // Peças primeiro (as chaves da cena apontam para elas). Lugar nos avisos:
  // Peça "Asa", Camada 1, Quadro 3.
  if (p.pecas !== undefined) {
    projeto.pecas = {};
    if (!ehObjeto(p.pecas)) avisar('', 'a lista de peças está ilegível; foi descartada.');
    for (const [id, pc] of Object.entries(ehObjeto(p.pecas) ? p.pecas : {})) {
      const nome = ehObjeto(pc) && typeof pc.nome === 'string' && pc.nome ? pc.nome : id, lugar = `Peça "${nome}"`;
      if (!ehObjeto(pc)) { avisar(lugar, 'ilegível; foi descartada.'); continue; }
      // "__proto__" mudaria o tipo do objeto em vez de virar uma peça.
      if (id === '__proto__') { avisar(lugar, 'o id "__proto__" não pode ser usado; foi descartada.'); continue; }
      let quadros = 1;
      if (ehNumero(pc.quadros) && pc.quadros >= 1) quadros = Math.round(pc.quadros);
      else if (pc.quadros !== undefined) avisar(lugar, 'número de quadros inválido; usei 1.');
      const origem = { x: ehNumero(pc.origem?.x) ? pc.origem.x : 0, y: ehNumero(pc.origem?.y) ? pc.origem.y : 0 };
      if (pc.origem !== undefined && (!ehNumero(pc.origem?.x) || !ehNumero(pc.origem?.y))) avisar(lugar, 'origem inválida; usei o que deu (0 no que faltou).');
      if (!Array.isArray(pc.camadas)) avisar(lugar, 'sem camadas legíveis; ficou vazia.');
      const camadas = lerCamadas(Array.isArray(pc.camadas) ? pc.camadas : [], quadros, lugar + ', ');
      projeto.pecas[id] = { ...pc, nome, origem, quadros, camadas: camadas.length ? camadas : [novaCamada('Camada 1')] };
    }
  }
  projeto.camadas = lerCamadas(p.camadas, projeto.quadros, '');
  if (!projeto.camadas.length) { projeto.camadas = padrao.camadas; avisar('', 'nenhuma camada legível; comecei com uma vazia.'); }
  conferirPecas();
  return { projeto, avisos };

  function lerCamadas(lista, quadros, prefixo) {
    const camadas = [];
    lista.forEach((c, i) => {
      const nomeCamada = ehObjeto(c) && typeof c.nome === 'string' && c.nome ? c.nome : `Camada ${i + 1}`, onde = prefixo + nomeCamada;
      if (!ehObjeto(c)) return avisar(onde, 'não é uma camada; foi descartada.');
      const camada = { ...c, nome: nomeCamada, visivel: c.visivel !== false, chaves: {} };
      if (!ehObjeto(c.chaves)) avisar(onde, 'sem quadros-chave legíveis; ficou vazia.');
      for (const [n, ch] of Object.entries(ehObjeto(c.chaves) ? c.chaves : {})) {
        const lugar = `${onde}, Quadro ${Number(n) + 1}`;
        if (!/^(0|[1-9]\d*)$/.test(n)) { avisar(onde, `quadro-chave "${n}" não é um número de quadro; foi descartado.`); continue; }
        if (Number(n) >= quadros) { avisar(lugar, `quadro-chave depois do fim da animação (${quadros} quadros); foi descartado.`); continue; }
        if (!ehObjeto(ch)) { avisar(lugar, 'quadro-chave ilegível; foi descartado.'); continue; }
        camada.chaves[n] = chave(ch, lugar);
      }
      camadas.push(camada);
    });
    return camadas;
  }

  // Depois de ler tudo: instância de peça que não existe é ignorada, e a
  // instância que faria uma peça aparecer dentro dela mesma sai (senão o
  // desenho nunca terminaria). Só então avisa das chaves com desenho e peça.
  function conferirPecas() {
    const pecas = projeto.pecas ?? {};
    const lugares = [['', projeto], ...Object.entries(pecas).map(([id, pc]) => [`Peça "${pc.nome}", `, pc, id])];
    const instancias = (fazer) => {
      for (const [prefixo, alvo, id] of lugares) for (const c of alvo.camadas) for (const [n, ch] of Object.entries(c.chaves)) {
        if (ch.peca) fazer(ch, `${prefixo}${c.nome}, Quadro ${Number(n) + 1}`, id);
      }
    };
    instancias((ch, lugar) => {
      if (pecaDe(pecas, ch.peca.id)) return;
      avisar(lugar, `a peça "${ch.peca.id}" não existe; a chave ficou sem ela.`);
      delete ch.peca;
    });
    instancias((ch, lugar, id) => {
      if (id === undefined || !(ch.peca.id === id || contem(pecas, ch.peca.id, id))) return;
      avisar(lugar, `mostrar a peça "${pecas[ch.peca.id].nome}" aqui poria esta peça dentro dela mesma; a chave ficou sem ela.`);
      delete ch.peca;
    });
    instancias((ch, lugar) => { if (ch.formas.length) avisar(lugar, 'tem desenho e peça ao mesmo tempo; só a peça aparece.'); });
  }

  function cor(v, padraoCor, aceitaNulo, lugar, nome) {
    if (v === undefined || (aceitaNulo && v === null)) return v ?? padraoCor;
    const c = lerCor(v);
    if (c) return c;
    avisar(lugar, `${nome} ${JSON.stringify(v)} não reconhecida; usei ${padraoCor ?? 'nenhuma'}.`);
    return padraoCor;
  }

  // Ponto de forma ou de caminho: alças que faltam viram 0; ex/ey só juntos.
  function lerPonto({ ex, ey, ...pt }) {
    const r = { ...pt, hx: ehNumero(pt.hx) ? pt.hx : 0, hy: ehNumero(pt.hy) ? pt.hy : 0 };
    if (ehNumero(ex) && ehNumero(ey)) Object.assign(r, { ex, ey });
    return r;
  }

  function chave(ch, lugar) {
    const transf = novaTransf();
    for (const k in transf) {
      const v = ch.transf?.[k];
      if (ehNumero(v)) transf[k] = v;
      else if (v !== undefined) avisar(lugar, `valor de ${k} inválido; usei ${transf[k]}.`);
    }
    let suavizar = ch.suavizar ?? 'linear';
    if (!Object.hasOwn(SUAVIZACOES, suavizar)) { avisar(lugar, `suavização "${suavizar}" desconhecida; usei linear.`); suavizar = 'linear'; }
    if (ch.formas !== undefined && !Array.isArray(ch.formas)) avisar(lugar, 'formas ilegíveis; o quadro-chave ficou vazio.');
    const formas = [];
    (Array.isArray(ch.formas) ? ch.formas : []).forEach((f, j) => {
      const fl = `${lugar}, forma ${j + 1}`;
      if (!ehObjeto(f) || !Array.isArray(f.pts) || !f.pts.length) return avisar(fl, 'sem pontos; foi descartada.');
      if (!f.pts.every((pt) => ehObjeto(pt) && ehNumero(pt.x) && ehNumero(pt.y))) return avisar(fl, 'tem pontos sem posição; foi descartada.');
      formas.push({
        ...f, pts: f.pts.map(lerPonto), fechado: f.fechado === true,
        traco: cor(f.traco, '#000000', true, fl, 'cor do traço'),
        preench: cor(f.preench, null, true, fl, 'cor de preenchimento'),
        esp: ehNumero(f.esp) && f.esp >= 0 ? f.esp : 2,
      });
    });
    const r = { ...ch, formas, transf, interpolar: ch.interpolar === true, suavizar };
    // Caminho de movimento: a lista "meio" (pode ser vazia) com pontos que
    // têm posição; senão sai (a camada volta a andar em linha reta). Alça
    // das pontas que falta ou é ilegível vira zero.
    if (ch.caminho !== undefined) {
      const cam = ch.caminho, meio = ehObjeto(cam) && Array.isArray(cam.meio) ? cam.meio : null;
      const vetor = (v) => (ehObjeto(v) && ehNumero(v.x) && ehNumero(v.y) ? { x: v.x, y: v.y } : { x: 0, y: 0 });
      if (meio?.every((pt) => ehObjeto(pt) && ehNumero(pt.x) && ehNumero(pt.y))) r.caminho = { meio: meio.map(lerPonto), saida: vetor(cam.saida), chegada: vetor(cam.chegada), orientar: cam.orientar === true };
      else { avisar(lugar, 'caminho de movimento ilegível (precisa da lista "meio", com x e y em cada ponto); foi descartado.'); delete r.caminho; }
    }
    if (ch.peca !== undefined) {
      if (!ehObjeto(ch.peca) || typeof ch.peca.id !== 'string') { avisar(lugar, 'peça ilegível; a chave ficou sem ela.'); delete r.peca; return r; }
      let modo = ch.peca.modo ?? 'repete', inicio = ch.peca.inicio ?? 0;
      if (!MODOS_PECA.includes(modo)) { avisar(lugar, `modo da peça "${modo}" desconhecido; usei repete.`); modo = 'repete'; }
      if (!ehNumero(inicio) || inicio < 0) { avisar(lugar, 'quadro inicial da peça inválido; usei 1.'); inicio = 0; }
      r.peca = { ...ch.peca, inicio: Math.round(inicio), modo };
    }
    return r;
  }
}
