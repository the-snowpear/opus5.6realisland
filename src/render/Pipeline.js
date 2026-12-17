import { CustomBlending, DepthTexture, FloatType, HalfFloatType, LinearFilter, Matrix3, Matrix4, NearestFilter, OneMinusSrcAlphaFactor, RGBAFormat, RedFormat, SrcAlphaFactor, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget } from 'three';
import bloomShader from '../shaders/bloom.frag.glsl?raw';
import compositeShader from '../shaders/composite.frag.glsl?raw';
import copyDepthShader from '../shaders/copy-depth.frag.glsl?raw';
import finalShader from '../shaders/final.frag.glsl?raw';
import meterShader from '../shaders/meter.frag.glsl?raw';
import occlusionShader from '../shaders/occlusion.frag.glsl?raw';
import taaShader from '../shaders/taa.frag.glsl?raw';
import { effectView } from '../effects/material.js';
import { FullscreenPass } from './Fullscreen.js';
import { globals } from './globals.js';

const uniform = (value) => ({ value });
const BLOOM_LEVELS = 7;
const SETTLE = 6;                   // 镜头停稳多少帧后转入静止累积
const CAPACITY = { moving: 5, still: 19 };   // 时域累积的有效样本数上限
const ADAPTATION = 1.4;             // 曝光适应速率（每秒）
export const COMPENSATION = [0.72, 2.3];   // 曝光补偿倍数的上下限，时辰预设可另定上限（lift）

const halton = (index, base) => {
  let f = 1;
  let r = 0;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    f /= base;
    r += f * (i % base);
  }
  return r;
};
const JITTER = Array.from({ length: 64 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

const hdrTarget = (options = {}) =>
  new WebGLRenderTarget(4, 4, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...options });

/**
 * 每帧流程：
 * 不透明场景 → 水面 → 屏幕遮蔽 → 体积云雾 → 合成 → 粒子 → 时域超采样 → 泛光 → 测光 → 显影
 * 超采样之前以内部分辨率绘制，其后为输出分辨率；升降内部分辨率时历史帧得以延续，画面不会重新收敛。
 */
export class Pipeline {
  constructor(renderer, { volumetrics, sky }) {
    this.renderer = renderer;
    this.volumetrics = volumetrics;
    this.renderScale = 1;
    this.frame = 0;
    this.stillFrames = 0;
    this.resetHistory = true;

    this.scene = hdrTarget({ depthBuffer: true, depthTexture: new DepthTexture(4, 4, FloatType) });
    this.opaqueDepth = hdrTarget({ type: FloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter });
    this.occlusion = hdrTarget({ type: UnsignedByteType, format: RedFormat });
    this.composite = hdrTarget();
    this.history = [hdrTarget(), hdrTarget()];
    this.bloom = Array.from({ length: BLOOM_LEVELS }, () => hdrTarget());
    this.meter = [0, 1].map(() => new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false }));
    this.frozen = hdrTarget({ type: UnsignedByteType });

    /** 各屏幕空间通道共享的相机参数。 */
    this.view = {
      uDepth: uniform(this.scene.depthTexture),
      uEye: uniform(new Vector3()),
      uViewRotation: uniform(new Matrix3()),
      uViewTan: uniform(new Vector2()),
      uJitter: uniform(new Vector2()),
      uNearFar: uniform(new Vector2()),
    };
    Object.assign(effectView, this.view, { uVolume: uniform(volumetrics.light), uVolumeDepth: uniform(volumetrics.depth) });
    this.previousViewProjection = new Matrix4();
    this.viewProjection = new Matrix4();

    this.grade = {
      uExposure: uniform(1), uBloomStrength: uniform(0.06), uSharpen: uniform(0.12), uContrast: uniform(1),
      uSaturation: uniform(1), uShadowTint: uniform(new Vector3(1, 1, 1)), uHighlightTint: uniform(new Vector3(1, 1, 1)),
      uVignette: uniform(0.3), uGrain: uniform(0.018),
    };

    const texel = () => uniform(new Vector2());
    this.passes = {
      copyDepth: new FullscreenPass(copyDepthShader, { ...this.view }),
      occlusion: new FullscreenPass(occlusionShader, { ...this.view, uTexel: texel(), uFrame: globals.uFrame }),
      composite: new FullscreenPass(compositeShader, {
        ...globals, ...this.view, ...sky.uniforms,
        uScene: uniform(this.scene.texture),
        uOcclusion: uniform(this.occlusion.texture),
        uVolume: uniform(volumetrics.light),
        uVolumeDepth: uniform(volumetrics.depth),
        uVolumeTexel: texel(),
        uVolumeEnabled: uniform(1),
        uOcclusionStrength: uniform(0.9),
      }),
      taa: new FullscreenPass(taaShader, {
        uCurrent: uniform(this.composite.texture), uHistory: uniform(null),
        uEye: this.view.uEye, uViewRotation: this.view.uViewRotation, uViewTan: this.view.uViewTan, uJitter: this.view.uJitter,
        uPreviousViewProjection: uniform(this.previousViewProjection), uCarrier: globals.uCarrier, uCarrierDrift: globals.uCarrierDrift,
        uUpscale: uniform(1), uCapacity: uniform(0), uClipWidth: uniform(1.2),
      }),
      bloomDown: new FullscreenPass(bloomShader, { uSource: uniform(null), uTexel: texel(), uFirst: uniform(0) }, { defines: { DOWN: 1 } }),
      bloomUp: new FullscreenPass(bloomShader, { uSource: uniform(null), uTexel: texel() }, { transparent: true, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor }),
      meter: new FullscreenPass(meterShader, {
        uSource: uniform(this.bloom.at(-1).texture), uPrevious: uniform(null), uRate: uniform(1),
        uExposure: this.grade.uExposure, uKey: uniform(0.2), uRange: uniform(new Vector2(...COMPENSATION)),
      }),
      final: new FullscreenPass(finalShader, {
        ...this.grade,
        uMeter: uniform(null),
        uImage: uniform(null), uBloom: uniform(this.bloom[0].texture), uTexel: texel(), uFrame: globals.uFrame,
        uFrozen: uniform(this.frozen.texture), uDissolve: uniform(0), uAspect: uniform(1),
      }),
    };
  }

  setSize(width, height) {
    const w = Math.max(2, Math.round(width * this.renderScale));
    const h = Math.max(2, Math.round(height * this.renderScale));
    for (const target of [this.scene, this.composite]) target.setSize(w, h);
    for (const target of [this.frozen, ...this.history]) target.setSize(width, height);
    const halfW = Math.ceil(w / 2);
    const halfH = Math.ceil(h / 2);
    this.opaqueDepth.setSize(halfW, halfH);
    this.occlusion.setSize(halfW, halfH);
    this.volumetrics.setSize(w, h);
    this.bloom.forEach((target, i) => target.setSize(Math.max(2, halfW >> i), Math.max(2, halfH >> i)));

    this.passes.occlusion.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.passes.composite.uniforms.uVolumeTexel.value.set(1 / this.volumetrics.width, 1 / this.volumetrics.height);
    this.passes.taa.uniforms.uUpscale.value = width / w;
    this.passes.final.uniforms.uTexel.value.set(1 / width, 1 / height);
    this.passes.final.uniforms.uAspect.value = width / height;
    globals.uLodBias.value = Math.log2(w / width);
    // 分辨率越低，落进每个输出像素的样本越少，抖动序列随之加长
    this.jitterCount = Math.min(JITTER.length, Math.round(16 * (width / w) ** 2));
  }

  /** 定格当前画面，随后 dissolve 从 1 降到 0 完成水墨过渡。 */
  freeze() {
    const { uFrozen } = this.passes.final.uniforms;
    this.dissolve = 0;
    uFrozen.value = null;   // 写入期间不可同时采样
    this.present(this.frozen);
    uFrozen.value = this.frozen.texture;
  }

  set dissolve(value) {
    this.passes.final.uniforms.uDissolve.value = value;
  }

  updateView(camera) {
    const { view, scene } = this;
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    view.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    view.uViewRotation.value.setFromMatrix4(camera.matrixWorld);
    view.uViewTan.value.set(tan * camera.aspect, tan);
    view.uNearFar.value.set(camera.near, camera.far);

    this.previousViewProjection.copy(this.viewProjection);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const moved = this.previousViewProjection.elements.some((e, i) => Math.abs(e - this.viewProjection.elements[i]) > 1e-5);
    this.stillFrames = moved ? 0 : this.stillFrames + 1;

    const [jx, jy] = JITTER[this.frame % this.jitterCount];
    view.uJitter.value.set((2 * jx) / scene.width, (2 * jy) / scene.height);
    camera.projectionMatrix.elements[8] -= view.uJitter.value.x;
    camera.projectionMatrix.elements[9] -= view.uJitter.value.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  render({ opaque, water, effects }, camera, delta) {
    const { renderer, passes } = this;
    globals.uFrame.value = this.frame;
    this.updateView(camera);

    renderer.setRenderTarget(this.scene);
    renderer.clear();
    renderer.render(opaque, camera);
    passes.copyDepth.render(renderer, this.opaqueDepth);
    renderer.setRenderTarget(this.scene);
    renderer.render(water, camera);

    passes.occlusion.render(renderer, this.occlusion);
    this.volumetrics.render(renderer);
    passes.composite.render(renderer, this.composite);
    renderer.render(effects, camera);

    const [previous, next] = this.frame % 2 ? this.history : [this.history[1], this.history[0]];
    passes.taa.uniforms.uHistory.value = previous.texture;
    const still = this.stillFrames > SETTLE;
    passes.taa.uniforms.uCapacity.value = this.resetHistory ? 0 : CAPACITY[still ? 'still' : 'moving'];
    passes.taa.uniforms.uClipWidth.value = still ? 1.9 : 1.2;
    passes.taa.render(renderer, next);
    this.image = next.texture;
    this.renderBloom();
    this.adapt(delta);
    this.resetHistory = false;
    this.present(null);
    this.frame++;
  }

  renderBloom() {
    const { renderer, passes, bloom } = this;
    let source = this.image;
    bloom.forEach((target, i) => {
      passes.bloomDown.uniforms.uSource.value = source;
      passes.bloomDown.uniforms.uTexel.value.set(0.5 / target.width, 0.5 / target.height);
      passes.bloomDown.uniforms.uFirst.value = i === 0 ? 1 : 0;
      passes.bloomDown.render(renderer, target);
      source = target.texture;
    });
    for (let i = bloom.length - 1; i > 0; i--) {
      passes.bloomUp.uniforms.uSource.value = bloom[i].texture;
      passes.bloomUp.uniforms.uTexel.value.set(1 / bloom[i].width, 1 / bloom[i].height);
      passes.bloomUp.render(renderer, bloom[i - 1]);
    }
  }

  /** 依画面明暗调整曝光，如人眼由明处走入幽谷；画面重置时立即到位。 */
  adapt(delta) {
    const { renderer, passes } = this;
    const [previous, next] = this.frame % 2 ? this.meter : [this.meter[1], this.meter[0]];
    passes.meter.uniforms.uPrevious.value = previous.texture;
    passes.meter.uniforms.uRate.value = this.resetHistory ? 1 : 1 - Math.exp(-delta * ADAPTATION);
    passes.meter.render(renderer, next);
    passes.final.uniforms.uMeter.value = next.texture;
  }

  present(target) {
    this.passes.final.uniforms.uImage.value = this.image;
    this.passes.final.render(this.renderer, target);
  }
}
