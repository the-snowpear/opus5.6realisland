import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, Vector4 } from 'three';
import { SPINE, SPINE_DEFINES, SWIM, VOYAGE } from '../config/kun.js';
import { KUN_RIDE, KUN_SEAT } from '../config/rides.js';
import { Stardust } from '../effects/Stardust.js';
import { createDepthMaterial, createMirrorMaterial, createSurfaceMaterial } from '../render/materials.js';
import { globals } from '../render/globals.js';
import fragmentShader from '../shaders/kun.frag.glsl?raw';
import vertexShader from '../shaders/kun.vert.glsl?raw';
import { Rider } from './Rider.js';
import { createWaterMaterial } from './Waterfalls.js';

const REACH = { body: [420, 1300], fins: [560], garden: [90, 280, 620], structures: [320] };  // 各级细节的切换距离
const SHADOW_LEVEL = 1;
const WING = 66;            // 探测两侧空隙的横距（米）
const CLEAR = [14, 50];     // 空隙窄于前者则收拢翼鳍，宽于后者则尽展
const EASE = 6;             // 舒展程度沿航线平滑的站数
const BANK = 60;            // 转弯时侧倾的剧烈程度（米）
const ABOARD = { ABOARD: 1, ...SPINE_DEFINES };
const UP = new Vector3(0, 1, 0);
const HEART = new Vector3(0, 0, 10);   // 鲲身的参照点
/** 以参照点为原点的鲲身坐标 → 包围椭球的单位球坐标，含峰林、翼鳍与尾幅。 */
const ENVELOPE = new Matrix4().makeScale(1 / 105, 1 / 62, 1 / 150).multiply(new Matrix4().makeTranslation(0, -10, 55));
const ENVELOPE_HEIGHT = 62 * SPINE.scale;

const [before, after, here] = [new Vector3(), new Vector3(), new Vector3()];
const [side, lift, forward] = [new Vector3(), new Vector3(), new Vector3()];
const [middle, heading] = [new Vector4(), new Vector4()];
const nodes = Array.from({ length: 4 }, () => new Vector4());

/** 鲲：载着一片峰林环岛巡游，身躯沿航线蜿蜒，草木亭台随之起伏。 */
export class Kun {
  /** clearance(point) 为到岩体的距离；plants、architecture 提供背上草木与亭台的网格。 */
  constructor(gltf, { flora, structures }, { route, clearance, maps, plants, architecture, sky }) {
    this.route = route;
    this.spread = { value: 1 };
    this.posture = this.surveyRoute(clearance);
    this.center = new Vector3();
    this.pose = new Matrix4();
    this.previousPose = new Matrix4();
    this.group = new Group();
    this.mirrorGroup = new Group();
    this.effects = new Group();
    this.shadowGroups = { roamer: new Group() };
    this.ladders = [];

    const uniforms = { uAlbedoMaps: { value: maps.albedo }, uNormalMaps: { value: maps.normal }, uSpread: this.spread };
    const geometries = Object.fromEntries(gltf.scene.children.map(({ name, geometry }) => [name, geometry]));
    for (const [part, extra] of [['body', {}], ['fins', { FIN: 1 }]]) {
      const defines = { ...SPINE_DEFINES, ...extra, BEAT: ((Math.PI * 2) / SWIM.beat).toFixed(5) };
      const levels = [0, 1, 2].map((level) => geometries[`${part}_lod${level}`]).filter(Boolean);
      const material = createSurfaceMaterial({ vertexShader, fragmentShader, uniforms, defines });
      this.addLadder(levels.map((geometry) => this.still(new Mesh(geometry, material))), REACH[part]);
      this.shadowGroups.roamer.add(this.still(new Mesh(levels[SHADOW_LEVEL], createDepthMaterial({ vertexShader, uniforms, defines }))));
      this.mirrorGroup.add(this.still(new Mesh(levels.at(-1), createMirrorMaterial(material))));
    }
    const grove = plants.createGrove(flora, ABOARD);
    this.addLadder(grove.levels, REACH.garden);
    this.shadowGroups.roamer.add(grove.shadow);
    this.addLadder([0, 1].map((level) => this.furnish(structures, architecture, level)), REACH.structures);
    this.group.add(...this.ladders.flatMap(({ levels }) => levels));

    const water = createWaterMaterial(sky, ABOARD);
    const falls = Object.entries(geometries).filter(([name]) => name.startsWith('fall_'));
    this.stardust = new Stardust(route);
    this.effects.add(...falls.map(([, geometry]) => this.still(new Mesh(geometry, water))), this.stardust.mesh);

    const seat = new Vector3(...KUN_SEAT.seat);
    const stand = new Matrix4();
    /** 镜头随行之处：身后与背上。 */
    this.riders = [
      new Rider({ ...KUN_RIDE, route, speed: VOYAGE.speed, offset: VOYAGE.start }),
      Object.assign(new Rider({ ...KUN_SEAT, speed: VOYAGE.speed }), {
        frame: (time, { position, forward: ahead, pull }) => {
          this.poseAt(seat, time, stand);
          position.setFromMatrixPosition(stand);
          ahead.setFromMatrixColumn(stand, 2).normalize();
          pull.setScalar(0);
        },
      }),
    ];
  }

  still(object) {
    object.frustumCulled = false;
    object.matrixAutoUpdate = false;
    return object;
  }

  addLadder(levels, reach) {
    this.ladders.push({ levels, reach });
  }

  /** 亭台人物：构件库网格 × 鲲身坐标中的落位。 */
  furnish(structures, architecture, level) {
    const material = architecture.createVariant(ABOARD);
    const group = new Group();
    for (const [name, placements] of Object.entries(structures)) {
      const levels = architecture.library.get(name);
      const { geometry, matrix } = levels[Math.min(level, levels.length - 1)];
      const mesh = this.still(new InstancedMesh(geometry, material, placements.length));
      placements.forEach(([x, y, z, qx, qy, qz, qw, s], i) =>
        mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(x, y, z), new Quaternion(qx, qy, qz, qw), new Vector3(s, s, s)).multiply(matrix)));
      group.add(mesh);
    }
    return group;
  }

  /** 沿航线预先测得两侧空隙，得出每一站翼鳍的舒展程度。 */
  surveyRoute(clearance) {
    const { route } = this;
    const raw = Array.from({ length: route.count }, (_, i) => {
      this.headingAt(i * route.step, 10);
      const level = new Vector3(after.z - before.z, 0, before.x - after.x).normalize();
      const gap = Math.min(...[-1, 1].map((k) => clearance(here.clone().addScaledVector(level, k * WING))));
      const t = Math.min(1, Math.max(0, (gap - CLEAR[0]) / (CLEAR[1] - CLEAR[0])));
      return t * t * (3 - 2 * t);
    });
    return raw.map((_, i) => {
      let sum = 0;
      for (let k = -EASE; k <= EASE; k++) sum += raw[(i + k + route.count) % route.count];
      return sum / (2 * EASE + 1);
    });
  }

  headingAt(distance, probe) {
    this.route.at(distance, here);
    this.route.at(distance - probe, before);
    this.route.at(distance + probe, after);
  }

  /** 沿程 distance 处的侧倾：按前后两段航向的夹角，内侧下压。 */
  bankAt(distance) {
    this.headingAt(distance, 40);
    const turn = (after.x - here.x) * (here.z - before.z) - (after.z - here.z) * (here.x - before.x);
    return Math.max(-0.5, Math.min(0.5, (-turn / 1600 / 40) * BANK));
  }

  /** 脊柱第 i 个控制点：循航线而行，随摆尾起伏，w 为侧倾。 */
  nodeAt(i, time, out) {
    const lag = i * SPINE.step;
    const bank = this.bankAt(VOYAGE.start + time * VOYAGE.speed + (SPINE.front - lag) * SPINE.scale);
    const reach = lag / (SPINE.nodes * SPINE.step);
    const heave = (SWIM.heave[0] + SWIM.heave[1] * reach * reach) * Math.sin(Math.PI * 2 * (time / SWIM.beat - lag / SWIM.wave));
    return out.set(here.x, here.y + heave, here.z, bank);
  }

  /** 鲲身局部坐标 local 处的位姿，与着色器中的 board 一致。 */
  poseAt(local, time, out) {
    const s = (SPINE.front - local.z) / SPINE.step;
    const i = Math.floor(s);
    const t = s - i;
    const r = 1 - t;
    nodes.forEach((node, k) => this.nodeAt(i - 1 + k, time, node));
    const blend = (target, weights) => weights.reduce((sum, w, k) => sum.addScaledVector(nodes[k], w), target.set(0, 0, 0, 0));
    blend(middle, [r ** 3, 3 * t ** 3 - 6 * t * t + 4, 3 * r ** 3 - 6 * r * r + 4, t ** 3].map((w) => w / 6));
    blend(heading, [r * r, 4 * t - 3 * t * t, 3 * r * r - 4 * r, -t * t]);
    forward.copy(heading).normalize();
    const level = side.crossVectors(UP, forward).normalize().clone();
    side.multiplyScalar(Math.cos(middle.w)).addScaledVector(lift.crossVectors(forward, level), Math.sin(middle.w));
    lift.crossVectors(forward, side);
    return out.makeBasis(side, lift, forward).scale(here.setScalar(SPINE.scale))
      .setPosition(here.copy(middle).addScaledVector(side, local.x * SPINE.scale).addScaledVector(lift, local.y * SPINE.scale));
  }

  /** 某点到鲲身包围椭球的约略距离（米）。 */
  clearance(point) {
    return Math.max(0, here.copy(point).applyMatrix4(globals.uCarrier.value).length() - 1) * ENVELOPE_HEIGHT;
  }

  update(time, eye, detail) {
    const { route, posture } = this;
    globals.uSpine.value.forEach((node, i) => this.nodeAt(i, time, node));
    this.previousPose.copy(this.pose);
    this.poseAt(HEART, time, this.pose);
    this.center.setFromMatrixPosition(this.pose);
    const inverse = this.pose.clone().invert();
    globals.uCarrier.value.multiplyMatrices(ENVELOPE, inverse);
    globals.uCarrierDrift.value.multiplyMatrices(this.previousPose, inverse);

    const distance = VOYAGE.start + time * VOYAGE.speed;
    const station = (((distance / route.step) % route.count) + route.count) % route.count;
    const i = Math.floor(station);
    this.spread.value = posture[i] + (posture[(i + 1) % route.count] - posture[i]) * (station - i);
    this.stardust.update(distance);

    const gap = Math.max(0, this.center.distanceTo(eye) - 80) / detail;
    for (const { levels, reach } of this.ladders) {
      const wanted = reach.findIndex((limit) => gap < limit);
      const level = Math.min(wanted < 0 ? reach.length : wanted, levels.length - 1);
      levels.forEach((object, k) => (object.visible = k === level));
    }
  }
}
