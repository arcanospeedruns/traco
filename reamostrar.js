// Prepara duas formas para a interpolação de forma quando os números de
// pontos são diferentes. A forma com menos pontos ganha pontos novos no meio
// dos segmentos mais longos (divisão de de Casteljau: o desenho não muda) e
// depois a ordem dos pontos da segunda forma é girada/invertida para ficar o
// mais perto possível da primeira, assim a curva do meio não se torce.
// Se os números de pontos já batem, nada muda: o ponto i vira o ponto i.

// Alça de entrada do ponto: a curva chega nele vindo de (x − ex, y − ey).
// Sem ex/ey, a entrada é igual à saída (hx, hy), como em todo o Traço.
const entradaDe = (p) => ({ x: p.ex ?? p.hx, y: p.ey ?? p.hy });

// Ponto com alça de entrada própria; só guarda ex/ey se forem diferentes da saída.
function comEntrada(p, ex, ey) {
  const { ex: _x, ey: _y, ...resto } = p;
  return Math.abs(ex - p.hx) < 1e-9 && Math.abs(ey - p.hy) < 1e-9 ? resto : { ...resto, ex, ey };
}

const meio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// Divide ao meio o segmento que sai do ponto i. Devolve a nova lista de pontos.
export function dividirSegmento(pts, i) {
  const n = pts.length, j = (i + 1) % n, a = pts[i], b = pts[j];
  const ea = entradaDe(a), eb = entradaDe(b);
  const p1 = { x: a.x + a.hx, y: a.y + a.hy }, p2 = { x: b.x - eb.x, y: b.y - eb.y };
  const q0 = meio(a, p1), q1 = meio(p1, p2), q2 = meio(p2, b);
  const r0 = meio(q0, q1), r1 = meio(q1, q2), m = meio(r0, r1);
  const novos = [...pts];
  novos[i] = comEntrada({ ...a, hx: a.hx / 2, hy: a.hy / 2 }, ea.x, ea.y);
  novos[j] = comEntrada(b, eb.x / 2, eb.y / 2);
  novos.splice(i + 1, 0, { x: m.x, y: m.y, hx: r1.x - m.x, hy: r1.y - m.y });
  return novos;
}

// Tamanho aproximado do segmento: média entre a corda e o polígono de controle.
function tamanho(a, b) {
  const eb = entradaDe(b), d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const p1 = { x: a.x + a.hx, y: a.y + a.hy }, p2 = { x: b.x - eb.x, y: b.y - eb.y };
  return (d(a, b) + d(a, p1) + d(p1, p2) + d(p2, b)) / 2;
}

// Divide sempre o segmento mais longo até a forma ter "alvo" pontos. Os
// tamanhos ficam numa lista: a cada divisão só os dois pedaços novos são medidos.
export function reamostrar(pts, fechado, alvo) {
  const proximo = (i) => pts[i + 1] ?? pts[0];
  const tam = pts.slice(0, fechado ? pts.length : pts.length - 1).map((p, i) => tamanho(p, proximo(i)));
  if (!tam.length) tam.push(0); // forma aberta de um ponto só
  while (pts.length < alvo) {
    let maior = 0;
    for (let i = 1; i < tam.length; i++) if (tam[i] > tam[maior] + 1e-9) maior = i;
    pts = dividirSegmento(pts, maior);
    tam.splice(maior, 1, tamanho(pts[maior], pts[maior + 1]), tamanho(pts[maior + 1], proximo(maior + 1)));
  }
  return pts;
}

// Mesmo desenho percorrido ao contrário: saída e entrada trocam de papel.
export function inverterSentido(pts) {
  return [...pts].reverse().map((p) => {
    const e = entradaDe(p);
    return comEntrada({ ...p, hx: -e.x, hy: -e.y }, -p.hx, -p.hy);
  });
}

// Reordena os pontos de b (mesmo número que a) para ficarem perto dos de a,
// descontando o centro de cada uma. Nos dois sentidos, o ponto inicial é o de
// b mais perto do primeiro de a (forma aberta: sempre a ponta). Fica o sentido
// de menor distância total.
export function alinhar(a, b, fechado) {
  const centroDe = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
  const ca = centroDe(a), cb = centroDe(b), n = a.length;
  const d2 = (p, q) => (p.x - ca.x - q.x + cb.x) ** 2 + (p.y - ca.y - q.y + cb.y) ** 2;
  let melhor = b, menor = Infinity;
  for (const lista of [b, inverterSentido(b)]) {
    let k = 0;
    if (fechado) for (let i = 1; i < n; i++) if (d2(a[0], lista[i]) < d2(a[0], lista[k])) k = i;
    const girada = [...lista.slice(k), ...lista.slice(0, k)];
    const custo = girada.reduce((s, p, i) => s + d2(a[i], p), 0);
    if (custo < menor - 1e-9) { menor = custo; melhor = girada; }
  }
  return melhor;
}

// Devolve [a, b] com o mesmo número de pontos, prontas para misturar ponto a ponto.
export function igualarFormas(a, b) {
  if (a.pts.length === b.pts.length) return [a, b];
  const n = Math.max(a.pts.length, b.pts.length);
  const pa = reamostrar(a.pts, a.fechado, n), pb = reamostrar(b.pts, b.fechado, n);
  return [{ ...a, pts: pa }, { ...b, pts: alinhar(pa, pb, a.fechado && b.fechado) }];
}

// igualarFormas com cache: o resultado fica guardado pelo par de formas. O
// editor muda pontos no lugar (arrastar), então cada resultado guarda uma
// assinatura dos números das duas formas e é refeito quando ela muda.
const cacheIguais = new WeakMap();
function assinatura(f) {
  let s = f.pts.length + (f.fechado ? 0.5 : 0);
  f.pts.forEach((p, i) => { s += (i + 1) * (p.x + 3 * p.y + 5 * p.hx + 7 * p.hy + 11 * (p.ex ?? 0) + 13 * (p.ey ?? 0)); });
  return s;
}
export function formasIguais(a, b) {
  if (a.pts.length === b.pts.length) return [a, b];
  if (!cacheIguais.has(a)) cacheIguais.set(a, new WeakMap());
  const porB = cacheIguais.get(a), sa = assinatura(a), sb = assinatura(b), guardado = porB.get(b);
  if (guardado && guardado.sa === sa && guardado.sb === sb) return guardado.par;
  const par = igualarFormas(a, b);
  porB.set(b, { sa, sb, par });
  return par;
}
