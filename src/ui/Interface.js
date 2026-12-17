import { INTEGRATED_NOTICE, QUALITY } from '../config/quality.js';
import { TIMES } from '../config/times.js';
import { h, icon } from './dom.js';

const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
const MODES = {
  orbit: { label: '环览', hint: TOUCH ? '单指旋转 · 双指平移缩放 · 双击趋近' : '拖动旋转 · 右键平移 · 滚轮缩放 · 双击趋近' },
  ...(!TOUCH && { flight: { label: '御剑', hint: 'W A S D 飞行 · Q E 升降 · Shift 疾行 · 拖动转向 · 滚轮调速' } }),
  escort: { label: '随行', hint: '随鲲遨游，随弟子御剑 · 拖动环顾 · 再按换乘' },
  tour: { label: '巡游', hint: '画境巡游 · 触碰画面即止' },
};
const KEYS = { '1 – 4': '更换时辰', F: '御剑', G: '随行，再按换乘', T: '巡游', M: '地名标注', H: '隐去界面', Esc: '回到环览' };
const IDLE = 6000;          // 静置多久后隐去界面（毫秒）
const CAPTION = 9000;
const HINT = 7000;

const wait = (timer, action, delay) => {
  clearTimeout(timer);
  return setTimeout(action, delay);
};

/**
 * 界面：左上题签、右上行旅方式、右侧时辰、底部览胜简册与题记。
 * sights 为览胜条目 [{ id, name }]；actions 由外部提供：visit、mode、time、markers、sound、quality、governor、fullscreen。
 */
export class Interface {
  constructor(root, actions, { sights, qualityLevel, device, preferences }) {
    this.root = root;
    this.actions = actions;
    this.slips = new Map();
    this.hours = new Map();
    this.modes = new Map();

    this.caption = h('section', { class: 'caption', 'aria-live': 'polite' });
    this.hint = h('p', { class: 'hint' });
    this.panel = this.createPanel(qualityLevel, device, preferences);
    root.append(
      h('div', { class: 'veil' }),
      h('header', { class: 'brand' }, h('i', { class: 'seal' }, '天玦'), h('h1', {}, '沧溟天玦')),
      this.createModes(preferences),
      this.createHours(),
      this.caption,
      this.hint,
      this.createSlips(sights),
      this.panel,
    );
    for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) window.addEventListener(type, this.wake, { passive: true });
    // 指针点过的按钮随即失焦，免得回车、空格再次触发；键盘触发时 detail 为 0，保留焦点
    root.addEventListener('click', ({ detail }) => detail && document.activeElement.blur());
  }

  button(name, label, onclick, props = {}) {
    return h('button', { type: 'button', title: label, 'aria-label': label, onclick, ...props }, icon(name));
  }

  createModes(preferences) {
    const modes = Object.entries(MODES).map(([id, { label }]) => {
      const node = h('button', { type: 'button', class: 'mode', onclick: () => this.actions.mode(id) }, icon(id), h('span', {}, label));
      this.modes.set(id, node);
      return node;
    });
    this.markersToggle = this.button('markers', '地名标注', () => this.actions.markers(), { 'aria-pressed': String(preferences.markers) });
    this.soundToggle = this.button('mute', '山水之声', () => this.actions.sound());
    return h(
      'nav', { class: 'toolbar', 'aria-label': '行旅方式' },
      h('div', { class: 'modes' }, ...modes),
      h('div', { class: 'tools' },
        this.markersToggle,
        this.soundToggle,
        this.button('settings', '画质与按键', () => (this.panel.hidden = !this.panel.hidden)),
        this.button('fullscreen', '全屏', () => this.actions.fullscreen())),
    );
  }

  createHours() {
    const buttons = Object.entries(TIMES).map(([id, { label, hint }]) => {
      const node = h('button', { type: 'button', class: 'hour', title: hint, onclick: () => this.actions.time(id) }, icon(id), h('span', {}, label));
      this.hours.set(id, node);
      return node;
    });
    return h('nav', { class: 'hours', 'aria-label': '时辰' }, ...buttons);
  }

  createSlips(sights) {
    const buttons = sights.map((sight) => {
      const node = h('button', { type: 'button', class: 'slip', onclick: () => this.actions.visit(sight) }, h('span', {}, sight.name));
      this.slips.set(sight.id, node);
      return node;
    });
    return h('nav', { class: 'slips', 'aria-label': '览胜' }, ...buttons);
  }

  createPanel(level, { gpu, integrated }, preferences) {
    const choices = Object.entries(QUALITY).map(([id, { label, note }]) =>
      h('button', { type: 'button', class: 'choice', 'aria-pressed': String(id === level), onclick: () => this.actions.quality(id) }, h('b', {}, label), h('small', {}, note)));
    const governor = h('input', { type: 'checkbox', checked: preferences.governor, onchange: (e) => this.actions.governor(e.target.checked) });
    return h(
      'aside', { class: 'panel', hidden: true, 'aria-label': '画质与按键' },
      h('h2', {}, '画质'),
      h('div', { class: 'choices' }, ...choices),
      h('label', {}, governor, '依帧率自动调节分辨率'),
      h('p', { class: 'gpu' }, `显卡：${gpu.match(/ANGLE \([^,]+, ([^,(]+)/)?.[1].trim() ?? (gpu || '未知')}`),
      integrated ? h('p', { class: 'notice' }, INTEGRATED_NOTICE) : null,
      ...(TOUCH ? [] : [h('h2', {}, '按键'), h('dl', {}, ...Object.entries(KEYS).flatMap(([key, effect]) => [h('dt', {}, key), h('dd', {}, effect)]))]),
    );
  }

  wake = () => {
    this.root.dataset.idle = 'false';
    this.idleTimer = wait(this.idleTimer, () => {
      if (this.panel.hidden) this.root.dataset.idle = 'true';
    }, IDLE);
  };

  setMode(mode) {
    for (const [id, node] of this.modes) node.setAttribute('aria-pressed', String(id === mode));
    this.root.dataset.mode = mode;
    this.say(MODES[mode].hint);
  }

  setTime(time) {
    for (const [id, node] of this.hours) node.setAttribute('aria-pressed', String(id === time));
  }

  setMarkers(on) {
    this.markersToggle.setAttribute('aria-pressed', String(on));
  }

  setSound(on) {
    this.soundToggle.setAttribute('aria-pressed', String(on));
    this.soundToggle.replaceChildren(icon(on ? 'sound' : 'mute'));
  }

  /** 完全隐去界面，只余山水。 */
  toggleHushed() {
    this.root.dataset.hushed = String(this.root.dataset.hushed !== 'true');
  }

  say(text) {
    this.hint.textContent = text;
    this.hint.dataset.visible = 'true';
    this.hintTimer = wait(this.hintTimer, () => (this.hint.dataset.visible = 'false'), HINT);
  }

  /** 抵达一处：题名竖写，旁注小字。 */
  arrive({ id, name, note }) {
    for (const [key, node] of this.slips) {
      const current = key === id;
      node.setAttribute('aria-current', String(current));
      if (current) node.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    this.caption.replaceChildren(h('h2', {}, name), h('p', {}, note));
    this.caption.dataset.visible = 'true';
    this.captionTimer = wait(this.captionTimer, () => this.depart(), CAPTION);
  }

  depart() {
    this.caption.dataset.visible = 'false';
  }
}
