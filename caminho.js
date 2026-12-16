// Caminho de movimento: entre duas chaves com interpolação, a camada pode
// seguir uma curva em vez de ir em linha reta (chave.caminho, ver
// FORMATO.md). Aqui só ficam as contas: montar a curva a partir das chaves,
// medir, achar o ponto que fica a uma fração do comprimento (velocidade
// constante), a direção nesse ponto e dividir a curva em duas.
//
// O que se guarda não repete as chaves: as pontas da curva são sempre as
// posições (pivô + x/y) das chaves A e B. Ficam guardados só os pontos do
// meio e as alças das pontas:
//   { meio: [{ x, y, hx, hy, ex?, ey? }], saida: { x, y }, chegada: { x, y }, orientar }
// O ponto k de n do meio é contado a partir da reta A→B: x/y é quanto ele se
// afasta do lugar que fica a (k+1)/(n+1) do caminho de A até B. Assim, mover
// A ou B estica a curva como um elástico (os pontos perto de A andam quase
// junto com A, os perto de B com B), e com A e B no mesmo lugar (um laço)
// continua valendo. As alças (hx/hy, ex/ey, saida, chegada) são vetores, como
// nas formas: a curva sai de A na direção de saida e chega em B vindo de
// B − chegada.
// Vai dentro do HTML exportado (os nomes não podem repetir os de render.js).

// Amostras por trecho de Bézier na tabela de comprimento.
const PASSOS_CAMINHO = 32;
const ZERO = { x: 0, y: 0 };

// Pontos da curva (iguais aos das formas) entre as posições pa e pb.
export function pontosDoCaminho(cam, pa, pb) {
  const n = cam.meio.length, s = cam.saida ?? ZERO, c = cam.chegada ?? ZERO;
  const meio = cam.meio.map((p, k) => {
    const w = (k + 1) / (n + 1);
    return { ...p, x: pa.x + (pb.x - pa.x) * w + p.x, y: pa.y + (pb.y - pa.y) * w + p.y };
  });
  return [{ x: pa.x, y: pa.y, hx: s.x, hy: s.y }, ...meio, { x: pb.x, y: pb.y, hx: c.x, hy: c.y }];
}

// O contrário: dos pontos da curva (no nível) para o que se guarda. pa e pb
// são as posições das chaves (padrão: as pontas dos pontos).
export function guardarCaminho(pts, orientar = false, pa = pts[0], pb = pts.at(-1)) {
  const n = pts.length - 2, ini = pts[0], fim = pts.at(-1);
  const meio = pts.slice(1, -1).map((p, k) => {
    const w = (k + 1) / (n + 1);
    return { ...p, x: p.x - (pa.x + (pb.x - pa.x) * w), y: p.y - (pa.y + (pb.y - pa.y) * w) };
  });
  return { meio, saida: { x: ini.hx, y: ini.hy }, chegada: { x: fim.ex ?? fim.hx, y: fim.ey ?? fim.hy }, orientar };
}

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

// Mede os pontos: a curva { pts, total, amostras }, com amostras { s
// (comprimento até ali), k (trecho), t, x, y, ang }. ang é contado sem pulos
// desde o começo, que fica entre −180 e 180.
export function medirCaminho(pts) {
  const amostras = [];
  let s = 0, ang = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const c = controlesTrecho(pts[k], pts[k + 1]);
    for (let i = 0; i <= PASSOS_CAMINHO; i++) {
      const t = i / PASSOS_CAMINHO, p = pontoBezier(c, t), antes = amostras.at(-1);
      if (antes) s += Math.hypot(p.x - antes.x, p.y - antes.y);
      ang = anguloPerto(direcaoBezier(c, t), antes ? ang : 0);
      amostras.push({ s, k, t, x: p.x, y: p.y, ang });
    }
  }
  return { pts, total: s, amostras };
}

// A curva de um caminho guardado entre as posições pa e pb. Fica guardada
// junto do objeto do caminho e só é medida de novo quando algum número muda
// (o editor arrasta pontos no lugar; mover uma chave muda pa ou pb), então
// tocar a animação não mede tudo a cada quadro.
const curvasGuardadas = new WeakMap();
export function curvaDoCaminho(cam, pa, pb) {
  const nums = [pa.x, pa.y, pb.x, pb.y, cam.saida?.x, cam.saida?.y, cam.chegada?.x, cam.chegada?.y];
  for (const p of cam.meio) nums.push(p.x, p.y, p.hx, p.hy, p.ex, p.ey);
  const g = curvasGuardadas.get(cam);
  if (g && g.nums.length === nums.length && g.nums.every((v, i) => v === nums[i])) return g.curva;
  const curva = medirCaminho(pontosDoCaminho(cam, pa, pb));
  curvasGuardadas.set(cam, { nums, curva });
  return curva;
}

// Trecho k e t da curva a uma fração u (0 a 1) do comprimento.
function localizarNoCaminho(curva, u) {
  const { total, amostras, pts } = curva, s = u * total;
  let lo = 0, hi = amostras.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (amostras[m].s <= s) lo = m; else hi = m; }
  const a = amostras[lo], b = amostras[hi];
  if (a.k !== b.k || b.s <= a.s) return { k: b.k, t: b.t, ang: b.ang };
  // Entre duas amostras: primeiro na proporção e depois dois passos de Newton
  // (comprimento desde a amostra a ≈ corda até o ponto), para acertar onde a
  // curva acelera (perto de alças curtas).
  const c = controlesTrecho(pts[a.k], pts[a.k + 1]);
  let t = a.t + ((b.t - a.t) * (s - a.s)) / (b.s - a.s);
  for (let n = 0; n < 2; n++) {
    const q = pontoBezier(c, t), d = direcaoBezier(c, t), v = d ? Math.hypot(d.x, d.y) : 0;
    if (v > 1e-6) t = Math.min(b.t, Math.max(a.t, t - (a.s + Math.hypot(q.x - a.x, q.y - a.y) - s) / v));
  }
  return { k: a.k, t, ang: a.ang };
}

// Ponto da curva a uma fração u do comprimento: { x, y, ang }. u fora de 0
// a 1 (suavizações que recuam ou passam do ponto) continua em linha reta na
// direção da ponta. ang é a direção em graus, contada sem pulos desde o início.
export function noCaminho(curva, u) {
  const { total, amostras, pts } = curva;
  if (u <= 0 || u >= 1 || total === 0) {
    const ponta = u < 0.5 ? amostras[0] : amostras.at(-1), r = (u < 0.5 ? u : u - 1) * total, a = (ponta.ang * Math.PI) / 180;
    return { x: ponta.x + Math.cos(a) * r, y: ponta.y + Math.sin(a) * r, ang: ponta.ang };
  }
  const { k, t, ang } = localizarNoCaminho(curva, u), c = controlesTrecho(pts[k], pts[k + 1]);
  return { ...pontoBezier(c, t), ang: anguloPerto(direcaoBezier(c, t), ang) };
}

// Ponto com alça de saída h e de entrada e (ex/ey só se forem diferentes).
export function pontoComAlcas(p, h, e) {
  const r = { x: p.x, y: p.y, hx: h.x, hy: h.y };
  return Math.abs(e.x - h.x) < 1e-9 && Math.abs(e.y - h.y) < 1e-9 ? r : { ...r, ex: e.x, ey: e.y };
}

// Divide os pontos da curva na fração u (0 < u < 1) do comprimento (divisão
// de de Casteljau: o desenho não muda). Devolve [pontos do começo, pontos do resto].
export function dividirCaminho(curva, u) {
  const { pts } = curva, { k, t } = localizarNoCaminho(curva, u), a = pts[k], b = pts[k + 1], c = controlesTrecho(a, b);
  const lerp = (i, j, f = t) => ({ x: c[i] + (c[j] - c[i]) * f, y: c[i + 1] + (c[j + 1] - c[i + 1]) * f });
  const q0 = lerp(0, 2), q1 = lerp(2, 4), q2 = lerp(4, 6);
  const r0 = { x: q0.x + (q1.x - q0.x) * t, y: q0.y + (q1.y - q0.y) * t }, r1 = { x: q1.x + (q2.x - q1.x) * t, y: q1.y + (q2.y - q1.y) * t };
  const m = { x: r0.x + (r1.x - r0.x) * t, y: r0.y + (r1.y - r0.y) * t };
  const meioDaCurva = pontoComAlcas(m, { x: r1.x - m.x, y: r1.y - m.y }, { x: m.x - r0.x, y: m.y - r0.y });
  const novoA = pontoComAlcas(a, { x: q0.x - a.x, y: q0.y - a.y }, { x: a.ex ?? a.hx, y: a.ey ?? a.hy });
  const novoB = pontoComAlcas(b, { x: b.hx, y: b.hy }, { x: b.x - q2.x, y: b.y - q2.y });
  return [[...pts.slice(0, k), novoA, meioDaCurva], [meioDaCurva, novoB, ...pts.slice(k + 2)]].map((l) => structuredClone(l));
}
