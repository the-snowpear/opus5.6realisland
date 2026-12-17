/**
 * 平面轮廓与配色。
 * 轮廓由若干边组成：origin 边中点 [x, z]，along 沿边方向，outward 外法线，half 半长，
 * cut 为轮廓每向外扩 1 米时半长的增量（直角为 1，n 边形为 tan(π/n)）。
 */
export const TINT = {
  white: [1, 1, 1],
  vermilion: [0.52, 0.062, 0.03],
  oxblood: [0.2, 0.032, 0.022],
  ink: [0.06, 0.055, 0.05],
  jade: [0.1, 0.36, 0.3],
  marble: [0.8, 0.8, 0.78],
  bluestone: [0.4, 0.42, 0.42],
  darkstone: [0.24, 0.25, 0.25],
  ivory: [0.92, 0.88, 0.78],
  timber: [0.34, 0.24, 0.17],
  driftwood: [0.5, 0.44, 0.37],
  azure: [0.06, 0.2, 0.42],
  crimson: [0.5, 0.04, 0.04],
  lantern: [0.72, 0.075, 0.03],
  pale: [0.75, 0.78, 0.74],
};

/** 屋面配色：glaze 瓦面，ridge 脊，trim 瓦当与檐口。 */
export const ROOFS = {
  celestial: { glaze: [0.032, 0.118, 0.132], ridge: [0.045, 0.145, 0.13], trim: [0.56, 0.37, 0.1], pitch: 0.4 },
  azure: { glaze: [0.03, 0.082, 0.175], ridge: [0.035, 0.11, 0.16], trim: [0.54, 0.36, 0.1], pitch: 0.36 },
  malachite: { glaze: [0.038, 0.125, 0.085], ridge: [0.05, 0.15, 0.11], trim: [0.48, 0.34, 0.11], pitch: 0.34 },
  clay: { glaze: [0.12, 0.13, 0.14], ridge: [0.1, 0.11, 0.12], trim: [0.16, 0.17, 0.17], pitch: 0.3 },
};

const edgeFrom = (angle, distance, half, cut) => {
  const outward = [Math.sin(angle), Math.cos(angle)];
  return { origin: [outward[0] * distance, outward[1] * distance], along: [outward[1], -outward[0]], outward, half, cut };
};

/** 矩形平面：依次为南、东、北、西四边。 */
export const rectPlan = (width, depth) => [
  edgeFrom(0, depth / 2, width / 2, 1),
  edgeFrom(Math.PI / 2, width / 2, depth / 2, 1),
  edgeFrom(Math.PI, depth / 2, width / 2, 1),
  edgeFrom(-Math.PI / 2, width / 2, depth / 2, 1),
];

/** 正 n 边形平面，apothem 为中心到边的距离；首边朝南。 */
export function polygonPlan(sides, apothem) {
  const cut = Math.tan(Math.PI / sides);
  return Array.from({ length: sides }, (_, k) => edgeFrom((k / sides) * Math.PI * 2, apothem, apothem * cut, cut));
}

/** 轮廓整体外扩（负值为内收）。 */
export const expand = (plan, e) =>
  plan.map((edge) => ({
    ...edge,
    origin: [edge.origin[0] + edge.outward[0] * e, edge.origin[1] + edge.outward[1] * e],
    half: edge.half + edge.cut * e,
  }));

export const cornerOf = ({ origin, along, half }, side) => [origin[0] + along[0] * half * side, origin[1] + along[1] * half * side];

/** 中心到各边的最短距离。 */
export const inradius = (plan) => Math.min(...plan.map(({ origin, outward }) => origin[0] * outward[0] + origin[1] * outward[1]));

/** 开间划分：明间略宽，其余均分。返回柱位（沿边坐标）。 */
export function bayLines(half, bays, emphasis = 1.18) {
  const side = (half * 2) / (bays - 1 + emphasis);
  const lines = [-half];
  const middle = (bays - 1) / 2;
  for (let i = 0; i < bays; i++) lines.push(lines[i] + side * (i === middle ? emphasis : 1));
  return lines;
}
