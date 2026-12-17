/** 网格细节分级：简化与缓存友好的重排。 */
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

/** 简化到 ratio 的三角形比例，形变不超过 error 米；边界顶点保持不动。返回新的索引。 */
export function simplify({ indices, positions, normals }, { ratio, error }) {
  if (ratio >= 1) return indices;
  const target = Math.floor((indices.length * ratio) / 3) * 3;
  const [simplified] = MeshoptSimplifier.simplifyWithAttributes(
    indices, positions, 3, normals, 3, [0.6, 0.6, 0.6], null, target, error,
    ['LockBorder', 'ErrorAbsolute'],
  );
  return simplified;
}

/** 按缓存友好顺序重排，剔除该级细节未用到的顶点。streams 为 { 顶点流名称: 分量数 }。 */
export function pack(mesh, indices, streams) {
  const reordered = indices.slice();
  const [remap, unique] = MeshoptEncoder.reorderMesh(reordered, true, false);
  const gather = (source, width) => {
    const out = new source.constructor(unique * width);
    for (let v = 0; v < remap.length; v++) {
      if (remap[v] === 0xffffffff) continue;
      for (let a = 0; a < width; a++) out[remap[v] * width + a] = source[v * width + a];
    }
    return out;
  };
  return { indices: reordered, ...Object.fromEntries(Object.entries(streams).map(([name, width]) => [name, gather(mesh[name], width)])) };
}