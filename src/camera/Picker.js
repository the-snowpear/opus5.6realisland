import { DataUtils, Vector3 } from 'three';

const HORIZON = 5e4;   // 合成缓冲中天空的视距（米）
const INTERVAL = 140;  // 两次读取的最短间隔（毫秒），其间沿用上次结果

/** 光标所指之处的世界坐标：异步读取合成缓冲 alpha 通道中的视距。 */
export class Picker {
  constructor(renderer, pipeline, camera) {
    Object.assign(this, { renderer, pipeline, camera, anchor: null, last: -Infinity });
  }

  /** x、y 为画布像素坐标（原点在左上）；所指为天空时得 null。 */
  async aim({ x, y }) {
    const now = performance.now();
    if (now - this.last < INTERVAL) return this.anchor;
    this.last = now;
    const { composite } = this.pipeline;
    const u = x / window.innerWidth;
    const v = 1 - y / window.innerHeight;
    const origin = this.camera.position.clone();
    const ray = new Vector3(u * 2 - 1, v * 2 - 1, 0.5).unproject(this.camera).sub(origin).normalize();
    const texel = new Uint16Array(4);
    await this.renderer.readRenderTargetPixelsAsync(composite, Math.floor(u * composite.width), Math.floor(v * composite.height), 1, 1, texel);
    const distance = DataUtils.fromHalfFloat(texel[3]);
    this.anchor = distance < HORIZON ? origin.addScaledVector(ray, distance) : null;
    return this.anchor;
  }
}
