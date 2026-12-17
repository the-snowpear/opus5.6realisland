import { DoubleSide, FrontSide, GLSL3, ShaderMaterial } from 'three';
import '../shaders/index.js';
import { globals } from './globals.js';

const HEADER = /* glsl */ `
precision highp sampler3D;
precision highp sampler2DArray;
`;

/** 着色质量相关的全局宏，由画质档位在启动时设定。 */
export const shadingDefines = {};

/** 创建接入统一光照模型的表面材质；全局 uniform 按引用共享。 */
export function createSurfaceMaterial({ vertexShader, fragmentShader, uniforms = {}, defines = {}, side = FrontSide, ...options }) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader: HEADER + fragmentShader,
    uniforms: { ...globals, ...uniforms },
    defines: { ...shadingDefines, ...defines },
    side,
    ...options,
  });
}

/** 倒影专用的简化版本：共用 uniform，改用硬阴影并略去细部纹理。 */
export function createMirrorMaterial({ vertexShader, fragmentShader, uniforms, defines, side }) {
  return new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, side, defines: { ...defines, MIRROR_PASS: 1 } });
}

/** 仅写深度的阴影材质；vertexShader 缺省为静态网格。 */
export function createDepthMaterial({ vertexShader, fragmentShader, uniforms = {}, defines = {}, side = DoubleSide } = {}) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: vertexShader ?? `
      void main() {
        #ifdef USE_INSTANCING
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        #endif
      }`,
    fragmentShader: fragmentShader ?? 'out vec4 c; void main() { c = vec4(1.0); }',
    uniforms: { ...globals, ...uniforms },
    defines,
    side,
    colorWrite: false,
  });
}
