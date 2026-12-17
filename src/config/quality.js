/**
 * 画质档位。renderScale 为内部渲染分辨率相对显示分辨率的比例上限；
 * sea 为海浪频谱边长与海面网格的环数、扇数，flora 为草木的栽种比例；
 * fps 为可接受的最低帧率，持续不足时自动降低分辨率。
 */
export const QUALITY = {
  ultra: {
    label: '极致', note: '旗舰独显', renderScale: 1, maxPixelRatio: 2, fps: 30,
    shadow: { islandSize: 8192, focusSize: 4096 },
    clouds: { panoWidth: 4096, volumeScale: 0.5, steps: 112, lightSteps: 5 },
    sea: { waves: 256, rings: 360, sectors: 420 }, mirror: 0.6,
    terrainLod: [240, 620], parallax: 18, detail: 1.25, textureSize: 2048, anisotropy: 12,
    flora: 1, defines: {},
  },
  high: {
    label: '高', note: '主流独显', renderScale: 1, maxPixelRatio: 1.5, fps: 30,
    shadow: { islandSize: 8192, focusSize: 4096 },
    clouds: { panoWidth: 4096, volumeScale: 0.5, steps: 80, lightSteps: 4 },
    sea: { waves: 256, rings: 360, sectors: 420 }, mirror: 0.5,
    terrainLod: [180, 520], parallax: 12, detail: 1, textureSize: 2048, anisotropy: 8,
    flora: 0.85, defines: {},
  },
  medium: {
    label: '中', note: '入门独显', renderScale: 0.8, maxPixelRatio: 1, fps: 30,
    shadow: { islandSize: 4096, focusSize: 2048 },
    clouds: { panoWidth: 2048, volumeScale: 0.4, steps: 56, lightSteps: 3 },
    sea: { waves: 256, rings: 280, sectors: 320 }, mirror: 0.35,
    terrainLod: [110, 360], parallax: 8, detail: 0.75, textureSize: 1024, anisotropy: 4,
    flora: 0.6, defines: { BLOCKER_TAPS: 5, SHADOW_TAPS: 8 },
  },
  low: {
    label: '低', note: '核显与手机', renderScale: 0.6, maxPixelRatio: 1, fps: 26,
    shadow: { islandSize: 4096, focusSize: 1024 },
    clouds: { panoWidth: 2048, volumeScale: 0.34, steps: 36, lightSteps: 2 },
    sea: { waves: 128, rings: 200, sectors: 240 }, mirror: 0,
    terrainLod: [0, 240], parallax: 0, detail: 0.5, textureSize: 1024, anisotropy: 2,
    flora: 0.5, defines: { BLOCKER_TAPS: 3, SHADOW_TAPS: 5 },
  },
};

/** 依据设备给出初始档位。integrated 表示电脑的浏览器落在核显上，宜提示访客改用独显。 */
export function suggestQuality(renderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  const handheld = /Mobi|Android/i.test(navigator.userAgent);
  const flagship = /RTX [3-9]0[7-9]0|RX (69|79|90)\d{2}|Apple M\d (Max|Ultra)/i.test(gpu);
  const powerful = flagship || /RTX|RX (6[7-9]|7|9)\d{2,3}|Apple M\d Pro|Arc\S* [AB]\d/i.test(gpu);
  const integrated = !handheld && !powerful && /Intel|Mali|Adreno|SwiftShader|Radeon\(TM\) Graphics|Vega \d/i.test(gpu);
  return { gpu, integrated, level: handheld || integrated ? 'low' : flagship ? 'ultra' : powerful ? 'high' : 'medium' };
}

export const INTEGRATED_NOTICE = '当前由核显渲染，已自动选用低画质。若电脑另有独立显卡，可用 npm run play 启动，或在系统「显示卡」设置中把浏览器设为「高性能」。';