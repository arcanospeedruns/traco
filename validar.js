// Modo estrito (linha de comando: validar --estrito). Confere se o projeto
// segue o formato exato de FORMATO.md; para abrir um projeto, use carregar.js,
// que é tolerante. validarProjeto devolve uma lista de textos "caminho:
// problema", vazia se estiver tudo certo. O caminho aponta o lugar exato no JSON, por exemplo
// camadas[1].chaves.12.formas[0].pts[3].hx: deve ser número.
import { SUAVIZACOES } from './render.js';

const CAMPOS = {
  projeto: ['versao', 'largura', 'altura', 'fps', 'quadros', 'fundo', 'camadas'],
  camada: ['nome', 'visivel', 'chaves'],
  chave: ['formas', 'transf', 'interpolar', 'suavizar'],
  transf: ['x', 'y', 'rot', 'escala', 'alfa'],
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
    if (!f.pts.length) erro(`${cf}.pts`, 'precisa de ao menos 1 ponto');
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
