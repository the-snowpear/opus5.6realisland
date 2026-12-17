import { NoToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LAYER_NAMES } from '../config/architecture-layers.js';
import { FOLIAGE_NAMES } from '../config/foliage-layers.js';
import { VOYAGE } from '../config/kun.js';
import { QUALITY, suggestQuality } from '../config/quality.js';
import { TIMES } from '../config/times.js';
import { Lanterns } from '../effects/Lanterns.js';
import { Petals } from '../effects/Petals.js';
import { Rainbow } from '../effects/Rainbow.js';
import { RiverLanterns } from '../effects/RiverLanterns.js';
import { COMPENSATION, Pipeline } from '../render/Pipeline.js';
import { PlanarMirror } from '../render/PlanarMirror.js';
import { Sky } from '../render/Sky.js';
import { SunShadow } from '../render/SunShadow.js';
import { TextureLibrary } from '../render/TextureLibrary.js';
import { globals } from '../render/globals.js';
import { shadingDefines } from '../render/materials.js';
import { Architecture } from '../world/Architecture.js';
import { setCullingCamera } from '../world/culling.js';
import { Flora } from '../world/Flora.js';
import { Kun } from '../world/Kun.js';
import { loadInscriptions } from '../world/inscriptions.js';
import { Life } from '../world/Life.js';
import { Obstacles } from '../world/Obstacles.js';
import { Ocean } from '../world/Ocean.js';
import { TERRAIN_LAYERS, Terrain } from '../world/Terrain.js';
import { WorldVolumes } from '../world/volumes.js';
import { Waterfalls } from '../world/Waterfalls.js';

const ASSETS = `${import.meta.env.BASE_URL}assets/`;
const REFERENCE_TAN = Math.tan((38 * Math.PI) / 360);  // 细节切换距离以 38° 视角为准
const DISSOLVE = 1.7;                                  // 水墨转场时长（秒）
const WARM_UP_FRAMES = 6;

/** 并行载入 tasks: { 名称: [体量, Promise] }，按体量占比汇报进度。 */
async function gather(tasks, report) {
  const total = Object.values(tasks).reduce((sum, [weight]) => sum + weight, 0);
  let done = 0;
  const entries = Object.entries(tasks).map(async ([name, [weight, promise]]) => {
    const value = await promise;
    done += weight;
    report(done / total);
    return [name, value];
  });
  return Object.fromEntries(await Promise.all(entries));
}

/** 场景本体：载入资源、组织世界与渲染管线，逐帧绘制；镜头由外部驱动。 */
export class App {
  constructor(canvas, { quality } = {}) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = NoToneMapping;
    this.device = suggestQuality(this.renderer);
    this.qualityLevel = quality in QUALITY ? quality : this.device.level;
    this.quality = QUALITY[this.qualityLevel];
    Object.assign(shadingDefines, this.quality.defines);

    this.camera = new PerspectiveCamera(35, 1, 1, 55000);
    this.target = new Vector3();   // 注视点，近景阴影据此落位
    this.focus = new Vector3();
    this.opaque = new Scene();
    this.water = new Scene();
    this.effects = new Scene();
    this.reflected = new Scene();
    this.dissolve = 0;
    this.held = false;
    this.transitions = Promise.resolve();
    this.renderScale = 1;
  }

  async load(onProgress = () => {}) {
    const { renderer, quality } = this;
    const textures = new TextureLibrary(renderer, { size: quality.textureSize, anisotropy: quality.anisotropy });
    const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const model = (name) => gltf.loadAsync(`${ASSETS}models/${name}.glb`);
    const json = (name) => fetch(`${ASSETS}models/${name}.json`).then((r) => r.json());
    const floats = (name) => fetch(`${ASSETS}models/${name}.bin`).then((r) => r.arrayBuffer()).then((buffer) => new Float32Array(buffer));
    const assets = await gather({
      volumes: [4, WorldVolumes.load(`${ASSETS}volumes/`)],
      terrain: [70, model('terrain')],
      terrainMaps: [12, textures.loadMaterials(TERRAIN_LAYERS)],
      inscriptions: [1, loadInscriptions(textures)],
      waterfalls: [1, model('waterfalls')],
      sprays: [1, json('sprays')],
      buildings: [42, model('architecture')],
      craftMaps: [10, textures.loadMaterials(LAYER_NAMES, quality.textureSize / 2)],
      settlement: [1, json('settlement')],
      life: [1, json('life')],
      plants: [2, model('flora')],
      grove: [1, json('flora')],
      placements: [2, floats('flora')],
      foliageMaps: [10, textures.loadMaterials(FOLIAGE_NAMES, 1024)],
      kun: [4, model('kun')],
      kunLoad: [1, json('kun')],
    }, (value) => onProgress(value * 0.85));

    this.volumes = assets.volumes;
    this.obstacles = new Obstacles(assets.volumes, assets.settlement);
    this.sky = new Sky(renderer, quality.clouds);
    this.pipeline = new Pipeline(renderer, { volumetrics: this.sky.clouds, sky: this.sky });
    this.sky.clouds.attachView(this.pipeline.view);
    this.shadow = new SunShadow(renderer, quality.shadow);
    if (quality.mirror) this.mirror = new PlanarMirror(renderer, quality.mirror);
    this.populate(assets);
    await this.setTime('dawn', (value) => onProgress(0.85 + value * 0.14));
  }

  /** 把各部分安放进不透明、水面、特效与倒影四个场景。 */
  populate({ terrain, terrainMaps, inscriptions, waterfalls, sprays, buildings, settlement, craftMaps, life, plants, grove, placements, foliageMaps, kun, kunLoad }) {
    const { quality } = this;
    this.terrain = new Terrain(terrain, terrainMaps, inscriptions, { lodDistances: quality.terrainLod, parallax: quality.parallax });
    this.waterfalls = new Waterfalls(waterfalls, sprays, this.sky.uniforms);
    this.architecture = new Architecture(buildings, settlement, craftMaps);
    this.life = new Life(life, this.architecture);
    this.flora = new Flora(plants, grove, placements, foliageMaps, quality.flora);
    this.petals = new Petals(grove, placements);
    this.kun = new Kun(kun, kunLoad, {
      route: this.life.routes[VOYAGE.route], clearance: (point) => this.volumes.distance(point),
      maps: terrainMaps, plants: this.flora, architecture: this.architecture, sky: this.sky.uniforms,
    });
    this.lanterns = new Lanterns(this.obstacles);
    this.rainbow = new Rainbow();
    this.riverLanterns = new RiverLanterns(this.obstacles);
    this.ocean = new Ocean(this.renderer, this.volumes.coast, this.mirror, quality.sea);
    this.opaque.add(this.terrain.group, this.architecture.group, this.flora.group, this.petals.mesh, this.kun.group);
    this.water.add(this.ocean.mesh);
    this.effects.add(this.waterfalls.group, this.kun.effects, this.life.effects, this.lanterns.mesh, this.riverLanterns.mesh, this.rainbow.mesh);
    this.reflected.add(this.terrain.mirrorGroup, this.architecture.mirrorGroup, this.flora.mirrorGroup, this.kun.mirrorGroup);
    for (const { shadowGroups } of [this.terrain, this.architecture, this.flora, this.kun]) this.shadow.addCasters(shadowGroups);
  }

  async setTime(id, onProgress) {
    const preset = TIMES[id];
    this.time = id;
    await this.sky.apply(preset, onProgress);
    const { grade, passes } = this.pipeline;
    passes.meter.uniforms.uKey.value = preset.key;
    passes.meter.uniforms.uRange.value.y = preset.lift ?? COMPENSATION[1];
    grade.uExposure.value = preset.exposure;
    globals.uGlow.value = preset.glow / preset.exposure;
    globals.uNight.value = preset.night;
    this.lanterns.amount = preset.skyLanterns ?? 0;
    this.rainbow.amount = preset.rainbow ?? 0;
    this.riverLanterns.amount = preset.riverLanterns ?? 0;
    grade.uContrast.value = preset.grade.contrast;
    grade.uSaturation.value = preset.grade.saturation;
    grade.uBloomStrength.value = preset.grade.bloom;
    grade.uVignette.value = preset.grade.vignette;
    grade.uShadowTint.value.fromArray(preset.grade.shadows);
    grade.uHighlightTint.value.fromArray(preset.grade.highlights);
    this.shadow.invalidate();
    this.pipeline.resetHistory = true;
  }

  /** 水墨转场：定格当前画面，完成 change 后洇散为新画面；多次请求依次进行。 */
  transition(change) {
    this.transitions = this.transitions.then(async () => {
      this.pipeline.freeze();
      this.dissolve = 1;
      this.held = true;
      await change();
      this.pipeline.resetHistory = true;
      this.held = false;
    });
    return this.transitions;
  }

  /** 正式呈现前空跑数帧，完成着色器编译与显存上传。 */
  async warmUp() {
    const scenes = [this.opaque, this.water, this.effects, this.reflected];
    this.renderer.setRenderTarget(this.pipeline.scene);
    await Promise.all(scenes.map((scene) => this.renderer.compileAsync(scene, this.camera)));
    for (let i = 0; i < WARM_UP_FRAMES; i++) {
      this.frame(1 / 60);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  /** 世界时钟（秒）：万物的行止、水云的流动皆由此推得。 */
  get clock() {
    return globals.uTime.value;
  }
  set clock(seconds) {
    globals.uTime.value = seconds;
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.size = { width, height };
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality.maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.allocate();
  }

  /** 调整内部渲染分辨率，画布尺寸不变。 */
  setRenderScale(scale) {
    this.renderScale = scale;
    this.allocate();
  }

  allocate() {
    const { width, height } = this.renderer.domElement;
    this.pipeline.renderScale = this.quality.renderScale * this.renderScale;
    this.pipeline.setSize(width, height);
    this.mirror?.setSize(width * this.renderScale, height * this.renderScale);
    this.life.motes.resolution.value.set(this.pipeline.scene.width, this.pipeline.scene.height);
  }

  frame(delta) {
    globals.uTime.value += delta;
    if (this.held) return;   // 转场定格期间画布保持原样
    this.dissolve = Math.max(0, this.dissolve - delta / DISSOLVE);
    this.pipeline.dissolve = this.dissolve;

    const { camera } = this;
    camera.updateMatrixWorld();
    const eye = camera.position;
    const clearance = Math.max(Math.min(this.volumes.distance(eye), this.kun.clearance(eye)), 2);
    camera.near = Math.min(6, Math.max(0.25, clearance * 0.12));

    // 近景阴影级联落在视线前方、离相机不远处
    const reach = Math.min(110, Math.max(20, eye.distanceTo(this.target) * 0.7));
    camera.getWorldDirection(this.focus).multiplyScalar(reach).add(eye);

    camera.updateProjectionMatrix();
    const moved = setCullingCamera(camera);
    // 长焦镜头拉近了景物，细节级别随之推远
    const detail = (this.quality.detail * REFERENCE_TAN) / Math.tan((camera.fov * Math.PI) / 360);
    this.terrain.update(eye, detail);
    this.architecture.update(eye, detail);
    this.life.update(eye, detail, globals.uTime.value);
    this.kun.update(globals.uTime.value, eye, detail);
    if (moved) this.flora.update(eye, detail);
    this.petals.update(eye);
    this.shadow.update(this.focus, this.kun.center, (...view) => this.flora.gatherCasters(...view));
    this.ocean.update(delta, camera, this.reflected);
    this.pipeline.render({ opaque: this.opaque, water: this.water, effects: this.effects }, camera, delta);
  }
}
