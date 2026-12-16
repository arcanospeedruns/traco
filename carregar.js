// Abre um projeto (texto JSON ou objeto) do jeito mais tolerante possível.
// Só recusa o que impede de desenhar (não é um objeto, "camadas" não é uma
// lista). O resto é consertado com o valor padrão e vira um aviso escrito
// como na interface ("Camada 1, Quadro 61: ..."). Campos que o Traço não
// conhece são mantidos. O editor (Abrir e salvamento automático) e a linha
// de comando usam este mesmo caminho. O modo estrito fica em validar.js.
import { novoProjeto, novaTransf } from './projeto.js';
import { SUAVIZACOES } from './render.js';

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
  projeto.camadas = [];
  p.camadas.forEach((c, i) => {
    const nomeCamada = ehObjeto(c) && typeof c.nome === 'string' && c.nome ? c.nome : `Camada ${i + 1}`;
    if (!ehObjeto(c)) return avisar(nomeCamada, 'não é uma camada; foi descartada.');
    const camada = { ...c, nome: nomeCamada, visivel: c.visivel !== false, chaves: {} };
    if (!ehObjeto(c.chaves)) avisar(nomeCamada, 'sem quadros-chave legíveis; ficou vazia.');
    for (const [n, ch] of Object.entries(ehObjeto(c.chaves) ? c.chaves : {})) {
      const lugar = `${nomeCamada}, Quadro ${Number(n) + 1}`;
      if (!/^(0|[1-9]\d*)$/.test(n)) { avisar(nomeCamada, `quadro-chave "${n}" não é um número de quadro; foi descartado.`); continue; }
      if (Number(n) >= projeto.quadros) { avisar(lugar, `quadro-chave depois do fim da animação (${projeto.quadros} quadros); foi descartado.`); continue; }
      if (!ehObjeto(ch)) { avisar(lugar, 'quadro-chave ilegível; foi descartado.'); continue; }
      camada.chaves[n] = chave(ch, lugar);
    }
    projeto.camadas.push(camada);
  });
  if (!projeto.camadas.length) { projeto.camadas = padrao.camadas; avisar('', 'nenhuma camada legível; comecei com uma vazia.'); }
  return { projeto, avisos };

  function cor(v, padraoCor, aceitaNulo, lugar, nome) {
    if (v === undefined || (aceitaNulo && v === null)) return v ?? padraoCor;
    const c = lerCor(v);
    if (c) return c;
    avisar(lugar, `${nome} ${JSON.stringify(v)} não reconhecida; usei ${padraoCor ?? 'nenhuma'}.`);
    return padraoCor;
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
      const pts = f.pts.map(({ ex, ey, ...pt }) => {
        const r = { ...pt, hx: ehNumero(pt.hx) ? pt.hx : 0, hy: ehNumero(pt.hy) ? pt.hy : 0 };
        if (ehNumero(ex) && ehNumero(ey)) Object.assign(r, { ex, ey });
        return r;
      });
      formas.push({
        ...f, pts, fechado: f.fechado === true,
        traco: cor(f.traco, '#000000', true, fl, 'cor do traço'),
        preench: cor(f.preench, null, true, fl, 'cor de preenchimento'),
        esp: ehNumero(f.esp) && f.esp >= 0 ? f.esp : 2,
      });
    });
    return { ...ch, formas, transf, interpolar: ch.interpolar === true, suavizar };
  }
}
