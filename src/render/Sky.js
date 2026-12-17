import { MathUtils, Vector3 } from 'three';
import envShader from '../shaders/env-compose.frag.glsl?raw';
import { Atmosphere, skyDirection } from './Atmosphere.js';
import { Clouds, createSkyUniforms } from './Clouds.js';
import { FullscreenPass } from './Fullscreen.js';
import { globals } from './globals.js';

const LANTERN = new Vector3(1.0, 0.5, 0.17);
const UP = new Vector3(0, 1, 0);
const JADE = new Vector3(0.12, 1.0, 0.72);

/** 天空系统：把时辰预设落实为大气、云、环境光与灯火强度。 */
export class Sky {
  constructor(renderer, options) {
    this.renderer = renderer;
    this.atmosphere = new Atmosphere(renderer);
    this.uniforms = createSkyUniforms(this.atmosphere.sky.texture);
    this.clouds = new Clouds(renderer, this.uniforms, options);
    const uniforms = { ...globals, ...this.uniforms };
    this.envPass = new FullscreenPass(envShader, uniforms);
    this.probePass = new FullscreenPass(envShader, uniforms, { defines: { PROBE: 1 } });
  }

  composeEnv = () => {
    this.envPass.render(this.renderer, this.atmosphere.env);
    this.probePass.render(this.renderer, this.atmosphere.probe);
  };

  /** 银河的大圆：经过垂落处 foot，向上偏斜 lean 度；银心在 foot 之上 core 度。 */
  placeGalaxy({ azimuth = 0, elevation = 0, lean = 0, core = 0, brightness = 0 } = {}) {
    const { uGalaxyPole, uGalaxyCore, uGalaxyLight } = this.uniforms;
    uGalaxyLight.value = brightness;
    const foot = skyDirection({ azimuth, elevation }, new Vector3());
    const rise = UP.clone().addScaledVector(foot, -foot.y).normalize().applyAxisAngle(foot, MathUtils.degToRad(lean));
    uGalaxyPole.value.crossVectors(foot, rise).normalize();
    uGalaxyCore.value.copy(foot).applyAxisAngle(uGalaxyPole.value, MathUtils.degToRad(core));
  }

  /** 云的受光依赖天光，天光又含云的反照，因此先算天空再补云，最后重新投影一次。 */
  async apply(preset, onProgress) {
    const { fog, disk } = preset;
    this.uniforms.uFogExtinction.value.fromArray(fog.extinction);
    this.uniforms.uFogHeight.value = fog.height;
    this.uniforms.uFogGlow.value = fog.glow;
    this.uniforms.uStarlight.value = preset.stars;
    this.placeGalaxy(preset.galaxy);
    globals.uCloudShade.value = preset.cloudShade;
    globals.uLanternColor.value.copy(LANTERN).multiplyScalar(preset.lanterns);
    globals.uJadeColor.value.copy(JADE).multiplyScalar(preset.jade);

    skyDirection({ ...preset.sun, ...disk }, this.uniforms.uDiskDir.value);
    this.uniforms.uDisk.value.set(MathUtils.degToRad(disk.radius), disk.moon ? 1 : 0);
    this.atmosphere.update(preset, this.composeEnv);
    this.uniforms.uDiskColor.value.copy(globals.uSunColor.value).multiplyScalar(disk.brightness);
    await this.clouds.bakePano(preset, onProgress);
    this.composeEnv();
    this.atmosphere.projectSH();
    this.clouds.applyPreset(preset);
  }
}
