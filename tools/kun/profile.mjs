import { clamp, lerp } from '../lib/math.mjs';

const STEP = 0.25;

/**
 * 过各控制点的保形三次曲线（Fritsch–Carlson），单调处不起伏。
 * knots: [[t, ...values]]，按 t 升序；返回 t => [...values]，越界取端点值。
 */
export function createCurve(knots) {
  const width = knots[0].length - 1;
  const spans = knots.slice(1).map(([t], i) => t - knots[i][0]);
  const slopes = Array.from({ length: width }, (_, k) => {
    const rise = spans.map((h, i) => (knots[i + 1][k + 1] - knots[i][k + 1]) / h);
    return knots.map((_, i) => {
      if (i === 0) return rise[0];
      if (i === spans.length) return rise.at(-1);
      return rise[i - 1] * rise[i] <= 0 ? 0 : (2 * rise[i - 1] * rise[i]) / (rise[i - 1] + rise[i]);
    });
  });
  const evaluate = (t) => {
    const i = Math.max(0, knots.findLastIndex(([knot], k) => knot <= t && k < spans.length));
    const h = spans[i];
    const s = clamp((t - knots[i][0]) / h, 0, 1);
    return slopes.map((slope, k) => {
      const [a, b] = [knots[i][k + 1], knots[i + 1][k + 1]];
      return (1 + 2 * s) * (1 - s) ** 2 * a + s * (1 - s) ** 2 * h * slope[i] + s * s * (3 - 2 * s) * b + s * s * (s - 1) * h * slope[i + 1];
    });
  };
  const [start, end] = [knots[0][0], knots.at(-1)[0]];
  const count = Math.ceil((end - start) / STEP) + 1;
  const table = Array.from({ length: count }, (_, i) => evaluate(i === count - 1 ? end : start + i * STEP));
  return (t) => {
    const f = clamp((t - start) / STEP, 0, count - 1.001);
    const i = Math.floor(f);
    return table[i].map((a, k) => lerp(a, table[i + 1][k], f - i));
  };
}
