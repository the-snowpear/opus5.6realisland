/**
 * 营造材质图层。顺序即纹理数组下标，烘焙工具与运行时共用。
 * size 为一幅纹理对应的实际尺寸 [宽, 高]（米）；metal 为金属度。
 */
export const ARCHITECTURE_LAYERS = {
  glaze: { size: [1.28, 1.4] },
  tile: { size: [1.28, 1.4] },
  lacquer: { size: [1.2, 2.4] },
  wood: { size: [1.5, 3] },
  paint: { size: [4, 4] },
  lattice: { size: [1.8, 3.4] },
  railing: { size: [2.2, 1] },
  carved: { size: [2.4, 2.4] },
  stone: { size: [3, 3] },
  ashlar: { size: [4.4, 3.6] },
  paving: { size: [4.4, 4.4] },
  plaster: { size: [4, 4] },
  gold: { size: [1.2, 1.2], metal: 1 },
  bronze: { size: [2, 2], metal: 0.75 },
  steel: { size: [2.4, 2.4], metal: 1 },
  jade: { size: [1.6, 1.6] },
  fabric: { size: [1.5, 1.5] },
};

export const LAYER_NAMES = Object.keys(ARCHITECTURE_LAYERS);
export const layerIndex = (name) => LAYER_NAMES.indexOf(name);

/** 彩画图集的 v 向分区。 */
export const PAINT_BANDS = {
  beam: [0.004, 0.246],
  lintel: [0.254, 0.496],
  floral: [0.504, 0.621],
  fret: [0.629, 0.746],
  block: [0.76, 0.99],
};
