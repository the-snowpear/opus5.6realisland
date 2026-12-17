import { Vector3 } from 'three';
import { Soundscape } from '../audio/Soundscape.js';
import { Director } from '../camera/Director.js';
import { Gestures } from '../camera/Gestures.js';
import { Picker } from '../camera/Picker.js';
import { INTEGRATED_NOTICE } from '../config/quality.js';
import { VIEWPOINTS } from '../config/viewpoints.js';
import { globals } from '../render/globals.js';
import { Interface } from '../ui/Interface.js';
import { Markers } from '../ui/Markers.js';
import { App } from './App.js';
import { Governor } from './Governor.js';
import { leaveBookmark, loadPreferences, savePreference, takeBookmark } from './preferences.js';

const OPENING = { position: [-600, 30, 1560], target: [0, 236, 0], fov: 30 };
const OPENING_SECONDS = 8.5;
const HOURS = ['dawn', 'noon', 'dusk', 'night'];
const BELL_TOWER = new Vector3(...VIEWPOINTS.find(({ id }) => id === 'bell').target);
const MAX_STEP = 0.05;

/** 游历：把场景、镜头、界面与声音串成完整体验。 */
export class Experience {
  constructor(canvas, loading) {
    this.canvas = canvas;
    this.loading = loading;
    this.preferences = loadPreferences();
    this.app = new App(canvas, { quality: this.preferences.quality });
  }

  async start() {
    const { app, loading, preferences } = this;
    await app.load((value) => loading.progress(value));
    this.resize();
    window.addEventListener('resize', this.resize);
    this.canvas.addEventListener('webglcontextlost', () => loading.fail('显卡连接中断，请刷新页面继续游历。'));

    this.picker = new Picker(app.renderer, app.pipeline, app.camera);
    this.director = new Director({ camera: app.camera, obstacles: app.obstacles, riders: [...app.kun.riders, ...app.life.riders], stage: app });
    this.governor = new Governor(app.quality.fps, (scale) => app.setRenderScale(scale));
    this.governor.enabled = preferences.governor;
    this.createInterface();

    const bookmark = takeBookmark();
    if (bookmark && bookmark.time !== app.time) await app.setTime(bookmark.time);
    this.director.place(bookmark?.view ?? OPENING);
    this.director.update(0);
    await app.warmUp();
    await loading.ready({ returning: Boolean(bookmark), notice: app.device.integrated ? INTEGRATED_NOTICE : '' });
    this.enter(!bookmark);
  }

  /** 入山：初来者自远海一路飞抵岛前。 */
  enter(arriving) {
    this.gestures = new Gestures(this.canvas, this.createHandlers());
    this.interface.root.hidden = false;
    this.interface.setMode(this.director.mode);
    this.interface.setTime(this.app.time);
    this.interface.wake();
    if (this.preferences.sound) this.setSound(true);
    if (arriving) this.director.visit(VIEWPOINTS[0], { duration: OPENING_SECONDS });
    requestAnimationFrame((now) => {
      this.last = now;
      this.tick(now);
    });
  }

  createInterface() {
    const { app, director, preferences } = this;
    const [hero, ...others] = VIEWPOINTS;
    /** 前往观景点或登上随行者；观景点另有最宜的时辰时随之切换。 */
    const visit = (sight) => {
      if (sight.time) this.setTime(sight.time);
      return app.kun.riders.includes(sight) ? director.ride(sight) : director.visit(sight);
    };
    this.interface = new Interface(document.querySelector('#interface'), {
      visit,
      mode: (mode) => this.chooseMode(mode),
      time: (id) => this.setTime(id),
      markers: () => this.setMarkers(!preferences.markers),
      sound: () => this.setSound(!this.soundOn),
      quality: (level) => this.setQuality(level),
      governor: (enabled) => {
        this.governor.enabled = enabled;
        savePreference('governor', enabled);
      },
      fullscreen: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
    }, { sights: [hero, ...app.kun.riders, ...others], qualityLevel: app.qualityLevel, device: app.device, preferences });
    this.markers = new Markers([
      { name: '鲲', anchor: app.kun.center, select: () => visit(app.kun.riders[0]) },
      ...VIEWPOINTS.filter(({ mark }) => mark !== false).map((viewpoint) => ({ name: viewpoint.name, anchor: new Vector3(...viewpoint.target), select: () => visit(viewpoint) })),
    ], app.volumes);
    this.markers.enabled = preferences.markers;
    this.interface.root.prepend(this.markers.root);

    director.addEventListener('mode', ({ detail }) => this.interface.setMode(detail));
    director.addEventListener('depart', () => this.interface.depart());
    director.addEventListener('arrive', ({ detail }) => {
      this.interface.arrive(detail);
      this.interface.setTime(app.time);
    });
  }

  createHandlers() {
    const { director, picker } = this;
    return {
      begin: () => director.interrupt(),
      rotate: (dx, dy) => director.rig.rotate?.(dx, dy),
      pan: (dx, dy) => director.rig.pan?.(dx, dy, window.innerHeight),
      zoom: async (factor, cursor) => director.rig.zoom?.(factor, await picker.aim(cursor)),
      point: async (cursor) => {
        const anchor = await picker.aim(cursor);
        if (anchor) director.rig.approach?.(anchor);
      },
      key: (e) => this.onKey(e),
    };
  }

  onKey({ code, repeat }) {
    if (repeat) return;
    const hour = HOURS[['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code)];
    if (hour) this.setTime(hour);
    else if (code === 'KeyF') this.chooseMode('flight');
    else if (code === 'KeyG') this.chooseMode('escort');
    else if (code === 'KeyT') this.chooseMode('tour');
    else if (code === 'KeyM') this.setMarkers(!this.preferences.markers);
    else if (code === 'KeyH') this.interface.toggleHushed();
    else if (code === 'Escape' && this.director.mode !== 'orbit') this.director.setMode('orbit');
  }

  /** 再次选择御剑或巡游即退出；再次选择随行则换乘。 */
  chooseMode(mode) {
    const leaving = mode === this.director.mode && mode !== 'escort';
    this.director.setMode(leaving ? 'orbit' : mode);
  }

  setTime(id) {
    this.interface.setTime(id);
    this.app.transition(() => (id === this.app.time ? null : this.app.setTime(id)));
  }

  setQuality(level) {
    const { position, target, fov } = this.director.pose;
    savePreference('quality', level);
    leaveBookmark({ time: this.app.time, view: { position: position.toArray(), target: target.toArray(), fov } });
    location.replace(location.pathname);
  }

  setMarkers(on) {
    this.preferences.markers = on;
    this.markers.enabled = on;
    this.interface.setMarkers(on);
    savePreference('markers', on);
  }

  setSound(on) {
    this.soundscape ??= new Soundscape();
    this.soundscape.enabled = on;
    this.soundOn = on;
    this.interface.setSound(on);
    savePreference('sound', on);
  }

  resize = () => this.app.resize(window.innerWidth, window.innerHeight);

  tick = (now) => {
    requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    const delta = Math.min(MAX_STEP, elapsed);
    const { app, director } = this;
    if (!app.held) this.governor.sample(elapsed);
    director.update(delta, this.gestures.keys, globals.uTime.value + delta);
    app.target.copy(director.pose.target);
    app.frame(delta);
    this.markers.update(app.camera, director.guided);
    if (this.soundOn) this.listen(delta);
  };

  /** 依机位调校环境声。 */
  listen(delta) {
    const { position } = this.app.camera;
    this.heard ??= position.clone();
    const speed = position.distanceTo(this.heard) / Math.max(delta, 1e-3);
    this.heard.copy(position);
    this.soundscape.update({
      height: position.y,
      waterfall: this.app.waterfalls.distanceTo(position),
      bell: position.distanceTo(BELL_TOWER),
      kun: position.distanceTo(this.app.kun.center),
      speed,
    });
  }
}
