const WINDOW = 1.5;          // 统计窗口（秒）
const PATIENCE = 3;          // 连续吃力多少个窗口后降级
const REST = 8;              // 连续宽裕多少个窗口后升级，每升一次加倍，以免往复
const RELIEF = 0.62;         // 帧时低于预算的此比例视为宽裕，升一级后仍有余量
const STEPS = [1, 0.85, 0.72, 0.6, 0.5];

/** 动态分辨率：帧率持续低于 fps 时逐级降低内部渲染分辨率，长久宽裕时逐级恢复。 */
export class Governor {
  constructor(fps, apply) {
    this.budget = 1 / fps;
    this.apply = apply;
    this.enabled = true;
    this.level = 0;
    this.strain = 0;
    this.ease = 0;
    this.rest = REST;
    this.time = 0;
    this.frames = 0;
  }

  sample(delta) {
    this.time += delta;
    this.frames++;
    if (this.time < WINDOW) return;
    const load = this.time / this.frames / this.budget;
    this.strain = load > 1 ? this.strain + 1 : 0;
    this.ease = load < RELIEF ? this.ease + 1 : 0;
    this.time = 0;
    this.frames = 0;
    if (!this.enabled) return;
    if (this.strain >= PATIENCE) this.shift(1);
    else if (this.ease >= this.rest && this.shift(-1)) this.rest *= 2;
  }

  /** 升降若干级，已到尽头则不动；返回是否有变。 */
  shift(steps) {
    const level = this.level + steps;
    this.strain = 0;
    this.ease = 0;
    if (!(level in STEPS)) return false;
    this.level = level;
    this.apply(STEPS[level]);
    return true;
  }
}
