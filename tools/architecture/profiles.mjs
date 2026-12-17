/** 放样截面与环形路径。 */

/** 各级细节的分段数，fine 为最精细一级。 */
export const sides = (detail, fine) => [fine, Math.ceil(fine / 2), Math.max(5, Math.ceil(fine / 4))][detail];

/** 首尾重合的一圈路径点，fn 以弧度取点。 */
export const ringPoints = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn((i / n) * Math.PI * 2));

export const circleProfile = (r, n) =>
  Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);

export const boxProfile = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
