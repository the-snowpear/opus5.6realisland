import { CustomBlending, DoubleSide, GLSL3, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor } from 'three';
import '../shaders/index.js';
import { globals } from '../render/globals.js';

const HEADER = 'precision highp sampler3D;\n';

/** 由渲染管线在启动时填入：相机参数与体积云结果。 */
export const effectView = {};

/**
 * 特效材质：颜色为预乘形式，alpha 为对背景的遮挡（纯加光者取 0）。
 * 画布的 alpha 通道存有视距，供时域抗锯齿使用，混合时保持不动。
 */
export function createEffectMaterial({ vertexShader, fragmentShader, uniforms = {}, defines = {} }) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: HEADER + vertexShader,
    fragmentShader: HEADER + fragmentShader,
    uniforms: { ...globals, ...effectView, ...uniforms },
    defines,
    side: DoubleSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
  });
}


/** 随时辰隐现的特效：amount 经 uStrength 传入着色器，为零时不绘制。options 同 createEffectMaterial。 */
export class TimedEffect {
  constructor(geometry, { uniforms, ...options }) {
    this.strength = { value: 0 };
    this.mesh = new Mesh(geometry, createEffectMaterial({ ...options, uniforms: { ...uniforms, uStrength: this.strength } }));
    this.mesh.frustumCulled = false;
  }

  set amount(value) {
    this.strength.value = value;
    this.mesh.visible = value > 0;
  }
}