// Matriz 2D pequena, no mesmo formato do canvas: [a, b, c, d, e, f] quer
// dizer x' = a·x + c·y + e e y' = b·x + d·y + f. Existe para o desenho
// funcionar também fora do navegador (no Node não há DOMMatrix).
export const IDENTIDADE = [1, 0, 0, 1, 0, 0];

// m · n: aplica n primeiro e depois m (igual a DOMMatrix.multiply).
export function multiplicar(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export const transladar = (m, x, y) => multiplicar(m, [1, 0, 0, 1, x, y]);
export const escalar = (m, sx, sy = sx) => multiplicar(m, [sx, 0, 0, sy, 0, 0]);
export function girar(m, graus) {
  const r = (graus * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r);
  return multiplicar(m, [cs, sn, -sn, cs, 0, 0]);
}

export function inverter(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det) return [...IDENTIDADE];
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

export const aplicar = (m, p) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
