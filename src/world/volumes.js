import { ClampToEdgeWrapping, Data3DTexture, LinearFilter, RGBAFormat, TextureLoader, UnsignedByteType, Vector3 } from 'three';
import { globals } from '../render/globals.js';

const step = new Vector3();

async function inflate(url) {
  const response = await fetch(url);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 烘焙体数据的访问器：GPU 侧写入全局 uniform，CPU 侧供镜头避让与遮挡查询。 */
export class WorldVolumes {
  static async load(base) {
    const meta = await (await fetch(`${base}volumes.json`)).json();
    const [data, coast] = await Promise.all([inflate(`${base}world.bin`), new TextureLoader().loadAsync(`${base}coast.webp`)]);
    return new WorldVolumes(meta, data, coast);
  }

  constructor({ world, coast }, data, coastMap) {
    this.size = world.size;
    this.min = new Vector3(...world.min);
    this.extent = new Vector3(...world.max).sub(this.min);
    this.range = world.distanceRange;
    this.data = data;
    this.coast = { ...coast, map: coastMap };
    coastMap.wrapS = coastMap.wrapT = ClampToEdgeWrapping;
    coastMap.flipY = false;

    const texture = new Data3DTexture(data, ...world.size);
    texture.format = RGBAFormat;
    texture.type = UnsignedByteType;
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    globals.uWorldVolume.value = texture;
    globals.uVolumeMin.value.copy(this.min);
    globals.uVolumeSize.value.copy(this.extent);
    globals.uDistanceRange.value.fromArray(this.range);
  }

  /** 三线性采样到岩体的距离（米），体积外视为空旷。 */
  distance(p) {
    const [nx, ny, nz] = this.size;
    const x = ((p.x - this.min.x) / this.extent.x) * nx - 0.5;
    const y = ((p.y - this.min.y) / this.extent.y) * ny - 0.5;
    const z = ((p.z - this.min.z) / this.extent.z) * nz - 0.5;
    if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return this.range[1];
    const i = Math.floor(x);
    const j = Math.floor(y);
    const k = Math.floor(z);
    let sum = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1;
      const b = (c >> 1) & 1;
      const d = c >> 2;
      const w = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j) * (d ? z - k : 1 - z + k);
      sum += w * this.data[(((k + d) * ny + j + b) * nx + i + a) * 4];
    }
    return this.range[0] + (sum / 255) * (this.range[1] - this.range[0]);
  }

  /** a、b 两点之间是否没有岩体阻隔。 */
  sees(a, b) {
    const reach = a.distanceTo(b);
    for (let t = 0; t < reach - 12; ) {
      const d = this.distance(step.lerpVectors(a, b, t / reach));
      if (d < 0.5) return false;
      t += Math.max(3, d * 0.9);
    }
    return true;
  }
}