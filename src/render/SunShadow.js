import { DepthTexture, Matrix4, OrthographicCamera, RedFormat, Scene, UnsignedIntType, Vector3, WebGLRenderTarget } from 'three';
import { globals } from './globals.js';

const CLIP_TO_UV = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const ISLAND_MIN = new Vector3(-560, 0, -500);
const ISLAND_MAX = new Vector3(560, 548, 600);
const RANGE = 2400;

class Cascade {
  /** slot 为全局 uniform 中阴影图的编号。 */
  constructor(width, height, slot) {
    this.target = new WebGLRenderTarget(width, height, {
      format: RedFormat,
      depthTexture: new DepthTexture(width, height, UnsignedIntType),
      generateMipmaps: false,
    });
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, RANGE);
    this.matrix = globals[`uShadowMatrix${slot}`];
    this.scale = globals[`uShadowScale${slot}`];
    globals[`uShadowMap${slot}`].value = this.target.depthTexture;
  }

  /** 以光源方向为轴取景，halfW / halfH 为取景半宽（米）。 */
  frame(center, sunDir, halfW, halfH) {
    const { camera } = this;
    camera.position.copy(center).addScaledVector(sunDir, RANGE / 2);
    camera.up.set(0, 1, 0);
    camera.lookAt(center);
    Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.matrix.value.copy(CLIP_TO_UV).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    const { width, height } = this.target;
    this.scale.value.set(0.5 / halfW, 0.5 / halfH, RANGE, Math.max((2 * halfW) / width, (2 * halfH) / height));
  }

  render(renderer, scenes) {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    for (const scene of scenes) renderer.render(scene, this.camera);
  }
}

/**
 * 太阳阴影：一张覆盖全岛，一张跟随视点的高精度近景，一张随鲲而行。
 * 山川静止，前两张只在太阳或视点变化时重绘。
 */
export class SunShadow {
  constructor(renderer, { islandSize, focusSize, focusRadius = 120, roamerRadius = 240 }) {
    this.renderer = renderer;
    this.casters = { shared: new Scene(), island: new Scene(), focus: new Scene(), roamer: new Scene() };
    this.focusRadius = focusRadius;
    this.roamerRadius = roamerRadius;
    this.island = new Cascade(islandSize, islandSize / 2, 0);
    this.focus = new Cascade(focusSize, focusSize, 1);
    this.roamer = new Cascade(focusSize / 2, focusSize / 2, 2);
    this.lastFocus = new Vector3(Infinity, 0, 0);
    this.sunDir = new Vector3();
    this.dirty = true;
  }

  /** 登记投射体：shared 用于全岛与近景两张，island / focus / roamer 各用于一张。 */
  addCasters(groups) {
    for (const [name, group] of Object.entries(groups)) this.casters[name].add(group);
  }

  invalidate() {
    this.dirty = true;
  }

  /** roamerPoint 为巡游者的中心；beforeFocus(中心, 太阳方向, 半径) 在近景级联绘制前回调，供草木挑选投射体。 */
  update(focusPoint, roamerPoint, beforeFocus) {
    const sun = globals.uSunDir.value;
    const { shared, island, focus, roamer } = this.casters;
    this.roamer.frame(roamerPoint, sun, this.roamerRadius, this.roamerRadius);
    this.roamer.render(this.renderer, [roamer]);
    if (this.dirty) {
      this.fitIsland(sun);
      this.island.render(this.renderer, [shared, island]);
    }
    if (this.dirty || this.lastFocus.distanceTo(focusPoint) > this.focusRadius * 0.16) {
      beforeFocus(focusPoint, sun, this.focusRadius);
      this.focus.frame(focusPoint, sun, this.focusRadius, this.focusRadius);
      this.focus.render(this.renderer, [shared, focus]);
      this.lastFocus.copy(focusPoint);
    }
    this.dirty = false;
  }

  fitIsland(sun) {
    const center = ISLAND_MIN.clone().add(ISLAND_MAX).multiplyScalar(0.5);
    const view = new Matrix4().lookAt(center.clone().add(sun), center, new Vector3(0, 1, 0));
    const right = new Vector3().setFromMatrixColumn(view, 0);
    const up = new Vector3().setFromMatrixColumn(view, 1);
    const half = ISLAND_MAX.clone().sub(ISLAND_MIN).multiplyScalar(0.5);
    const reach = (axis) => Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y + Math.abs(axis.z) * half.z;
    this.island.frame(center, sun, reach(right), reach(up));
  }
}
