import { DataTexture, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RGBAFormat, RepeatWrapping, WebGLRenderTarget } from 'three';
import { FullscreenPass } from '../render/Fullscreen.js';
import simulationShader from '../shaders/ocean-sim.frag.glsl?raw';

const uniform = (value) => ({ value });
const GRAVITY = 9.81;
const WIND = { speed: 7.5, direction: (205 * Math.PI) / 180, fetch: 90000 };

function createGaussian(seed) {
  let s = seed;
  const random = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s + 0.5) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
}

/** JONSWAP 方向谱，返回单位波数面积上的方差密度。 */
function waveSpectrum(kx, kz) {
  const k = Math.hypot(kx, kz);
  const omega = Math.sqrt(GRAVITY * k);
  const { speed, direction, fetch } = WIND;
  const alpha = 0.076 * Math.pow((speed * speed) / (fetch * GRAVITY), 0.22);
  const peak = 22 * Math.pow((GRAVITY * GRAVITY) / (speed * fetch), 1 / 3);
  const sigma = omega <= peak ? 0.07 : 0.09;
  const gamma = Math.pow(3.3, Math.exp(-((omega - peak) ** 2) / (2 * sigma * sigma * peak * peak)));
  const energy = ((alpha * GRAVITY * GRAVITY) / omega ** 5) * Math.exp(-1.25 * (peak / omega) ** 4) * gamma;
  const cos = (kx * Math.cos(direction) + kz * Math.sin(direction)) / k;
  const spread = (0.12 + (cos > 0 ? 1 : 0.08) * cos * cos) / Math.PI;
  return (energy * spread * (0.5 * Math.sqrt(GRAVITY / k))) / k;
}

/** 初始频谱：每个波数的随机复振幅及其共轭对称项。 */
function createInitialSpectrum(size, patch, [kMin, kMax], seed) {
  const gaussian = createGaussian(seed);
  const amplitude = new Float32Array(size * size * 2);
  const dk = (2 * Math.PI) / patch;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const kx = (i < size / 2 ? i : i - size) * dk;
      const kz = (j < size / 2 ? j : j - size) * dk;
      const k = Math.hypot(kx, kz);
      const re = gaussian();
      const im = gaussian();
      if (k < kMin || k >= kMax) continue;
      const scale = Math.sqrt(waveSpectrum(kx, kz) / 2) * dk;
      amplitude[(j * size + i) * 2] = re * scale;
      amplitude[(j * size + i) * 2 + 1] = im * scale;
    }
  }
  const data = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const o = j * size + i;
      const mirror = ((size - j) % size) * size + ((size - i) % size);
      data.set([amplitude[o * 2], amplitude[o * 2 + 1], amplitude[mirror * 2], -amplitude[mirror * 2 + 1]], o * 4);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

const spectralTarget = (size) =>
  new WebGLRenderTarget(size, size, { count: 2, type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });

const surfaceTarget = (size, anisotropy) =>
  new WebGLRenderTarget(size, size, {
    count: 2, type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
    wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: true, anisotropy, depthBuffer: false,
  });

class Cascade {
  constructor(size, patch, band, seed, anisotropy) {
    this.patch = patch;
    this.initial = createInitialSpectrum(size, patch, band, seed);
    this.surface = [surfaceTarget(size, anisotropy), surfaceTarget(size, anisotropy)];
  }
}

/** 多级联 FFT 海浪：长浪一级，细浪一级，输出位移与坡度贴图。 */
export class WaveSimulation {
  /** size 为每级频谱的边长，须为二的幂。 */
  constructor(renderer, size, anisotropy = 8) {
    this.renderer = renderer;
    this.size = size;
    const split = (2 * Math.PI) / 9;
    this.cascades = [
      new Cascade(size, 340, [0.0001, split], 12345, anisotropy),
      new Cascade(size, 37, [split, 1e4], 67890, anisotropy),
    ];
    this.buffers = [spectralTarget(size), spectralTarget(size)];
    const uSize = uniform(size);
    this.spectrumPass = new FullscreenPass(simulationShader, { uSize, uInitial: uniform(null), uPatch: uniform(1), uTime: uniform(0) }, { defines: { SPECTRUM: 1 } });
    this.fftPass = new FullscreenPass(
      simulationShader,
      { uSize, uInputA: uniform(null), uInputB: uniform(null), uSpan: uniform(2), uVertical: uniform(false) },
      { defines: { FFT: 1 } },
    );
    this.assemblePass = new FullscreenPass(
      simulationShader,
      { uSize, uInputA: uniform(null), uInputB: uniform(null), uPrevious: uniform(null), uChop: uniform(1.15), uFade: uniform(0.97) },
      { defines: { ASSEMBLE: 1 } },
    );
    this.tick = 0;
  }

  update(time, delta) {
    this.tick ^= 1;
    this.assemblePass.uniforms.uFade.value = Math.exp(-delta * 0.9);
    for (const cascade of this.cascades) this.simulate(cascade, time);
  }

  simulate(cascade, time) {
    const { renderer, spectrumPass, fftPass, assemblePass } = this;
    let [read, write] = this.buffers;
    spectrumPass.uniforms.uInitial.value = cascade.initial;
    spectrumPass.uniforms.uPatch.value = cascade.patch;
    spectrumPass.uniforms.uTime.value = time;
    spectrumPass.render(renderer, read);
    for (const vertical of [false, true]) {
      fftPass.uniforms.uVertical.value = vertical;
      for (let span = 2; span <= this.size; span *= 2) {
        fftPass.uniforms.uSpan.value = span;
        fftPass.uniforms.uInputA.value = read.textures[0];
        fftPass.uniforms.uInputB.value = read.textures[1];
        fftPass.render(renderer, write);
        [read, write] = [write, read];
      }
    }
    const target = cascade.surface[this.tick];
    assemblePass.uniforms.uInputA.value = read.textures[0];
    assemblePass.uniforms.uInputB.value = read.textures[1];
    assemblePass.uniforms.uPrevious.value = cascade.surface[this.tick ^ 1].textures[1];
    assemblePass.render(renderer, target);
    [cascade.displacement, cascade.slope] = target.textures;
  }
}
