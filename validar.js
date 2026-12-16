// Confere um projeto antes de usar e completa os campos opcionais.
// validarProjeto devolve uma lista de textos "caminho: problema", vazia se
// estiver tudo certo. O caminho aponta o lugar exato no JSON, por exemplo
// camadas[1].chaves.12.formas[0].pts[3].hx: deve ser número.
import { SUAVIZACOES } from './render.js';

// Valor usado quando o campo opcional não aparece no arquivo.
export const PADROES = {
  projeto: { versao: 1, fundo: '#ffffff' },
  camada: { visivel: true },                       // nome: "Camada N"
  chave: { interpolar: false, suavizar: 'linear' },
  transf: { x: 0, y: 0, rot: 0, escala: 1, alfa: 1 },
  forma: { fechado: false, traco: '#000000', esp: 2, preench: null },
  ponto: { hx: 0, hy: 0 },                         // ex, ey: só se a alça de entrada for diferente
};

const CAMPOS = {
  projeto: ['versao', 'largura', 'altura', 'fps', 'quadros', 'fundo', 'camadas'],
  camada: ['nome', 'visivel', 'chaves'],
  chave: ['formas', 'transf', 'interpolar', 'suavizar'],
  transf: Object.keys(PADROES.transf),
  forma: ['pts', 'fechado', 'traco', 'esp', 'preench'],
  ponto: ['x', 'y', 'hx', 'hy', 'ex', 'ey'],
};

const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);
const ehCor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

export function validarProjeto(p) {
  const erros = [];
  const erro = (caminho, msg) => erros.push(`${caminho}: ${msg}`);
  const juntar = (base, k) => (base ? `${base}.${k}` : k);

  // Confere tipo de objeto e campos desconhecidos (pega erro de digitação).
  function objeto(v, caminho, tipo) {
    if (!ehObjeto(v)) { erro(caminho || '(raiz)', 'deve ser um objeto {…}'); return false; }
    for (const k of Object.keys(v)) if (!CAMPOS[tipo].includes(k)) erro(juntar(caminho, k), `campo desconhecido (aceitos: ${CAMPOS[tipo].join(', ')})`);
    return true;
  }
  // Confere um campo. regra(v) devolve a mensagem de erro ou nada.
  function campo(obj, k, caminho, regra, obrigatorio = false) {
    if (obj[k] === undefined) { if (obrigatorio) erro(juntar(caminho, k), 'falta (obrigatório)'); return; }
    const msg = regra(obj[k]);
    if (msg) erro(juntar(caminho, k), msg);
  }
  const numero = (min, inteiro) => (v) =>
    !ehNumero(v) ? 'deve ser número' : inteiro && !Number.isInteger(v) ? 'deve ser inteiro' : v < min ? `deve ser ≥ ${min}` : null;
  const cor = (aceitaNulo) => (v) => (ehCor(v) || (aceitaNulo && v === null) ? null : `deve ser cor "#rrggbb"${aceitaNulo ? ' ou null' : ''}`);
  const logico = (v) => (typeof v === 'boolean' ? null : 'deve ser true ou false');

  if (!objeto(p, '', 'projeto')) return erros;
  campo(p, 'versao', '', (v) => (v === 1 ? null : 'deve ser 1'));
  for (const k of ['largura', 'altura', 'quadros', 'fps']) campo(p, k, '', numero(1, true), true);
  campo(p, 'fundo', '', cor(false));
  const quadros = Number.isInteger(p.quadros) && p.quadros >= 1 ? p.quadros : Infinity;
  if (!Array.isArray(p.camadas)) return erro('camadas', 'deve ser uma lista [...] com ao menos uma camada'), erros;
  if (!p.camadas.length) erro('camadas', 'precisa de ao menos uma camada');

  p.camadas.forEach((c, i) => {
    const cc = `camadas[${i}]`;
    if (!objeto(c, cc, 'camada')) return;
    campo(c, 'nome', cc, (v) => (typeof v === 'string' ? null : 'deve ser texto'));
    campo(c, 'visivel', cc, logico);
    if (!ehObjeto(c.chaves)) return erro(`${cc}.chaves`, 'deve ser um objeto { "número do quadro": chave }');
    for (const [n, ch] of Object.entries(c.chaves)) {
      const ck = `${cc}.chaves.${n}`;
      if (!/^(0|[1-9]\d*)$/.test(n)) erro(ck, 'o nome da chave deve ser o número do quadro (0, 1, 2…)');
      else if (Number(n) >= quadros) erro(ck, `quadro fora do projeto (vai de 0 a ${quadros - 1})`);
      if (!objeto(ch, ck, 'chave')) continue;
      campo(ch, 'interpolar', ck, logico);
      campo(ch, 'suavizar', ck, (v) => (typeof v === 'string' && Object.hasOwn(SUAVIZACOES, v) ? null : `deve ser uma de: ${Object.keys(SUAVIZACOES).join(', ')}`));
      if (ch.transf !== undefined && objeto(ch.transf, `${ck}.transf`, 'transf')) {
        for (const k of CAMPOS.transf) campo(ch.transf, k, `${ck}.transf`, numero(-Infinity));
      }
      if (!Array.isArray(ch.formas)) { erro(`${ck}.formas`, 'deve ser uma lista [...] (pode ser vazia)'); continue; }
      ch.formas.forEach((f, j) => validarForma(f, `${ck}.formas[${j}]`));
    }
  });

  function validarForma(f, cf) {
    if (!objeto(f, cf, 'forma')) return;
    campo(f, 'fechado', cf, logico);
    campo(f, 'traco', cf, cor(true));
    campo(f, 'preench', cf, cor(true));
    campo(f, 'esp', cf, numero(0));
    if (!Array.isArray(f.pts)) return erro(`${cf}.pts`, 'deve ser uma lista de pontos {x, y, hx, hy}');
    if (f.pts.length < 2) erro(`${cf}.pts`, `precisa de ao menos 2 pontos (tem ${f.pts.length})`);
    f.pts.forEach((pt, k) => {
      const cp = `${cf}.pts[${k}]`;
      if (!objeto(pt, cp, 'ponto')) return;
      for (const c of ['x', 'y']) campo(pt, c, cp, numero(-Infinity), true);
      for (const c of ['hx', 'hy', 'ex', 'ey']) campo(pt, c, cp, numero(-Infinity));
      if ((pt.ex === undefined) !== (pt.ey === undefined)) erro(cp, 'ex e ey vêm juntos (ou nenhum dos dois)');
    });
  }
  return erros;
}

// Cópia do projeto com todos os campos opcionais preenchidos. Use depois de
// validarProjeto dar lista vazia.
export function completarProjeto(p) {
  return {
    ...PADROES.projeto, ...p,
    camadas: p.camadas.map((c, i) => ({
      nome: `Camada ${i + 1}`, ...PADROES.camada, ...c,
      chaves: Object.fromEntries(Object.entries(c.chaves).map(([n, ch]) => [n, {
        ...PADROES.chave, ...ch,
        transf: { ...PADROES.transf, ...ch.transf },
        formas: ch.formas.map((f) => ({ ...PADROES.forma, ...f, pts: f.pts.map((pt) => ({ ...PADROES.ponto, ...pt })) })),
      }])),
    })),
  };
}
