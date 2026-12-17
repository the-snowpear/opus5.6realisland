import { Matrix4, Vector2, Vector3, Vector4 } from 'three';
import { SPINE } from '../config/kun.js';

const uniform = (value) => ({ value });

/** 全场景材质按引用共享的 uniform；各系统更新 value 即对所有着色器生效。 */
export const globals = {
  uTime: uniform(0),
  uFrame: uniform(0),
  uLodBias: uniform(0),  // 内部分辨率低于输出时，纹理改取更锐的一级，供时域超采样还原细节
  uSunDir: uniform(new Vector3(0, 1, 0)),
  uSunColor: uniform(new Vector3(1, 1, 1)),
  uCloudShade: uniform(0.5),

  uWorldVolume: uniform(null),
  uVolumeMin: uniform(new Vector3()),
  uVolumeSize: uniform(new Vector3(1, 1, 1)),
  uDistanceRange: uniform(new Vector2(-32, 96)),

  /** 三张太阳阴影：0 覆盖全岛，1 为近景，2 随鲲而行。 */
  ...Object.fromEntries([0, 1, 2].flatMap((i) => [
    [`uShadowMap${i}`, uniform(null)],
    [`uShadowMatrix${i}`, uniform(new Matrix4())],
    [`uShadowScale${i}`, uniform(new Vector4())],
  ])),

  uSH: uniform(Array.from({ length: 9 }, () => new Vector3())),
  uEnvPano: uniform(null),
  uBounceColor: uniform(new Vector3()),
  uLanternColor: uniform(new Vector3()),
  uJadeColor: uniform(new Vector3()),
  /** 灵光特效的亮度，随曝光换算，使各时辰观感一致。 */
  uGlow: uniform(1),
  uNight: uniform(0),  // 夜色深浅，萤火据此出没

  /** 瀑布落点水雾：xyz 位置，w 半径。 */
  uSprays: uniform(Array.from({ length: 8 }, () => new Vector4(0, -1e4, 0, 1))),
  /** 鲲的脊柱：自首至尾的控制点，xyz 位置，w 侧倾。 */
  uSpine: uniform(Array.from({ length: SPINE.nodes }, () => new Vector4(0, -1e4, 0, 0))),
  uCarrier: uniform(new Matrix4()),       // 世界 → 鲲身包围椭球的单位球坐标
  uCarrierDrift: uniform(new Matrix4()),  // 鲲身上的点：本帧位置 → 上一帧位置
};
