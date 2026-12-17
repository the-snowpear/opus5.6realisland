/** 程序合成的环境声：海潮、山风、飞瀑、远钟、鲸歌与零落琴音，无需任何音频素材。 */
const PENTATONIC = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21];   // 以 D 为宫的五声音阶（半音）
const ROOT = 146.83;
const BELL = [[1, 1], [2, 0.6], [2.42, 0.45], [2.98, 0.35], [4.21, 0.22], [5.43, 0.14]];   // 钟的泛音 [倍频, 强度]
const BELL_PITCH = 84;
/** 鲸歌的几种句式：每声为音高（赫兹）折线，等分于时长（秒）。 */
const SONGS = [
  [{ glide: [62, 88, 84, 58], span: 5.5 }, { glide: [124, 236, 210, 148], span: 4 }],
  [{ glide: [98, 74, 66], span: 6 }, { glide: [172, 168, 330, 262], span: 3.4 }, { glide: [88, 56], span: 5 }],
  [{ glide: [210, 148, 264, 196], span: 4.6 }, { glide: [70, 92, 62], span: 6.5 }],
];
const VOICE = [[1, 1], [2, 0.42], [3.01, 0.2], [4.02, 0.07]];   // 鲸声的泛音 [倍频, 强度]
const VOLUME = 0.8;
const FADE = 0.6;          // 开关声音的渐变时间常数（秒）

const random = (a, b) => a + Math.random() * (b - a);

/** 折线以余弦过渡为圆滑的曲线，供滑音之用。 */
const smoothCurve = (points, samples = 48) => Array.from({ length: samples }, (_, i) => {
  const s = (i / (samples - 1)) * (points.length - 1);
  const k = Math.min(Math.floor(s), points.length - 2);
  return points[k] + (points[k + 1] - points[k]) * (0.5 - 0.5 * Math.cos((s - k) * Math.PI));
});

export class Soundscape {
  constructor() {
    this.context = new AudioContext();
    this.master = this.gain(0);
    this.master.connect(this.context.destination);
    this.hall = this.createHall();
    this.sea = this.createNoise('lowpass', 520, 0.6);
    this.wind = this.createNoise('bandpass', 340, 0.9);
    this.water = this.createNoise('highpass', 1300, 0.4);
    this.strings = PENTATONIC.map((step) => this.pluck(ROOT * 2 ** (step / 12)));
    this.modulate(this.sea.filter.frequency, 0.09, 190);
    this.modulate(this.wind.filter.frequency, 0.05, 150);
    this.schedule(() => this.phrase(), 5, 14);
    this.schedule(() => this.toll(), 38, 75);
    this.schedule(() => this.sing(), 16, 34);
    document.addEventListener('visibilitychange', this.refresh);
  }

  gain(value) {
    const node = this.context.createGain();
    node.gain.value = value;
    return node;
  }

  /** 循环噪声经滤波后入主线。 */
  createNoise(type, frequency, Q) {
    const { context } = this;
    const buffer = context.createBuffer(1, context.sampleRate * 6, context.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      brown = (brown + 0.04 * random(-1, 1)) / 1.02;
      data[i] = type === 'highpass' ? random(-0.25, 0.25) : brown * 2.4;
    }
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    const filter = new BiquadFilterNode(context, { type, frequency, Q });
    const level = this.gain(0);
    source.connect(filter).connect(level).connect(this.master);
    source.start();
    return { filter, level };
  }

  /** 以极低频振荡调制参数，模拟潮汐与阵风的起伏。 */
  modulate(parameter, frequency, depth) {
    const wave = new OscillatorNode(this.context, { frequency });
    wave.connect(this.gain(depth)).connect(parameter);
    wave.start();
  }

  /** 山谷回响：指数衰减的噪声脉冲响应。 */
  createHall() {
    const { context } = this;
    const buffer = context.createBuffer(2, context.sampleRate * 4.5, context.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] = random(-1, 1) * Math.exp((-i / data.length) * 6.5);
    }
    const convolver = new ConvolverNode(context, { buffer });
    const wet = this.gain(0.5);
    convolver.connect(wet).connect(this.master);
    return convolver;
  }

  /** Karplus-Strong 拨弦，预先渲染成采样。 */
  pluck(frequency) {
    const { context } = this;
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const data = buffer.getChannelData(0);
    const period = Math.round(context.sampleRate / frequency);
    for (let i = 0; i < period; i++) data[i] = random(-1, 1) * Math.sin((i / period) * Math.PI);
    for (let i = period; i < data.length; i++) data[i] = (data[i - period] * 0.6 + data[i - period + 1 < i ? i - period + 1 : i - period] * 0.4) * 0.9965;
    return buffer;
  }

  schedule(action, shortest, longest) {
    const next = () => {
      setTimeout(() => {
        if (this.context.state === 'running') action();
        next();
      }, random(shortest, longest) * 1000);
    };
    next();
  }

  /** 散板琴句：三五个音，起落不定。 */
  phrase() {
    const { context } = this;
    let index = Math.floor(random(2, 7));
    let at = context.currentTime + 0.1;
    for (let i = 0; i < Math.floor(random(3, 7)); i++) {
      index = Math.max(0, Math.min(this.strings.length - 1, index + Math.round(random(-2, 2))));
      const source = new AudioBufferSourceNode(context, { buffer: this.strings[index] });
      const level = this.gain(random(0.05, 0.11));
      source.connect(level);
      level.connect(this.hall);
      level.connect(this.master);
      source.start(at);
      at += random(0.35, 1.5);
    }
  }

  toll() {
    const { context } = this;
    const now = context.currentTime + 0.05;
    for (const [ratio, strength] of BELL) {
      const tone = new OscillatorNode(context, { frequency: BELL_PITCH * ratio });
      const level = this.gain(0);
      level.gain.setValueAtTime(0, now);
      level.gain.linearRampToValueAtTime(strength * 0.16 * this.bellNearness, now + 0.012);
      level.gain.exponentialRampToValueAtTime(1e-4, now + 11 / ratio ** 0.6);
      tone.connect(level).connect(this.hall);
      tone.start(now);
      tone.stop(now + 12);
    }
  }

  /** 鲸歌：悠长的滑音，带着缓慢的颤动，在群山间回响。 */
  sing() {
    const { context } = this;
    let at = context.currentTime + 0.1;
    for (const { glide, span } of SONGS[Math.floor(random(0, SONGS.length))]) {
      const tune = random(0.94, 1.06);
      const breath = this.gain(0);
      const muffle = new BiquadFilterNode(context, { type: 'lowpass', frequency: 300 + 700 * this.kunNearness, Q: 0.7 });
      breath.connect(muffle);
      muffle.connect(this.hall);
      muffle.connect(this.master);
      const loudness = 0.3 * this.kunNearness;
      breath.gain.setValueCurveAtTime([0, 0.5, 1, 0.8, 0.9, 0.55, 0.2, 0].map((v) => v * loudness), at, span);
      const quiver = new OscillatorNode(context, { frequency: random(4.2, 5.6) });
      for (const [ratio, strength] of VOICE) {
        const tone = new OscillatorNode(context, { type: ratio === 1 ? 'triangle' : 'sine' });
        tone.frequency.setValueCurveAtTime(smoothCurve(glide).map((f) => f * ratio * tune), at, span);
        const depth = this.gain(1.6 * ratio);
        quiver.connect(depth).connect(tone.frequency);
        tone.connect(this.gain(strength)).connect(breath);
        tone.start(at);
        tone.stop(at + span);
      }
      quiver.start(at);
      quiver.stop(at + span);
      at += span * random(0.8, 1.05) + random(0.3, 1.2);
    }
  }

  bellNearness = 0.5;
  kunNearness = 0.4;

  set enabled(value) {
    this.wanted = value;
    this.refresh();
  }

  /** 静音或页面隐入后台时渐弱，随后停掉音频线程。 */
  refresh = () => {
    const audible = this.wanted && !document.hidden;
    clearTimeout(this.sleep);
    if (audible) this.context.resume();
    else this.sleep = setTimeout(() => this.context.suspend(), FADE * 5000);
    this.master.gain.setTargetAtTime(audible ? VOLUME : 0, this.context.currentTime, FADE);
  };

  /** 依机位调整各声部：近海闻潮，登高多风，临瀑水声渐盛，钟与鲸歌随远近而异。 */
  update({ height, waterfall, bell, kun, speed }) {
    const now = this.context.currentTime;
    const set = (parameter, value) => parameter.setTargetAtTime(value, now, 0.4);
    set(this.sea.level.gain, 0.5 * Math.exp(-height / 130) + 0.05);
    set(this.wind.level.gain, 0.1 + 0.28 * Math.min(1, height / 420) + Math.min(0.5, speed * 0.006));
    set(this.water.level.gain, 0.4 * Math.exp(-waterfall / 55));
    this.bellNearness = 0.25 + 0.75 * Math.exp(-bell / 260);
    this.kunNearness = 0.16 + 0.84 * Math.exp(-kun / 420);
  }
}
