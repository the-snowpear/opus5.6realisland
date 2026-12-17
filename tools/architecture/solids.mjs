/**
 * 把构件网格概括为少量包围盒，供镜头避让：先落入粗格，填实外界不可达的内部，再逐格合并成大盒。
 * 门洞、敞轩等空处因此仍可穿行。
 */

const CELL = 3;   // 粗格边长（米）

const middle = (a, b) => a.map((v, k) => (v + b[k]) / 2);

/** 以不疏于粗格的间距在三角形上取点。 */
function scatter(a, b, c, out) {
  const lengths = [[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
  const longest = Math.max(...lengths);
  if (longest <= CELL * 0.7) return out.push(a, b, c);
  const [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][lengths.indexOf(longest)];
  const m = middle(p, q);
  scatter(p, m, r, out);
  return scatter(m, q, r, out);
}

/** 落有网格的粗格，值为格内各点的包围盒 [x0, x1, y0, y1, z0, z1]。四周留出一圈空格。 */
function rasterize(points) {
  const low = [0, 1, 2].map((k) => points.reduce((m, p) => Math.min(m, p[k]), Infinity) - CELL * 1.5);
  const size = [0, 1, 2].map((k) => Math.ceil((points.reduce((m, p) => Math.max(m, p[k]), -Infinity) - low[k]) / CELL) + 1);
  const cells = new Map();
  const key = (x, y, z) => (z * size[1] + y) * size[0] + x;
  for (const p of points) {
    const id = key(...p.map((v, k) => Math.floor((v - low[k]) / CELL)));
    const box = cells.get(id) ?? [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    p.forEach((v, k) => {
      box[k * 2] = Math.min(box[k * 2], v);
      box[k * 2 + 1] = Math.max(box[k * 2 + 1], v);
    });
    cells.set(id, box);
  }
  return { cells, size, low, key };
}

/** 自角落向外界漫溢，未能抵达的空格即封闭的室内，一并填实。 */
function fillInterior({ cells, size, low, key }) {
  const [nx, ny, nz] = size;
  const reached = new Set([0]);
  const frontier = [[0, 0, 0]];
  while (frontier.length) {
    const [x, y, z] = frontier.pop();
    for (const [a, b, c] of [[x + 1, y, z], [x - 1, y, z], [x, y + 1, z], [x, y - 1, z], [x, y, z + 1], [x, y, z - 1]]) {
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      const id = key(a, b, c);
      if (reached.has(id) || cells.has(id)) continue;
      reached.add(id);
      frontier.push([a, b, c]);
    }
  }
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const id = key(x, y, z);
    if (!reached.has(id) && !cells.has(id)) cells.set(id, [x, y, z].flatMap((i, k) => [low[k] + i * CELL, low[k] + (i + 1) * CELL]));
  }
}

/** 贪心合并：依次沿三轴扩展，直到碰上空格。 */
function merge({ cells, size, key }) {
  const boxes = [];
  const full = ([x0, y0, z0], [x1, y1, z1]) => {
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!cells.has(key(x, y, z))) return false;
    return true;
  };
  for (let z = 0; z < size[2]; z++) for (let y = 0; y < size[1]; y++) for (let x = 0; x < size[0]; x++) {
    if (!cells.has(key(x, y, z))) continue;
    const low = [x, y, z];
    const high = [x, y, z];
    for (let axis = 0; axis < 3; axis++) {
      for (;;) {
        const from = low.with(axis, high[axis] + 1);
        if (from[axis] >= size[axis] || !full(from, high.with(axis, from[axis]))) break;
        high[axis]++;
      }
    }
    const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (let c = z; c <= high[2]; c++) for (let b = y; b <= high[1]; b++) for (let a = x; a <= high[0]; a++) {
      const id = key(a, b, c);
      cells.get(id).forEach((v, i) => (box[i] = i % 2 ? Math.max(box[i], v) : Math.min(box[i], v)));
      cells.delete(id);
    }
    boxes.push(box.map((v) => Number(v.toFixed(1))));
  }
  return boxes;
}

/** 返回 [x0, x1, y0, y1, z0, z1] 的列表，局部坐标。 */
export function summarizeSolid({ attributes, indices }) {
  const positions = attributes.POSITION.array;
  const vertex = (i) => Array.from(positions.subarray(i * 3, i * 3 + 3));
  const points = [];
  for (let i = 0; i < indices.length; i += 3) scatter(vertex(indices[i]), vertex(indices[i + 1]), vertex(indices[i + 2]), points);
  const grid = rasterize(points);
  fillInterior(grid);
  return merge(grid);
}
