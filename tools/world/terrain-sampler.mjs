/** 在烘焙好的山体网格上按适宜度撒点，落点与实际可见的岩面严格一致。 */
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const INTEGER_RANGE = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 };

/** 取出属性数组及其归一化系数。 */
function read(accessor) {
  const array = accessor.getArray();
  return { array, size: accessor.getElementSize(), scale: accessor.getNormalized() ? 1 / INTEGER_RANGE[array.constructor.name] : 1 };
}

/** 逐三角形写出顶点世界坐标与平均表面属性。 */
async function loadTriangles(path) {
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.read(path);
  const nodes = document.getRoot().listNodes().filter((node) => node.getName().endsWith('_lod0'));
  const primitives = nodes.map((node) => ({ matrix: node.getWorldMatrix(), primitive: node.getMesh().listPrimitives()[0] }));
  const total = primitives.reduce((sum, { primitive }) => sum + primitive.getIndices().getCount() / 3, 0);
  const corners = new Float32Array(total * 9);
  const surface = new Float32Array(total * 4);
  let t = 0;
  for (const { matrix: m, primitive } of primitives) {
    const index = primitive.getIndices().getArray();
    const position = read(primitive.getAttribute('POSITION'));
    const color = read(primitive.getAttribute('COLOR_0'));
    for (let i = 0; i < index.length; i += 3, t++) {
      for (let k = 0; k < 3; k++) {
        const v = index[i + k];
        for (let a = 0; a < 3; a++) corners[t * 9 + k * 3 + a] = position.array[v * position.size + a] * position.scale * m[a * 5] + m[12 + a];
        for (let c = 0; c < 4; c++) surface[t * 4 + c] += (color.array[v * color.size + c] * color.scale) / 3;
      }
    }
  }
  return { total, corners, surface };
}

/** 返回 { weighted(suits) }；weighted 按“面积 × 适宜度”建立分布，得到随机取点函数。 */
export async function createTerrainSampler(path) {
  const { total, corners, surface } = await loadTriangles(path);
  const normals = new Float32Array(total * 3);
  const areas = new Float32Array(total);
  for (let t = 0; t < total; t++) {
    const o = t * 9;
    const [ux, uy, uz] = [corners[o + 3] - corners[o], corners[o + 4] - corners[o + 1], corners[o + 5] - corners[o + 2]];
    const [vx, vy, vz] = [corners[o + 6] - corners[o], corners[o + 7] - corners[o + 1], corners[o + 8] - corners[o + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(...n) || 1;
    areas[t] = l / 2;
    normals.set(n.map((c) => c / l), t * 3);
  }

  const cumulative = new Float64Array(total);
  const s = {};
  return {
    weighted(suits) {
      let sum = 0;
      for (let t = 0; t < total; t++) {
        const o = t * 9;
        s.x = (corners[o] + corners[o + 3] + corners[o + 6]) / 3;
        s.y = (corners[o + 1] + corners[o + 4] + corners[o + 7]) / 3;
        s.z = (corners[o + 2] + corners[o + 5] + corners[o + 8]) / 3;
        s.nx = normals[t * 3];
        s.ny = normals[t * 3 + 1];
        s.nz = normals[t * 3 + 2];
        s.open = surface[t * 4];
        s.convex = surface[t * 4 + 1];
        s.green = surface[t * 4 + 2];
        s.jade = surface[t * 4 + 3];
        // 海面以下与坡向不符者直接略过，省去适宜度中的噪声计算
        sum += s.y > 3 && s.ny > -0.4 ? areas[t] * Math.max(0, suits(s)) : 0;
        cumulative[t] = sum;
      }
      return (rng) => {
        const target = rng() * sum;
        let [lo, hi] = [0, total - 1];
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cumulative[mid] < target) lo = mid + 1;
          else hi = mid;
        }
        const r = Math.sqrt(rng());
        const q = rng();
        const [a, b, c] = [1 - r, r * (1 - q), r * q];
        const o = lo * 9;
        return {
          position: [0, 1, 2].map((k) => corners[o + k] * a + corners[o + 3 + k] * b + corners[o + 6 + k] * c),
          normal: [...normals.subarray(lo * 3, lo * 3 + 3)],
        };
      };
    },
  };
}