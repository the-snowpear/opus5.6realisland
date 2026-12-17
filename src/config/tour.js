/**
 * 画境巡游的分镜。place 对应观景点，或以 ride 指定随行者（见 rides.js，弟子加序号）；
 * time 为切换到的时辰；sweep 为镜头绕行的角度（度），dolly 为起止的远近比例。
 */
export const TOUR = [
  { place: 'hero', time: 'dawn', sweep: 14, dolly: [1.12, 0.9] },
  { ride: 'kun' },
  { place: 'gap', sweep: -10, dolly: [1.1, 0.9] },
  { place: 'gate', sweep: 5, dolly: [1.05, 0.8] },
  { place: 'harbor', sweep: -22, dolly: [1.05, 0.85] },
  { place: 'gatehouse', sweep: 16, dolly: [1, 0.8] },
  { place: 'stairs', sweep: -16, dolly: [1.1, 0.85] },
  { place: 'bridge', time: 'noon', sweep: 18, dolly: [1.05, 0.85] },
  { place: 'gap', sweep: 12, dolly: [1.05, 0.9] },
  { place: 'palace', sweep: -20, dolly: [1.1, 0.8] },
  { ride: 'sword-1' },
  { place: 'cliffs', sweep: 18, dolly: [1.05, 0.85] },
  { place: 'library', sweep: -24, dolly: [1.05, 0.85] },
  { place: 'sword', time: 'dusk', sweep: 22, dolly: [1.1, 0.85] },
  { place: 'ringtip', sweep: -14, dolly: [1.1, 0.9] },
  { place: 'bell', sweep: 18, dolly: [1.05, 0.85] },
  { place: 'canyon', sweep: -12, dolly: [1.05, 0.85] },
  { ride: 'kun-back', time: 'night' },
  { place: 'galaxy', sweep: 8, dolly: [1.05, 0.95] },
  { place: 'garland', sweep: -6, dolly: [1.08, 0.95] },
  { place: 'bay', sweep: -12, dolly: [1.1, 0.9] },
  { place: 'alchemy', sweep: 20, dolly: [1.1, 0.85] },
  { place: 'observatory', sweep: -22, dolly: [1.1, 0.85] },
  { place: 'court', sweep: 16, dolly: [1, 0.85] },
  { place: 'crane', sweep: 20, dolly: [1.15, 0.9] },
];
export const SHOT_SECONDS = 9;
