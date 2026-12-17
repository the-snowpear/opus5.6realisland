/**
 * Surface Nets 网格化：从 SDF 提取光滑曲面，并将顶点牛顿投影回等值面以保留锐利细节。
 * sculpture 按竖直列求值：setColumn(x, z) 之后以 distance(y) 取距离，macro(y) 为误差不超过 margin 的粗略值。
 */
const APRON = 2;
const COARSE = 4;
const MIN_FRAGMENT = 600;

/** 稀疏采样：沿每列先粗采样，只在近表面区段求完整距离。 */
function sampleField(sculpture, grid) {
  const { n, ny, cell, ix0, iy0, iz0 } = grid;
  const values = new Float32Array(n * n * ny);
  const reach = COARSE * cell * 0.5 + sculpture.margin;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      sculpture.setColumn((ix0 + i) * cell, (iz0 + k) * cell);
      const base = (k * n + i) * ny;
      for (let j = 0; j < ny; j += COARSE) {
        const end = Math.min(j + COARSE, ny);
        const coarse = sculpture.macro((iy0 + j + COARSE / 2) * cell);
        if (Math.abs(coarse) > reach) values.fill(coarse, base + j, base + end);
        else for (let q = j; q < end; q++) values[base + q] = sculpture.distance((iy0 + q) * cell);
      }
    }
  }
  return values;
}

/** 每个跨越表面的单元放置一个顶点（边交点均值）。 */
function placeVertices(values, grid) {
  const { n, ny, cell, ix0, iy0, iz0 } = grid;
  const vertexOf = new Int32Array(n * n * ny).fill(-1);
  const positions = [];
  const row = n * ny;
  const corner = new Float64Array(8);
  for (let k = 0; k < n - 1; k++) {
    for (let i = 0; i < n - 1; i++) {
      const base = k * row + i * ny;
      for (let j = 0; j < ny - 1; j++) {
        const o = base + j;
        let mask = 0;
        for (let q = 0; q < 8; q++) {
          const v = values[o + (q & 1 ? ny : 0) + (q & 2 ? 1 : 0) + (q & 4 ? row : 0)];
          corner[q] = v;
          if (v < 0) mask |= 1 << q;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (let axis = 1; axis <= 4; axis <<= 1) {
          for (let q = 0; q < 8; q++) {
            if (q & axis) continue;
            const a = corner[q];
            const b = corner[q | axis];
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            sx += (q & 1) + (axis === 1 ? t : 0);
            sy += ((q >> 1) & 1) + (axis === 2 ? t : 0);
            sz += ((q >> 2) & 1) + (axis === 4 ? t : 0);
            count++;
          }
        }
        vertexOf[o] = positions.length / 3;
        positions.push((ix0 + i + sx / count) * cell, (iy0 + j + sy / count) * cell, (iz0 + k + sz / count) * cell);
      }
    }
  }
  return { vertexOf, positions: Float64Array.from(positions) };
}

function projectToSurface(sculpture, positions, cell) {
  const eps = 0.3 * cell;
  const limit = 0.45 * cell;
  for (let v = 0; v < positions.length; v += 3) {
    const x = positions[v];
    const y = positions[v + 1];
    const z = positions[v + 2];
    sculpture.setColumn(x, z);
    const d = sculpture.distance(y);
    const gy = (sculpture.distance(y + eps) - d) / eps;
    const gx = (sculpture.sample(x + eps, y, z) - d) / eps;
    const gz = (sculpture.sample(x, y, z + eps) - d) / eps;
    const g2 = Math.max(gx * gx + gy * gy + gz * gz, 0.5);
    const step = Math.max(-limit, Math.min(limit, d / Math.sqrt(g2))) / Math.sqrt(g2);
    positions[v] -= gx * step;
    positions[v + 1] -= gy * step;
    positions[v + 2] -= gz * step;
  }
}

/** 为每条跨越表面的网格边生成四边形；owned 标记该边是否归属本区块。 */
function forEachQuad(values, vertexOf, grid, emit) {
  const { n, ny } = grid;
  const row = n * ny;
  const owned = (v) => v >= APRON && v < n - 1 - APRON;
  const quad = (a, b, c, d, flip, own) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) emit(a, d, c, b, own);
    else emit(a, b, c, d, own);
  };
  for (let k = 1; k < n - 1; k++) {
    for (let i = 1; i < n - 1; i++) {
      const own = owned(i) && owned(k);
      const base = k * row + i * ny;
      for (let j = 1; j < ny - 1; j++) {
        const o = base + j;
        const inside = values[o] < 0;
        if (inside !== values[o + ny] < 0) {
          quad(vertexOf[o - 1 - row], vertexOf[o - row], vertexOf[o], vertexOf[o - 1], !inside, own);
        }
        if (inside !== values[o + 1] < 0) {
          quad(vertexOf[o - ny - row], vertexOf[o - ny], vertexOf[o], vertexOf[o - row], !inside, own);
        }
        if (inside !== values[o + row] < 0) {
          quad(vertexOf[o - ny - 1], vertexOf[o - 1], vertexOf[o], vertexOf[o - ny], !inside, own);
        }
      }
    }
  }
}

export function meshChunk(sculpture, { chunkX, chunkZ, cellsPerChunk, cell, yMin, yMax }) {
  const grid = {
    n: cellsPerChunk + 1 + 2 * APRON,
    ny: Math.ceil((yMax - yMin) / cell) + 1,
    cell,
    ix0: chunkX * cellsPerChunk - APRON,
    iy0: Math.round(yMin / cell),
    iz0: chunkZ * cellsPerChunk - APRON,
  };
  const values = sampleField(sculpture, grid);
  const { vertexOf, positions } = placeVertices(values, grid);
  projectToSurface(sculpture, positions, cell);

  const normals = new Float32Array(positions.length);
  const indices = [];
  const p = positions;
  const addTriangle = (a, b, c, own) => {
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az;
    const vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) {
      normals[q * 3] += nx;
      normals[q * 3 + 1] += ny;
      normals[q * 3 + 2] += nz;
    }
    if (own) indices.push(a, b, c);
  };
  const dist2 = (a, b) =>
    (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2;
  forEachQuad(values, vertexOf, grid, (a, b, c, d, own) => {
    if (dist2(a, c) <= dist2(b, d)) {
      addTriangle(a, b, c, own);
      addTriangle(a, c, d, own);
    } else {
      addTriangle(b, c, d, own);
      addTriangle(b, d, a, own);
    }
  });
  const x0 = chunkX * cellsPerChunk * cell;
  const z0 = chunkZ * cellsPerChunk * cell;
  const size = cellsPerChunk * cell;
  const onBorder = (v) => {
    const u = p[v * 3] - x0;
    const w = p[v * 3 + 2] - z0;
    return Math.min(u, size - u, w, size - w) < cell * 1.5;
  };
  return compact(positions, normals, pruneFragments(indices, positions.length / 3, onBorder));
}

/** 剔除细小的游离碎块；触及区块边界的部分可能与邻块相连，予以保留。 */
function pruneFragments(indices, vertexCount, onBorder) {
  const parent = Int32Array.from({ length: vertexCount }, (_, i) => i);
  const find = (v) => {
    while (parent[v] !== v) v = parent[v] = parent[parent[v]];
    return v;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const root = find(indices[i]);
    parent[find(indices[i + 1])] = root;
    parent[find(indices[i + 2])] = root;
  }
  const size = new Int32Array(vertexCount);
  for (let i = 0; i < indices.length; i += 3) size[find(indices[i])]++;
  for (let v = 0; v < vertexCount; v++) if (onBorder(v)) size[find(v)] = MIN_FRAGMENT;
  return indices.filter((v) => size[find(v)] >= MIN_FRAGMENT);
}

/** 仅保留被引用的顶点，并归一化法线。 */
function compact(positions, normals, indices) {
  const remap = new Int32Array(positions.length / 3).fill(-1);
  const outIndices = new Uint32Array(indices.length);
  let count = 0;
  for (let i = 0; i < indices.length; i++) {
    if (remap[indices[i]] < 0) remap[indices[i]] = count++;
    outIndices[i] = remap[indices[i]];
  }
  const outPositions = new Float32Array(count * 3);
  const outNormals = new Float32Array(count * 3);
  for (let v = 0; v < remap.length; v++) {
    const t = remap[v];
    if (t < 0) continue;
    const inv = 1 / (Math.hypot(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]) || 1);
    for (let a = 0; a < 3; a++) {
      outPositions[t * 3 + a] = positions[v * 3 + a];
      outNormals[t * 3 + a] = normals[v * 3 + a] * inv;
    }
  }
  return { positions: outPositions, normals: outNormals, indices: outIndices };
}
