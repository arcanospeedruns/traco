// Caminho de movimento: entre duas chaves com interpolação, a camada pode
// seguir uma curva em vez de ir em linha reta (chave.caminho, ver
// FORMATO.md). Aqui só ficam as contas: medir o caminho, achar o ponto que
// fica a uma fração do comprimento (velocidade constante), a direção nesse
// ponto e dividir o caminho em dois. Os pontos têm o formato das formas
// (x, y, hx, hy e, se preciso, ex, ey) e o caminho é sempre aberto.
// Vai dentro do HTML exportado (os nomes não podem repetir os de render.js).

// Amostras por trecho de Bézier na tabela de comprimento.
const PASSOS_CAMINHO = 32;

// Os quatro pontos de controle do trecho que vai do ponto a ao ponto b.
const controlesTrecho = (a, b) => [a.x, a.y, a.x + a.hx, a.y + a.hy, b.x - (b.ex ?? b.hx), b.y - (b.ey ?? b.hy), b.x, b.y];

function pontoBezier(c, t) {
  const s = 1 - t, k0 = s * s * s, k1 = 3 * s * s * t, k2 = 3 * s * t * t, k3 = t * t * t;
  return { x: k0 * c[0] + k1 * c[2] + k2 * c[4] + k3 * c[6], y: k0 * c[1] + k1 * c[3] + k2 * c[5] + k3 * c[7] };
}

// Direção da curva em t (derivada). Onde a alça é zero a derivada some na
// ponta; aí vale a direção um pouco para dentro, ou a da corda. Num trecho
// de tamanho zero não há direção: null.
function direcaoBezier(c, t) {
  for (const u of [t, Math.min(Math.max(t, 1e-3), 1 - 1e-3)]) {
    const s = 1 - u;
    const dx = 3 * (s * s * (c[2] - c[0]) + 2 * s * u * (c[4] - c[2]) + u * u * (c[6] - c[4]));
    const dy = 3 * (s * s * (c[3] - c[1]) + 2 * s * u * (c[5] - c[3]) + u * u * (c[7] - c[5]));
    if (Math.hypot(dx, dy) > 1e-9) return { x: dx, y: dy };
  }
  const corda = { x: c[6] - c[0], y: c[7] - c[1] };
  return Math.hypot(corda.x, corda.y) > 1e-9 ? corda : null;
}

// Ângulo (graus) da direção d, sem pulo de 360 em relação a "perto". Sem
// direção (null), fica o "perto".
function anguloPerto(d, perto) {
  if (!d) return perto;
  const a = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  return a + 360 * Math.round((perto - a) / 360);
}

// Tabela do caminho: amostras { s (comprimento até ali), k (trecho), t, x,
// y, ang } e o comprimento total. Fica guardada pelo objeto do caminho e só
// é refeita quando os números dos pontos mudam (o editor arrasta pontos no
// lugar), então tocar a animação não mede tudo de novo a cada quadro.
const tabelasCaminho = new WeakMap();
export function medirCaminho(cam) {
  const texto = JSON.stringify(cam.pts), guardada = tabelasCaminho.get(cam);
  if (guardada?.texto === texto) return guardada.medida;
  const amostras = [];
  let s = 0, ang = 0;
  for (let k = 0; k < cam.pts.length - 1; k++) {
    const c = controlesTrecho(cam.pts[k], cam.pts[k + 1]);
    for (let i = 0; i <= PASSOS_CAMINHO; i++) {
      const t = i / PASSOS_CAMINHO, p = pontoBezier(c, t), antes = amostras.at(-1);
      if (antes) s += Math.hypot(p.x - antes.x, p.y - antes.y);
      ang = anguloPerto(direcaoBezier(c, t), antes ? ang : 0);
      amostras.push({ s, k, t, x: p.x, y: p.y, ang });
    }
  }
  const medida = { total: s, amostras };
  tabelasCaminho.set(cam, { texto, medida });
  return medida;
}

// Trecho k e t da curva a uma fração u (0 a 1) do comprimento.
function localizarNoCaminho(cam, u) {
  const { total, amostras } = medirCaminho(cam), s = u * total;
  let lo = 0, hi = amostras.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (amostras[m].s <= s) lo = m; else hi = m; }
  const a = amostras[lo], b = amostras[hi];
  if (a.k !== b.k || b.s <= a.s) return { k: b.k, t: b.t, ang: b.ang };
  // Entre duas amostras: primeiro na proporção e depois dois passos de Newton
  // (comprimento desde a amostra a ≈ corda até o ponto), para acertar onde a
  // curva acelera (perto de alças curtas).
  const c = controlesTrecho(cam.pts[a.k], cam.pts[a.k + 1]);
  let t = a.t + ((b.t - a.t) * (s - a.s)) / (b.s - a.s);
  for (let n = 0; n < 2; n++) {
    const q = pontoBezier(c, t), d = direcaoBezier(c, t), v = d ? Math.hypot(d.x, d.y) : 0;
    if (v > 1e-6) t = Math.min(b.t, Math.max(a.t, t - (a.s + Math.hypot(q.x - a.x, q.y - a.y) - s) / v));
  }
  return { k: a.k, t, ang: a.ang };
}

// Ponto do caminho a uma fração u do comprimento: { x, y, ang }. u fora de 0
// a 1 (suavizações que recuam ou passam do ponto) continua em linha reta na
// direção da ponta. ang é a direção em graus, contada sem pulos desde o início.
export function noCaminho(cam, u) {
  const { total, amostras } = medirCaminho(cam);
  if (!amostras.length) return { x: cam.pts[0]?.x ?? 0, y: cam.pts[0]?.y ?? 0, ang: 0 };
  if (u <= 0 || u >= 1 || total === 0) {
    const ponta = u < 0.5 ? amostras[0] : amostras.at(-1), r = (u < 0.5 ? u : u - 1) * total, a = (ponta.ang * Math.PI) / 180;
    return { x: ponta.x + Math.cos(a) * r, y: ponta.y + Math.sin(a) * r, ang: ponta.ang };
  }
  const { k, t, ang } = localizarNoCaminho(cam, u), c = controlesTrecho(cam.pts[k], cam.pts[k + 1]);
  return { ...pontoBezier(c, t), ang: anguloPerto(direcaoBezier(c, t), ang) };
}

// Quanto o caminho desvia a camada no progresso t: a diferença entre o ponto
// do caminho e a reta entre as pontas (somada a x/y). Com orientar, também
// quanto a direção girou além do giro de ponta a ponta (somado à rotação).
// Nas pontas (t = 0 e 1) o desvio é zero: as chaves A e B mandam ali.
export function desvioCaminho(cam, t) {
  const p = noCaminho(cam, t), a = noCaminho(cam, 0), b = noCaminho(cam, 1);
  const reta = (k) => a[k] + (b[k] - a[k]) * t;
  return { x: p.x - reta('x'), y: p.y - reta('y'), rot: cam.orientar ? p.ang - reta('ang') : 0 };
}

// Ponto com alça de saída h e de entrada e (ex/ey só se forem diferentes).
function pontoComAlcas(p, h, e) {
  const r = { x: p.x, y: p.y, hx: h.x, hy: h.y };
  return Math.abs(e.x - h.x) < 1e-9 && Math.abs(e.y - h.y) < 1e-9 ? r : { ...r, ex: e.x, ey: e.y };
}

// Divide os pontos do caminho na fração u do comprimento (divisão de de
// Casteljau: o desenho não muda). Devolve [pontos do começo, pontos do resto].
export function dividirCaminho(cam, u) {
  const { k, t } = localizarNoCaminho(cam, u), a = cam.pts[k], b = cam.pts[k + 1], c = controlesTrecho(a, b);
  const lerp = (i, j, f = t) => ({ x: c[i] + (c[j] - c[i]) * f, y: c[i + 1] + (c[j + 1] - c[i + 1]) * f });
  const q0 = lerp(0, 2), q1 = lerp(2, 4), q2 = lerp(4, 6);
  const r0 = { x: q0.x + (q1.x - q0.x) * t, y: q0.y + (q1.y - q0.y) * t }, r1 = { x: q1.x + (q2.x - q1.x) * t, y: q1.y + (q2.y - q1.y) * t };
  const m = { x: r0.x + (r1.x - r0.x) * t, y: r0.y + (r1.y - r0.y) * t };
  const meioDoCaminho = pontoComAlcas(m, { x: r1.x - m.x, y: r1.y - m.y }, { x: m.x - r0.x, y: m.y - r0.y });
  const novoA = pontoComAlcas(a, { x: q0.x - a.x, y: q0.y - a.y }, { x: a.ex ?? a.hx, y: a.ey ?? a.hy });
  const novoB = pontoComAlcas(b, { x: b.hx, y: b.hy }, { x: b.x - q2.x, y: b.y - q2.y });
  return [[...cam.pts.slice(0, k), novoA, meioDoCaminho], [meioDoCaminho, novoB, ...cam.pts.slice(k + 2)]].map((l) => structuredClone(l));
}
