import { BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Vector3 } from 'three';
import { RIVER_LANTERNS } from '../config/lanterns.js';
import fragmentShader from '../shaders/river-lantern.frag.glsl?raw';
import vertexShader from '../shaders/river-lantern.vert.glsl?raw';
import { TimedEffect } from './material.js';

const CLEARANCE = 3;   // 与礁岩、码头保持的距离（米）

/** 每盏灯两片：竖立的灯身，以及平铺在水面上、伸向镜头的倒影光带。 */
function lanternQuads() {
  const positions = [];
  const parts = [];
  for (const part of [0, 1]) {
    positions.push(-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0);
    parts.push(part, part, part, part);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('part', new Float32BufferAttribute(parts, 1));
  geometry.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]);
  return geometry;
}

/** 河灯：在湾中撒下，绕开礁岩与码头，漂流一程后熄灭，再从起点亮起。 */
export class RiverLanterns extends TimedEffect {
  constructor(obstacles) {
    const { count, size, bay, drift, loop } = RIVER_LANTERNS;
    const seats = new Float32Array(count * 4);
    const start = new Vector3();
    const end = new Vector3();
    for (let i = 0; i < count; ) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random());
      start.set(bay.center[0] + Math.cos(angle) * r * bay.radius[0], 0.5, bay.center[1] + Math.sin(angle) * r * bay.radius[1]);
      end.set(start.x + drift[0] * loop, 0.5, start.z + drift[1] * loop);
      if (obstacles.distance(start) < CLEARANCE || obstacles.distance(end) < CLEARANCE) continue;
      seats.set([start.x, 0.35, start.z, Math.random()], i++ * 4);
    }
    const geometry = new InstancedBufferGeometry().copy(lanternQuads());
    geometry.instanceCount = count;
    geometry.setAttribute('seat', new InstancedBufferAttribute(seats, 4));
    super(geometry, {
      vertexShader, fragmentShader,
      defines: { SIZE: size.toFixed(2), LOOP: loop.toFixed(1), DRIFT: `vec2(${drift.map((v) => v.toFixed(3)).join(', ')})` },
    });
  }
}