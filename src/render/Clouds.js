import { ClampToEdgeWrapping, HalfFloatType, LinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType, Vector2, Vector3, Vector4, WebGL3DRenderTarget, WebGLRenderTarget } from 'three';
import { CLOUD_FALLS } from '../config/clouds.js';
import { SPINE_DEFINES } from '../config/kun.js';
import { RING_GAP } from '../config/ring.js';
import noiseShader from '../shaders/cloud-noise.frag.glsl?raw';
import panoShader from '../shaders/cloud-pano.frag.glsl?raw';
import volumeShader from '../shaders/volume.frag.glsl?raw';
import { FullscreenPass } from './Fullscreen.js';
import { globals } from './globals.js';

const uniform = (value) => ({ value });
const NOISE_SIZE = 128;
const PANO_TILES = [8, 4];

/** 体积云：噪声体、天边积云全景（按需烘焙）与每帧步进的岛屿云海。 */
export class Clouds {
  constructor(renderer, skyUniforms, { panoWidth, volumeScale, steps, lightSteps }) {
    this.renderer = renderer;
    this.volumeScale = volumeScale;
    this.noise = new WebGL3DRenderTarget(NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, {
      type: UnsignedByteType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter,
      wrapS: RepeatWrapping, wrapT: RepeatWrapping, depthBuffer: false,
    });
    this.noise.texture.wrapR = RepeatWrapping;
    this.pano = new WebGLRenderTarget(panoWidth, panoWidth / 4, {
      type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter,
      wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, depthBuffer: false,
    });
    this.target = new WebGLRenderTarget(4, 4, {
      count: 2, type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false,
    });
    [this.light, this.depth] = this.target.textures;
    skyUniforms.uCloudPano.value = this.pano.texture;

    const noise = uniform(this.noise.texture);
    this.settings = {
      uAmbientHigh: uniform(new Vector3()), uAmbientLow: uniform(new Vector3()),
      uCoverage: uniform(0.7), uCloudBase: uniform(24), uCloudTop: uniform(88), uScarf: uniform(0.6),
      uCloudSigma: uniform(0.075), uMist: uniform(0.0004), uMistHeight: uniform(130),
      uFallLip: uniform(CLOUD_FALLS.map(({ lip }) => new Vector4(...lip))),
      uFallFlow: uniform(CLOUD_FALLS.map(({ flow }) => new Vector4(...flow))),
      uMendFrame: uniform(new Vector4(...RING_GAP.frame)), uMendArc: uniform(new Vector4(...RING_GAP.arc)), uMendSpan: uniform(new Vector2(...RING_GAP.span)),
      uCloudFalls: uniform(new Vector2()),
    };
    this.panoPass = new FullscreenPass(panoShader, {
      ...globals, ...skyUniforms, uCloudNoise: noise, uSH0: uniform(new Vector3()), uCumulus: uniform(0.5), uCirrus: uniform(0.5), uBlush: uniform(new Vector3(1, 1, 1)),
    });
    this.volumeUniforms = { ...globals, ...this.settings, uCloudNoise: noise };
    this.volumeDefines = { VOLUME_STEPS: steps, LIGHT_STEPS: lightSteps, CLOUD_FALLS: CLOUD_FALLS.length, ...SPINE_DEFINES };
    this.bakeNoise();
  }

  /** 注入屏幕空间相机参数后才能创建步进通道。 */
  attachView(view) {
    this.volumePass = new FullscreenPass(volumeShader, { ...this.volumeUniforms, ...view }, { defines: this.volumeDefines });
  }

  bakeNoise() {
    const pass = new FullscreenPass(noiseShader, { uSlice: uniform(0) });
    for (let z = 0; z < NOISE_SIZE; z++) {
      pass.uniforms.uSlice.value = (z + 0.5) / NOISE_SIZE;
      pass.render(this.renderer, this.noise, z);
    }
    pass.dispose();
  }

  /** 分块烘焙天边云景，逐块让出主线程以免触发 GPU 超时。 */
  async bakePano(preset, onTile = () => {}) {
    const { uSH0, uCumulus, uCirrus, uBlush } = this.panoPass.uniforms;
    uSH0.value.copy(globals.uSH.value[0]);
    uCumulus.value = preset.clouds.cumulus;
    uCirrus.value = preset.clouds.cirrus;
    uBlush.value.fromArray(preset.clouds.blush ?? [1, 1, 1]);
    const [cols, rows] = PANO_TILES;
    const { pano } = this;
    const w = pano.width / cols;
    const h = pano.height / rows;
    pano.scissorTest = true;
    for (let i = 0; i < cols * rows; i++) {
      pano.scissor.set((i % cols) * w, Math.floor(i / cols) * h, w, h);
      this.panoPass.render(this.renderer, pano);
      onTile((i + 1) / (cols * rows));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    pano.scissorTest = false;
  }

  applyPreset({ clouds }) {
    const s = this.settings;
    s.uCoverage.value = clouds.coverage;
    s.uCloudBase.value = clouds.base;
    s.uCloudTop.value = clouds.top;
    s.uScarf.value = clouds.scarf;
    s.uMist.value = clouds.mist;
    s.uMistHeight.value = clouds.mistHeight;
    s.uCloudFalls.value.set(clouds.falls ?? 0, clouds.mend ?? 0);
    const sky = globals.uSH.value[0].clone().multiplyScalar(0.886227 / Math.PI);
    s.uAmbientHigh.value.copy(sky).multiplyScalar(clouds.ambient);
    s.uAmbientLow.value.copy(sky).multiplyScalar(clouds.ambient * 0.5).addScaledVector(globals.uBounceColor.value, 0.06);
  }

  setSize(width, height) {
    this.width = Math.max(2, Math.ceil(width * this.volumeScale));
    this.height = Math.max(2, Math.ceil(height * this.volumeScale));
    this.target.setSize(this.width, this.height);
  }

  render(renderer) {
    this.volumePass.render(renderer, this.target);
  }
}

/** 背景天空与大气透视共用的 uniform。 */
export const createSkyUniforms = (skyTexture) => ({
  uSkyPano: uniform(skyTexture),
  uCloudPano: uniform(null),
  uDiskDir: uniform(new Vector3(0, 1, 0)),
  uDiskColor: uniform(new Vector3()),
  uDisk: uniform(new Vector2(0.01, 0)),
  uStarlight: uniform(0),
  uGalaxyPole: uniform(new Vector3(1, 0, 0)),
  uGalaxyCore: uniform(new Vector3(0, 0, -1)),
  uGalaxyLight: uniform(0),
  uFogExtinction: uniform(new Vector3()),
  uFogHeight: uniform(400),
  uFogGlow: uniform(0.02),
});
