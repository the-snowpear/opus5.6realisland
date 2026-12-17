import { BackSide, Box3, Group, Mesh } from 'three';
import { createDepthMaterial, createMirrorMaterial, createSurfaceMaterial } from '../render/materials.js';
import fragmentShader from '../shaders/terrain.frag.glsl?raw';
import vertexShader from '../shaders/terrain.vert.glsl?raw';
import { INSCRIPTION_DEFINES } from './inscriptions.js';

export const TERRAIN_LAYERS = ['cliff', 'rock', 'moss', 'soil'];
const COARSEST = '2';

/** 山体：按区块切分，每块依据视距在多级 LOD 间切换。 */
export class Terrain {
  /** parallax 为近处崖面视差的步进次数，0 为关闭。 */
  constructor(gltf, maps, inscriptions, { lodDistances, parallax }) {
    this.group = new Group();
    this.shadowGroups = { island: new Group(), focus: new Group() };
    this.mirrorGroup = new Group();
    this.lodDistances = lodDistances;
    this.chunks = new Map();
    const material = createSurfaceMaterial({
      vertexShader, fragmentShader,
      defines: { ...INSCRIPTION_DEFINES, PARALLAX_STEPS: parallax },
      uniforms: { uAlbedoMaps: { value: maps.albedo }, uNormalMaps: { value: maps.normal }, ...inscriptions },
    });
    const mirrorMaterial = createMirrorMaterial(material);
    // 山体是封闭实体，阴影只画背面即可消除自遮挡瑕疵
    const depthMaterial = createDepthMaterial({ side: BackSide });

    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((node) => {
      if (!node.isMesh) return;
      const [, key, lod] = node.name.match(/^chunk_(.+)_lod(\d)$/);
      const mesh = new Mesh(node.geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(node.matrixWorld);
      if (!this.chunks.has(key)) this.chunks.set(key, { levels: [], bounds: new Box3() });
      const chunk = this.chunks.get(key);
      chunk.levels[lod] = mesh;
      this.group.add(mesh);
      if (lod === COARSEST) {
        const reflection = mesh.clone();
        reflection.material = mirrorMaterial;
        this.mirrorGroup.add(reflection);
      }
      this.addShadow(mesh, Number(lod), depthMaterial);
    });
    for (const { levels, bounds } of this.chunks.values()) {
      levels[0].geometry.computeBoundingBox();
      bounds.copy(levels[0].geometry.boundingBox).applyMatrix4(levels[0].matrix);
    }
  }

  addShadow(mesh, lod, material) {
    if (lod > 1) return;
    const shadow = new Mesh(mesh.geometry, material);
    shadow.matrixAutoUpdate = false;
    shadow.matrix.copy(mesh.matrix);
    this.shadowGroups[lod === 0 ? 'focus' : 'island'].add(shadow);
  }

  update(eye, detail = 1) {
    for (const { levels, bounds } of this.chunks.values()) {
      const distance = bounds.distanceToPoint(eye) / detail;
      const wanted = this.lodDistances.findIndex((limit) => distance < limit);
      const level = wanted < 0 ? levels.length - 1 : wanted;
      levels.forEach((mesh, i) => (mesh.visible = i === level));
    }
  }
}
