import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const TYPES = { 1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4' };

/**
 * 写出经 meshopt 压缩的标准 GLB。
 * meshes: [{ name, primitives: [{ material, indices, attributes: { 语义: { array, size, normalized } } }] }]
 * quantizePosition 为坐标量化位数，0 表示保留浮点坐标（节点不带解量化变换）。
 */
export async function writeGlb(path, meshes, { quantizePosition = 14, extras } = {}) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.ERROR));
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  if (extras) scene.setExtras(extras);
  const materials = new Map();
  const materialOf = (name) => {
    if (!materials.has(name)) materials.set(name, doc.createMaterial(name));
    return materials.get(name);
  };

  for (const { name, primitives } of meshes) {
    const mesh = doc.createMesh(name);
    for (const { material, indices, attributes } of primitives) {
      const vertexCount = attributes.POSITION.array.length / 3;
      const compactIndices = vertexCount <= 65535 ? Uint16Array.from(indices) : indices;
      const primitive = doc.createPrimitive().setIndices(doc.createAccessor().setArray(compactIndices).setBuffer(buffer));
      if (material) primitive.setMaterial(materialOf(material));
      for (const [semantic, { array, size, normalized = false }] of Object.entries(attributes)) {
        primitive.setAttribute(
          semantic,
          doc.createAccessor().setType(TYPES[size]).setArray(array).setNormalized(normalized).setBuffer(buffer),
        );
      }
      mesh.addPrimitive(primitive);
    }
    scene.addChild(doc.createNode(name).setMesh(mesh));
  }

  const pattern = quantizePosition ? /.*/ : /^(?!POSITION)/;
  await doc.transform(quantize({ pattern, quantizePosition: quantizePosition || 14, quantizeNormal: 8, quantizeTexcoord: 14 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await mkdir(dirname(path), { recursive: true });
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  await io.write(path, doc);
}
