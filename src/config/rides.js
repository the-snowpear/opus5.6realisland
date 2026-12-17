/** 随行的题记与机位，字段见 world/Rider.js。 */
export const KUN_RIDE = {
  id: 'kun', name: '北溟之鲲', note: '北溟有鱼，其名为鲲。负山而游，绕岛一匝，人间已换一季。',
  back: -270, above: 28, ahead: 60, yaw: 0.28, pitch: 0,
};

/** 鲲首的座席，回望背上峰林：seat 为鲲身局部坐标。 */
export const KUN_SEAT = {
  id: 'kun-back', name: '鲲背', note: '背负青天，峰林亭台随之远游。水击三千里，不过一盏茶。',
  seat: [-3, 27, 70], back: 0.01, above: 0, ahead: 60, yaw: Math.PI, pitch: 0.14,
};

export const SWORD_RIDE = { id: 'sword', name: '御剑', note: '剑光过处，千峰俱退。' };