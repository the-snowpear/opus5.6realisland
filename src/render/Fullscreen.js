import { BufferAttribute, BufferGeometry, GLSL3, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial } from 'three';
import '../shaders/index.js';

const triangle = new BufferGeometry();
triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

const VERTEX = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const HEADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
precision highp sampler2DArray;
`;

/** 全屏着色通道：一个片元着色器 + 一组 uniform。 */
export class FullscreenPass {
  constructor(fragmentShader, uniforms = {}, { defines = {}, blending = NoBlending, ...options } = {}) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: HEADER + fragmentShader,
      uniforms,
      defines,
      blending,
      depthTest: false,
      depthWrite: false,
      ...options,
    });
    this.uniforms = this.material.uniforms;
    this.mesh = new Mesh(triangle, this.material);
    this.mesh.frustumCulled = false;
  }

  render(renderer, target = null, layer = 0) {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.mesh, camera);
  }

  dispose() {
    this.material.dispose();
  }
}
