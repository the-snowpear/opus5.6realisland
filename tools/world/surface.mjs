/** 地表查询：在雕刻距离场上投射射线，为建筑、栈道、锁链与草木选址。 */
import { createSculpture } from '../terrain/sculpture.mjs';

const BISECTIONS = 7;

export function createSurface() {
  const sculpture = createSculpture();

  /** 自高处竖直下探，返回首个岩面高度；落入海中返回 null。 */
  function heightAt(x, z, from = 558, to = 0.5) {
    sculpture.setColumn(x, z);
    let y = from;
    let above = from;
    while (y > to) {
      const d = sculpture.distance(y);
      if (d < 0) {
        let below = y;
        for (let i = 0; i < BISECTIONS; i++) {
          const middle = (above + below) / 2;
          if (sculpture.distance(middle) < 0) below = middle;
          else above = middle;
        }
        return (above + below) / 2;
      }
      above = y;
      y -= Math.min(20, Math.max(0.5, d * 0.5));
    }
    return null;
  }

  /** 沿单位方向投射，返回触及岩面的距离；未命中返回 null。 */
  function cast([x, y, z], [dx, dy, dz], reach = 160) {
    let t = 0;
    let clear = 0;
    while (t < reach) {
      const d = sculpture.sample(x + dx * t, y + dy * t, z + dz * t);
      if (d < 0) {
        let inside = t;
        for (let i = 0; i < BISECTIONS; i++) {
          const middle = (clear + inside) / 2;
          if (sculpture.sample(x + dx * middle, y + dy * middle, z + dz * middle) < 0) inside = middle;
          else clear = middle;
        }
        return clear;
      }
      clear = t;
      t += Math.min(12, Math.max(0.45, d * 0.55));
    }
    return null;
  }

  /** 外法线；span 越大，得到的朝向越宏观。 */
  function normalAt([x, y, z], span = 0.6) {
    const n = [
      sculpture.sample(x + span, y, z) - sculpture.sample(x - span, y, z),
      sculpture.sample(x, y + span, z) - sculpture.sample(x, y - span, z),
      sculpture.sample(x, y, z + span) - sculpture.sample(x, y, z - span),
    ];
    const l = Math.hypot(...n) || 1;
    return n.map((c) => c / l);
  }

  return { heightAt, cast, normalAt, distance: sculpture.sample };
}
