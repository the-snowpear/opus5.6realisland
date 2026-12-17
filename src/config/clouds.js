import { FLOATERS } from '../../tools/world/layout.mjs';

const RAD = Math.PI / 180;

/**
 * 云瀑：晨间云气漫过悬岛边缘，贴着岩壁垂落。bearing 为崖口所在方位（度，自正南向东），
 * width 为崖口宽，drop 为云瀑消散前的落差，lean 为抛出弧线的系数（米的平方根）。
 */
const FALLS = [
  { isle: 'observatory', bearing: -48, width: 50, drop: 250, lean: 1.3 },
  { isle: 'observatory', bearing: 118, width: 36, drop: 220, lean: 1.1 },
  { isle: 'alchemy', bearing: 44, width: 48, drop: 230, lean: 1.2 },
  { isle: 'alchemy', bearing: -118, width: 32, drop: 200, lean: 1 },
  { isle: 'sword', bearing: 16, width: 40, drop: 300, lean: 1.1 },
  { isle: 'crane', bearing: -8, width: 34, drop: 330, lean: 1 },
];

export const CLOUD_FALLS = FALLS.map(({ isle, bearing, width, drop, lean }) => {
  const { x, y, z, r } = FLOATERS.find((floater) => floater.id === isle);
  const [dx, dz] = [Math.sin(bearing * RAD), Math.cos(bearing * RAD)];
  return { lip: [x + dx * r * 0.9, y - 4, z + dz * r * 0.9, width], flow: [dx, dz, drop, lean] };
});
