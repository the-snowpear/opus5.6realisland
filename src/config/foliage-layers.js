/** 草木材质图层，顺序即纹理数组下标。size 为一幅纹理对应的实际尺寸 [宽, 高]（米）。 */
export const FOLIAGE_LAYERS = {
  bark: { size: [1.6, 2.2] },
  pine: { size: [1, 1] },
  cedar: { size: [1, 1] },
  broad: { size: [1, 1] },
  maple: { size: [1, 1] },
  blossom: { size: [1, 1] },
  bamboo: { size: [1, 1] },
  shrub: { size: [1, 1] },
  grass: { size: [1, 1] },
  vine: { size: [1, 1] },
};

export const FOLIAGE_NAMES = Object.keys(FOLIAGE_LAYERS);
