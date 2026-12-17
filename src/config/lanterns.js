/**
 * 天灯：入夜后自港湾、广场与各处台地放起，随风汇向天玦，穿过环心，飘向月亮。
 * sites 为放灯处 { at, spread: [东西, 南北] 半宽, share 占比 }；gateRadius 为穿环时偏离环心的最大距离（米）。
 * garland 为补玦的灯链：在缺口的断面上点亮，沿缺口飘过后飞向月亮。band 为灯链偏离缺口中线的
 * [环面内, 法向] 半宽（米），drift 为沿缺口的速度，depart 为远去两段的速度（米每秒）。
 */
export const LANTERNS = {
  count: 900,
  size: 2.1,                    // 灯高（米）
  speed: [1.3, 4.6],            // 起飞时与远去时的速度（米每秒）
  sites: [
    { at: [0, 6.4, 414], spread: [26, 16], share: 0.18 },
    { at: [0, 0.6, 520], spread: [120, 70], share: 0.14 },       // 湾中舟船
    { at: [2, 37.5, 330], spread: [18, 12], share: 0.08 },
    { at: [0, 93.5, 190], spread: [20, 14], share: 0.08 },
    { at: [0, 127.5, 24], spread: [34, 14], share: 0.2 },        // 归真殿前广场
    { at: [-86, 131.5, 22], spread: [14, 12], share: 0.06 },
    { at: [86, 129.5, 20], spread: [14, 12], share: 0.06 },
    { at: [-226, 237.5, 170], spread: [12, 10], share: 0.05 },
    { at: [214, 204.5, 152], spread: [9, 8], share: 0.05 },
    { at: [-352, 367.5, 196], spread: [16, 14], share: 0.05 },
    { at: [358, 313.5, 172], spread: [16, 12], share: 0.05 },
  ],
  gateRadius: 96,
  garland: { count: 700, band: [4, 3], drift: 0.5, depart: [2.6, 5] },
};

/** 河灯：漂在海湾里，随潮水缓缓出海。bay 为椭圆水域的中心与半径（x、z），drift 为漂流速度（米每秒），loop 为一盏灯漂流的秒数。 */
export const RIVER_LANTERNS = {
  count: 700,
  size: 0.8,
  bay: { center: [0, 540], radius: [160, 110] },
  drift: [0.02, 0.16],
  loop: 260,
};
