/**
 * 摩崖石刻。竖排，center 为题字中心，yaw 为字面朝向（0 朝南，向东为正，弧度），
 * size 为单字边长，depth 为字面前后可附着岩壁的进深（米）。
 */
export const INSCRIPTIONS = [
  { text: '沧溟天玦', center: [-76, 41, 519], yaw: 0.1, size: 13.5, depth: 10 },
  { text: '一玦断尘', center: [-29, 66, 76], yaw: -0.3, size: 14, depth: 10 },
  { text: '问道', center: [-225, 122, 175], yaw: 0.35, size: 22, depth: 11 },
  { text: '听松', center: [206, 96, 146], yaw: -0.6, size: 18, depth: 10 },
];

/** 字形图集的行列数，烘焙工具与着色器共用。 */
export const INSCRIPTION_GRID = [4, 3];