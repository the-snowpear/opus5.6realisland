import { DataTexture, DoubleSide, DynamicDrawUsage, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, RGBAFormat } from 'three';
import { FOLIAGE_NAMES } from '../config/foliage-layers.js';
import { createDepthMaterial, createMirrorMaterial, createSurfaceMaterial, shadingDefines } from '../render/materials.js';
import depthFragment from '../shaders/flora-depth.frag.glsl?raw';
import fragmentShader from '../shaders/flora.frag.glsl?raw';
import vertexShader from '../shaders/flora.vert.glsl?raw';
import { isVisible } from './culling.js';

const PLACEMENT_SIZE = 8;   // 每株 [x y z qx qy qz qw s]
const CLUSTER_SIZE = 6;     // 每簇 [起点 株数 x y z r]
const TEXTURE_WIDTH = 1024;
const FADE = 0.14;          // 换级渐变带占切换距离的比例
const FOCUS_LEVEL = 1;
const ISLAND_LEVEL = 2;
const MIRROR_CEILING = 90;  // 海面倒影只取近海低处的草木

/** 株位表：两个纹素一株，顶点着色器按序号取用。 */
function createPlacementTexture(placements) {
  const texels = placements.length / 4;
  const height = Math.ceil(texels / TEXTURE_WIDTH);
  const data = new Float32Array(TEXTURE_WIDTH * height * 4);
  data.set(placements);
  const texture = new DataTexture(data, TEXTURE_WIDTH, height, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** 一种网格的实例清单，逐株写入 [序号, 渐变]；渐变为正表示淡出中，为负表示淡入中。 */
class Roster {
  constructor(geometry, material, capacity) {
    this.entries = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage);
    const instanced = new InstancedBufferGeometry();
    instanced.setIndex(geometry.index);
    for (const [name, attribute] of Object.entries(geometry.attributes)) instanced.setAttribute(name, attribute);
    instanced.setAttribute('entry', this.entries);
    this.mesh = new Mesh(instanced, material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.length = 0;
  }

  begin() {
    this.length = 0;
  }
  push(index, fade) {
    const { array } = this.entries;
    const o = this.length++ * 2;
    array[o] = index;
    array[o + 1] = fade;
  }
  pushRange(start, count) {
    for (let i = start; i < start + count; i++) this.push(i, 1);
  }
  commit() {
    this.mesh.geometry.instanceCount = this.length;
    this.mesh.visible = this.length > 0;
    this.entries.clearUpdateRanges();
    this.entries.addUpdateRange(0, this.length * 2);
    this.entries.needsUpdate = true;
  }
}

/** 草木：按空间簇剔除，逐株分级，级间以抖动渐变衔接。 */
export class Flora {
  /** density 为各簇中实际栽种的比例。 */
  constructor(gltf, { variants }, placements, maps, density) {
    this.placements = placements;
    this.group = new Group();
    this.shadowGroups = { island: new Group(), focus: new Group() };
    this.mirrorGroup = new Group();

    this.maps = maps;
    Object.assign(this, this.createMaterials(placements));
    this.mirrorMaterial = createMirrorMaterial(this.material);
    this.geometries = this.indexGeometries(gltf);
    this.variants = Object.entries(variants).map(([name, variant]) => this.createVariant(this.geometries.get(name), variant, density));
  }

  /** 取用 placements 株位表的着色与阴影材质。 */
  createMaterials(placements, extra = {}) {
    const { maps } = this;
    const uniforms = { uAlbedoMaps: { value: maps.albedo }, uNormalMaps: { value: maps.normal }, uPlacements: { value: createPlacementTexture(placements) } };
    const defines = { PLACEMENT_WIDTH: TEXTURE_WIDTH, LAYER_BARK: FOLIAGE_NAMES.indexOf('bark'), ...extra };
    return {
      material: createSurfaceMaterial({ vertexShader, fragmentShader, uniforms, side: DoubleSide, defines: { ...defines, BLOCKER_TAPS: 4, SHADOW_TAPS: 7, ...shadingDefines } }),
      depthMaterial: createDepthMaterial({ vertexShader, fragmentShader: depthFragment, uniforms, defines: { ...defines, DEPTH_PASS: 1 } }),
    };
  }

  /**
   * 另植一片自成一体的林木（如鲲背峰林），整片统一分级：
   * plots 为 { 变体: 株位[] }，defines 为着色器的附加宏；返回各级细节的组与投影用的组。
   */
  createGrove(plots, defines) {
    const { material, depthMaterial } = this.createMaterials(Float32Array.from(Object.values(plots).flat(2)), defines);
    const groupOf = (level, surface) => {
      const group = new Group();
      let start = 0;
      for (const [name, plants] of Object.entries(plots)) {
        const geometries = this.geometries.get(name);
        const roster = new Roster(geometries[Math.min(level, geometries.length - 1)], surface, plants.length);
        roster.pushRange(start, plants.length);
        roster.commit();
        start += plants.length;
        group.add(roster.mesh);
      }
      return group;
    };
    return { levels: [0, 1, 2, 3].map((level) => groupOf(level, material)), shadow: groupOf(ISLAND_LEVEL, depthMaterial) };
  }

  indexGeometries(gltf) {
    const library = new Map();
    gltf.scene.traverse((node) => {
      if (!node.isMesh) return;
      const [, name, level] = node.userData.name.match(/^(.+)_lod(\d)$/);
      if (!library.has(name)) library.set(name, []);
      library.get(name)[level] = node.geometry;
    });
    return library;
  }

  /** 簇内次序随机，取前 density 部分即为均匀抽稀。 */
  createVariant(levels, { reach, hide = Infinity, shadow, clusters: raw }, density) {
    const kept = raw.map(([offset, count, ...sphere]) => [offset, Math.round(count * density + 0.25), ...sphere]).filter(([, count]) => count > 0);
    const total = kept.reduce((sum, [, count]) => sum + count, 0);
    const rosters = levels.map((geometry) => new Roster(geometry, this.material, total));
    this.group.add(...rosters.map(({ mesh }) => mesh));
    const variant = { clusters: Float32Array.from(kept.flat()), rosters, reach: [...reach, hide] };
    if (!shadow) return variant;

    const far = new Roster(levels[ISLAND_LEVEL], this.depthMaterial, total);
    const mirror = new Roster(levels.at(-1), this.mirrorMaterial, total);
    for (const [offset, count, , y] of kept) {
      far.pushRange(offset, count);
      if (y < MIRROR_CEILING) mirror.pushRange(offset, count);
    }
    far.commit();
    mirror.commit();
    this.shadowGroups.island.add(far.mesh);
    this.mirrorGroup.add(mirror.mesh);
    variant.focus = new Roster(levels[FOCUS_LEVEL], this.depthMaterial, total);
    this.shadowGroups.focus.add(variant.focus.mesh);
    return variant;
  }

  /** 依视点重排各级清单；detail 缩放切换距离。 */
  update(eye, detail) {
    for (const { clusters, rosters, reach } of this.variants) {
      for (const roster of rosters) roster.begin();
      const limits = reach.map((r) => r * detail);
      for (let c = 0; c < clusters.length; c += CLUSTER_SIZE) {
        const r = clusters[c + 5];
        const distance = Math.hypot(clusters[c + 2] - eye.x, clusters[c + 3] - eye.y, clusters[c + 4] - eye.z);
        if (distance - r > limits.at(-1) || !isVisible(clusters[c + 2], clusters[c + 3], clusters[c + 4], r)) continue;
        const level = levelAt(distance - r, limits);
        if (distance + r < limits[level] * (1 - FADE)) rosters[level].pushRange(clusters[c], clusters[c + 1]);
        else this.grade(clusters[c], clusters[c + 1], eye, limits, rosters);
      }
      for (const roster of rosters) roster.commit();
    }
  }

  /** 按单株距离归级，渐变带内相邻两级各画一部分像素。 */
  grade(start, count, eye, limits, rosters) {
    const { placements } = this;
    for (let i = start; i < start + count; i++) {
      const o = i * PLACEMENT_SIZE;
      const distance = Math.hypot(placements[o] - eye.x, placements[o + 1] - eye.y, placements[o + 2] - eye.z);
      const level = levelAt(distance, limits);
      if (level === rosters.length) continue;
      const limit = limits[level];
      const fade = limit === Infinity ? 1 : Math.min(1, (limit - distance) / (limit * FADE));
      rosters[level].push(i, fade);
      if (fade < 1 && level + 1 < rosters.length) rosters[level + 1].push(i, -fade);
    }
  }

  /** 为近景阴影挑选投影落入取景圆柱（以阳光为轴）的簇。 */
  gatherCasters(point, sunDir, radius) {
    for (const { clusters, focus } of this.variants) {
      if (!focus) continue;
      focus.begin();
      for (let c = 0; c < clusters.length; c += CLUSTER_SIZE) {
        const [dx, dy, dz] = [clusters[c + 2] - point.x, clusters[c + 3] - point.y, clusters[c + 4] - point.z];
        const along = dx * sunDir.x + dy * sunDir.y + dz * sunDir.z;
        const aside = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
        if (aside < radius * Math.SQRT2 + clusters[c + 5]) focus.pushRange(clusters[c], clusters[c + 1]);
      }
      focus.commit();
    }
  }
}

function levelAt(distance, limits) {
  let level = 0;
  while (level < limits.length && distance >= limits[level]) level++;
  return level;
}