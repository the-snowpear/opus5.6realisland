/**
 * 瀑布泉眼。from 为岩体外的一点，沿 toward 方向行进触到岩面处即泉眼；
 * width 为出水宽度，speed 为出涌速度，volume 为水量（影响致密程度），
 * lifetime 为散作雾气前的下落时长（秒），缺省则落到地面或海面为止。
 */
export const WATERFALLS = [
  // 归真殿台地正面的双瀑，直落峡湾
  { id: 'twin-west', from: [-49, 119, 118], toward: [0, 0, -1], width: 25, speed: 3.6, volume: 1 },
  { id: 'twin-east', from: [47, 117, 118], toward: [0, 0, -1], width: 20, speed: 3.6, volume: 1 },
  // 天玦垂练：自石环内缘泻下
  { id: 'ring', from: [-84, 300, -62], toward: [0, 1, 0], width: 16, speed: 1.2, volume: 1 },
  // 悬山飞瀑：落入云中散作雨雾
  { id: 'observatory', from: [-392, 350, 290], toward: [0.3, 0, -0.95], width: 11, speed: 4.2, volume: 0.9, lifetime: 10 },
  { id: 'alchemy', from: [326, 301, 260], toward: [0.33, 0, -0.94], width: 8, speed: 3.6, volume: 0.8, lifetime: 9 },
  { id: 'sword', from: [228, 418, -190], toward: [0.5, 0, -0.87], width: 5, speed: 3, volume: 0.7, lifetime: 8 },
  { id: 'crane', from: [-206, 453, -190], toward: [-0.35, 0, -0.94], width: 5, speed: 3, volume: 0.7, lifetime: 8 },
  // 峰间细泉
  { id: 'west-tower', from: [-212, 238, 70], toward: [0, 0, -1], width: 5, speed: 2.4, volume: 0.7 },
  { id: 'west-massif', from: [-158, 188, 60], toward: [-0.15, 0, -1], width: 6, speed: 2.8, volume: 0.8 },
  { id: 'west-cliff', from: [-440, 276, -20], toward: [1, 0, 0], width: 4, speed: 2.4, volume: 0.6 },
  { id: 'east-tower', from: [196, 178, 10], toward: [0, 0, -1], width: 7, speed: 2.8, volume: 0.8 },
  { id: 'east-pine', from: [306, 214, 120], toward: [0, 0, -1], width: 4, speed: 2.2, volume: 0.6 },
  { id: 'east-cliff', from: [450, 192, -36], toward: [-1, 0, 0], width: 5, speed: 2.6, volume: 0.7 },
  { id: 'north-east', from: [170, 226, -310], toward: [0, 0, 1], width: 6, speed: 2.6, volume: 0.7 },
  { id: 'north-west', from: [-116, 220, -380], toward: [0, 0, 1], width: 6, speed: 2.8, volume: 0.8 },
];
