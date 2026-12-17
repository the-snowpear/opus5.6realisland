import { ClampToEdgeWrapping, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, MathUtils, NearestFilter, RGBAFormat, RepeatWrapping, Vector3, WebGLRenderTarget } from 'three';
import lutShader from '../shaders/atmosphere-lut.frag.glsl?raw';
import { FullscreenPass } from './Fullscreen.js';
import { globals } from './globals.js';

const GROUND_R = 6360;
const TOP_R = 6460;
const SH_SIZE = [64, 32];

function lutTarget(width, height, options = {}) {
  return new WebGLRenderTarget(width, height, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    ...options,
  });
}

/** 方位角自正南（+z）起、向东（+x）为正，单位为度。 */
export const skyDirection = ({ azimuth, elevation }, out) =>
  out.setFromSphericalCoords(1, MathUtils.degToRad(90 - elevation), MathUtils.degToRad(azimuth));

/** CPU 侧的太阳透射率积分，得到地表处的直射光颜色。 */
function sunTransmittance(mu, haze) {
  const r = GROUND_R + 0.2;
  const path = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + TOP_R * TOP_R);
  const steps = 64;
  const depth = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = ((i + 0.5) / steps) * path;
    const h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - GROUND_R;
    const rayleigh = Math.exp(-h / 8);
    const mie = Math.exp(-h / 1.2) * haze * 8.396e-3;
    const ozone = Math.max(0, 1 - Math.abs(h - 25) / 15);
    depth[0] += 5.802e-3 * rayleigh + mie + 0.65e-3 * ozone;
    depth[1] += 13.558e-3 * rayleigh + mie + 1.881e-3 * ozone;
    depth[2] += 33.1e-3 * rayleigh + mie + 0.085e-3 * ozone;
  }
  return depth.map((d) => Math.exp((-d * path) / steps));
}

/** 天空与环境光：由太阳方位重新计算 LUT、全景图与球谐系数。 */
export class Atmosphere {
  constructor(renderer) {
    this.renderer = renderer;
    this.transmittance = lutTarget(256, 64);
    this.multiscatter = lutTarget(32, 32);
    this.sky = lutTarget(512, 256, { wrapS: RepeatWrapping });
    this.env = lutTarget(1024, 512, { wrapS: RepeatWrapping, minFilter: LinearMipmapLinearFilter, generateMipmaps: true });
    this.probe = lutTarget(...SH_SIZE, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter });

    const shared = { uHaze: { value: 1 } };
    this.haze = shared.uHaze;
    this.illuminance = { value: new Vector3() };
    this.passes = {
      transmittance: new FullscreenPass(lutShader, { ...shared }, { defines: { TRANSMITTANCE: 1 } }),
      multiscatter: new FullscreenPass(
        lutShader,
        { ...shared, uTransmittance: { value: this.transmittance.texture } },
        { defines: { MULTISCATTER: 1 } },
      ),
      sky: new FullscreenPass(
        lutShader,
        {
          ...shared,
          uTransmittance: { value: this.transmittance.texture },
          uMultiscatter: { value: this.multiscatter.texture },
          uSunDir: globals.uSunDir,
          uSunIlluminance: this.illuminance,
        },
        { defines: { SKY: 1 } },
      ),
    };
    globals.uEnvPano.value = this.env.texture;
  }

  /** 依据时辰预设更新太阳与天空。composeEnv 负责把云画进环境全景。 */
  update(preset, composeEnv) {
    const { illuminance, scatter = illuminance, haze } = preset.sun;
    const { y: height } = skyDirection(preset.sun, globals.uSunDir.value);
    this.haze.value = haze;
    this.illuminance.value.fromArray(scatter);
    const through = sunTransmittance(height, haze);
    globals.uSunColor.value.set(...illuminance.map((e, i) => e * through[i]));

    const { renderer } = this;
    this.passes.transmittance.render(renderer, this.transmittance);
    this.passes.multiscatter.render(renderer, this.multiscatter);
    this.passes.sky.render(renderer, this.sky);
    composeEnv(this);
    this.projectSH();
  }

  /** 读回低分辨率全景，投影到二阶球谐并推导反弹光。 */
  projectSH() {
    const [w, h] = SH_SIZE;
    const pixels = new Float32Array(w * h * 4);
    this.renderer.readRenderTargetPixels(this.probe, 0, 0, w, h, pixels);
    const sh = globals.uSH.value;
    sh.forEach((c) => c.set(0, 0, 0));
    const average = new Vector3();
    const radiance = new Vector3();
    for (let j = 0; j < h; j++) {
      const el = (((j + 0.5) / h) * 2 - 1) * Math.PI * 0.5;
      const solid = Math.cos(el) * (Math.PI / h) * ((2 * Math.PI) / w);
      for (let i = 0; i < w; i++) {
        const az = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
        const x = Math.sin(az) * Math.cos(el);
        const y = Math.sin(el);
        const z = Math.cos(az) * Math.cos(el);
        radiance.fromArray(pixels, (j * w + i) * 4).multiplyScalar(solid);
        const basis = [
          0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x,
          1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y),
        ];
        basis.forEach((b, k) => sh[k].addScaledVector(radiance, b));
        if (y > 0) average.addScaledVector(radiance, y);
      }
    }
    // 岩壁间的一次反弹：被太阳与天空照亮的赭色岩面
    const sunFacing = 0.22 + 0.25 * globals.uSunDir.value.y;
    globals.uBounceColor.value
      .copy(globals.uSunColor.value).multiplyScalar(sunFacing)
      .addScaledVector(average, 0.5)
      .multiply(new Vector3(0.34, 0.29, 0.225));
  }
}
