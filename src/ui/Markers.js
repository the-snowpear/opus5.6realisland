import { Vector3 } from 'three';
import { h } from './dom.js';

const RANGE = [70, 1900];          // 显示距离（米）
const SPACING = [34, 96];          // 标注之间的最小屏幕间距（像素）
const CHECKS_PER_FRAME = 2;        // 每帧检查遮挡的标注数

/** 山水间的地名标注：投影到屏幕，为山体所遮或彼此拥挤时隐去。 */
export class Markers {
  /** places: [{ name, anchor, select }]，anchor 为世界坐标，可随物而动。 */
  constructor(places, volumes) {
    this.volumes = volumes;
    this.root = h('div', { class: 'markers' });
    this.items = places.map(({ name, anchor, select }) => {
      const node = h('button', { class: 'marker', type: 'button', tabindex: '-1', onclick: select }, h('span', {}, name));
      this.root.append(node);
      return { node, anchor, seen: false, screen: new Vector3() };
    });
    this.cursor = 0;
    this.enabled = true;
  }

  set enabled(value) {
    this.active = value;
    this.root.hidden = !value;
  }

  /** 镜头自行运动时（quiet）隐去全部标注，不扰画面。 */
  update(camera, quiet) {
    if (!this.active) return;
    if (this.quiet !== quiet) this.root.dataset.quiet = this.quiet = quiet;
    for (let i = 0; i < CHECKS_PER_FRAME; i++) {
      const item = this.items[this.cursor++ % this.items.length];
      item.seen = this.volumes.sees(camera.position, item.anchor);
    }
    const { innerWidth: width, innerHeight: height } = window;
    const placed = [];
    for (const { node, anchor, seen, screen } of this.items) {
      const distance = anchor.distanceTo(camera.position);
      screen.copy(anchor).project(camera);
      const x = (screen.x * 0.5 + 0.5) * width;
      const y = (0.5 - screen.y * 0.5) * height;
      const inside = screen.z < 1 && x > 20 && x < width - 20 && y > 90 && y < height - 130;
      const crowded = placed.some(([px, py]) => Math.abs(px - x) < SPACING[0] && Math.abs(py - y) < SPACING[1]);
      const visible = seen && inside && !crowded && distance > RANGE[0] && distance < RANGE[1];
      if (visible) placed.push([x, y]);
      if (node.dataset.visible !== String(visible)) node.dataset.visible = visible;
      if (inside) node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }
}
