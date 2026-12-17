import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector2, Vector4 } from 'three';
import { VisibilityProbe } from '../render/VisibilityProbe.js';
import { globals } from '../render/globals.js';
import { createSurfaceMaterial } from '../render/materials.js';
import fragmentShader from '../shaders/ocean.frag.glsl?raw';
import vertexShader from '../shaders/ocean.vert.glsl?raw';
import { WaveSimulation } from './WaveSimulation.js';

const uniform = (value) => ({ value });
const INNER = 0.6;
const OUTER = 48000;
const MIRROR_INTERVAL = 2;   // 倒影每隔几帧刷新；水波打散之下看不出滞后

/** 放射状网格：半径按指数增长，aSpacing 记录当地网格间距。 */
function createRadialGrid(rings, sectors) {
  const count = rings * sectors + 1;
  const positions = new Float32Array(count * 3);
  const spacing = new Float32Array(count);
  const indices = [];
  const growth = Math.log(OUTER / INNER) / (rings - 1);
  for (let r = 0; r < rings; r++) {
    const radius = INNER * Math.exp(growth * r);
    for (let s = 0; s < sectors; s++) {
      const angle = ((s + (r % 2) * 0.5) / sectors) * Math.PI * 2;
      const o = r * sectors + s + 1;
      positions[o * 3] = Math.cos(angle) * radius;
      positions[o * 3 + 2] = Math.sin(angle) * radius;
      spacing[o] = radius * Math.max(growth, (Math.PI * 2) / sectors);
      const next = r * sectors + ((s + 1) % sectors) + 1;
      if (r === 0) indices.push(0, next, o);
      else {
        const below = o - sectors;
        const belowNext = next - sectors;
        indices.push(below, next, o, below, belowNext, next);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aSpacing', new BufferAttribute(spacing, 1));
  geometry.setIndex(indices);
  return geometry;
}

export class Ocean {
  constructor(renderer, coast, mirror, { waves, rings, sectors }) {
    this.mirror = mirror;
    this.waves = new WaveSimulation(renderer, waves);
    const [long, short] = this.waves.cascades;
    this.uniforms = {
      uDisplacement0: uniform(null), uDisplacement1: uniform(null), uSlope0: uniform(null), uSlope1: uniform(null),
      uPatch: uniform(new Vector2(long.patch, short.patch)),
      uCenter: uniform(new Vector2()), uSpread: uniform(1),
      uCoastMap: uniform(coast.map), uCoastInfo: uniform(new Vector4(coast.extent, coast.shoreRange, coast.depthRange, 0)),
      uMirror: uniform(mirror?.target.texture ?? null), uMirrorMatrix: uniform(mirror?.matrix ?? new Matrix4()), uMirrorEnabled: uniform(mirror ? 1 : 0),
    };
    this.mesh = new Mesh(createRadialGrid(rings, sectors), createSurfaceMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms }));
    this.mesh.frustumCulled = false;
    this.probe = new VisibilityProbe(renderer, this.mesh);
    this.frame = 0;
  }

  /** 镜头移动、海浪演进，并刷新倒影；海面不在画面中时略去后两者。 */
  update(delta, camera, reflected) {
    const { x, y, z } = camera.position;
    this.uniforms.uSpread.value = Math.max(1, Math.abs(y) / 26);
    this.uniforms.uCenter.value.set(x, z);
    if (!this.probe.visible) return;
    this.waves.update(globals.uTime.value, delta);
    this.waves.cascades.forEach((cascade, i) => {
      this.uniforms[`uDisplacement${i}`].value = cascade.displacement;
      this.uniforms[`uSlope${i}`].value = cascade.slope;
    });
    if (this.frame++ % MIRROR_INTERVAL === 0) this.mirror?.render(reflected, camera);
  }
}
