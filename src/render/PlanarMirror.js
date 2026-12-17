import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, PerspectiveCamera, Plane, RGBAFormat, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import skyShader from '../shaders/mirror-sky.frag.glsl?raw';
import { FullscreenPass } from './Fullscreen.js';
import { globals } from './globals.js';

const uniform = (value) => ({ value });
const CLIP_TO_UV = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** 海平面镜像：从水下的镜像机位渲染低精度场景，供海面采样倒影。 */
export class PlanarMirror {
  constructor(renderer, scale) {
    this.renderer = renderer;
    this.scale = scale;
    this.camera = new PerspectiveCamera();
    this.matrix = new Matrix4();
    this.target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true,
    });
    this.view = { uViewRotation: uniform(new Matrix3()), uViewTan: uniform(new Vector2()) };
    this.skyPass = new FullscreenPass(skyShader, { uEnvPano: globals.uEnvPano, ...this.view });
    this.plane = new Plane();
    this.clip = new Vector4();
    this.corner = new Vector4();
  }

  setSize(width, height) {
    this.target.setSize(Math.ceil(width * this.scale), Math.ceil(height * this.scale));
  }

  render(scene, source) {
    const { camera, renderer, view } = this;
    // 关于 y = 0 的镜像机位：位置与朝向的竖直分量取反，再补一次左右翻转以保持右手系
    const look = source.getWorldDirection(new Vector3());
    camera.position.copy(source.position).setY(-source.position.y);
    camera.lookAt(camera.position.x + look.x, camera.position.y - look.y, camera.position.z + look.z);
    Object.assign(camera, { fov: source.fov, aspect: source.aspect, near: source.near, far: source.far });
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    this.matrix.copy(CLIP_TO_UV).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    view.uViewRotation.value.setFromMatrix4(camera.matrixWorld);
    view.uViewTan.value.set(tan * camera.aspect, tan);
    this.clipBelowSea();

    this.skyPass.render(renderer, this.target);
    renderer.setRenderTarget(this.target);
    renderer.clearDepth();
    renderer.render(scene, camera);
  }

  /** 以海平面为斜近裁剪面，剔除水下部分（Lengyel 斜投影）。 */
  clipBelowSea() {
    const { camera, plane, clip, corner } = this;
    plane.set(new Vector3(0, 1, 0), 0.4).applyMatrix4(camera.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const m = camera.projectionMatrix.elements;
    corner.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    m[2] = clip.x;
    m[6] = clip.y;
    m[10] = clip.z + 1;
    m[14] = clip.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
}
