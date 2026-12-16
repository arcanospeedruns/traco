// Formas prontas: funções puras que devolvem uma forma no formato do projeto
// ({ pts, fechado, traco, esp, preench }). Usadas pelas ferramentas do editor
// e por quem escreve o projeto à mão ou por script.

// Alça que faz um quarto de círculo com Bézier cúbica: 4/3·(√2 − 1) ≈ 0,5523.
export const K_CIRCULO = 0.5523;

export const ponto = (x, y, hx = 0, hy = 0) => ({ x, y, hx, hy });

// estilo: { traco, esp, preench }. Sem estilo: traço preto de 2 e sem preenchimento.
const montar = (pts, fechado, estilo = {}) => ({
  pts, fechado,
  traco: estilo.traco ?? '#000000', esp: estilo.esp ?? 2, preench: fechado ? estilo.preench ?? null : null,
});

// Retângulo com canto em (x, y). Pontos em sentido horário a partir do canto.
export const retangulo = (x, y, larg, alt, estilo) =>
  montar([ponto(x, y), ponto(x + larg, y), ponto(x + larg, y + alt), ponto(x, y + alt)], true, estilo);

// Elipse de centro (cx, cy): 4 pontos (direita, baixo, esquerda, cima).
export const elipse = (cx, cy, rx, ry = rx, estilo) => montar([
  ponto(cx + rx, cy, 0, K_CIRCULO * ry), ponto(cx, cy + ry, -K_CIRCULO * rx, 0),
  ponto(cx - rx, cy, 0, -K_CIRCULO * ry), ponto(cx, cy - ry, K_CIRCULO * rx, 0),
], true, estilo);

// Polígono regular de raio r, com o primeiro vértice para cima.
export function poligono(cx, cy, r, lados, estilo) {
  const pts = [];
  for (let i = 0; i < lados; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / lados;
    pts.push(ponto(cx + r * Math.cos(a), cy + r * Math.sin(a)));
  }
  return montar(pts, true, estilo);
}

// Estrela: alterna raio externo e interno; 5 pontas dão 10 pontos.
export function estrela(cx, cy, rExt, rInt, pontas = 5, estilo) {
  const pts = [];
  for (let i = 0; i < pontas * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / pontas, r = i % 2 ? rInt : rExt;
    pts.push(ponto(cx + r * Math.cos(a), cy + r * Math.sin(a)));
  }
  return montar(pts, true, estilo);
}

// Linha reta aberta passando pelos pontos [[x, y], ...] (dois ou mais).
export const linha = (pontos, estilo) => montar(pontos.map(([x, y]) => ponto(x, y)), false, estilo);
