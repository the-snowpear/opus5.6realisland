const DOUBLE_TAP = 320;   // 毫秒
const TAP_SLOP = 8;       // 像素
const WHEEL_UNITS = [1, 18, 400];   // deltaMode 0/1/2：像素、行、页

/**
 * 指针、滚轮与键盘：归结为 begin / rotate / pan / zoom / point / key 几种意图，坐标均为画布像素。
 * 单指（左键）旋转，右键或按住 Shift 平移，双指捏合缩放并平移，双击指向一处。
 */
export class Gestures {
  constructor(element, handlers) {
    this.element = element;
    this.handlers = handlers;
    this.pointers = new Map();
    this.keys = new Set();
    this.lastTap = { time: 0, x: 0, y: 0 };

    element.addEventListener('pointerdown', this.onDown);
    element.addEventListener('pointermove', this.onMove);
    for (const type of ['pointerup', 'pointercancel']) element.addEventListener(type, this.onUp);
    element.addEventListener('wheel', this.onWheel, { passive: false });
    element.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      handlers.key(e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  onDown = (e) => {
    this.element.setPointerCapture(e.pointerId);
    const panning = e.button !== 0 || e.shiftKey;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, panning });
    this.handlers.begin();
  };

  onMove = (e) => {
    const pointer = this.pointers.get(e.pointerId);
    if (!pointer) return;
    const before = this.spread();
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    Object.assign(pointer, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) return this.handlers[pointer.panning ? 'pan' : 'rotate'](dx, dy);
    const after = this.spread();
    this.handlers.pan(after.x - before.x, after.y - before.y);
    if (after.size > 0) this.handlers.zoom(before.size / after.size, after);
  };

  onUp = (e) => {
    const pointer = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!pointer || Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) > TAP_SLOP) return;
    const { time, x, y } = this.lastTap;
    const doubled = e.timeStamp - time < DOUBLE_TAP && Math.hypot(e.clientX - x, e.clientY - y) < TAP_SLOP * 3;
    this.lastTap = { time: doubled ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };
    if (doubled) this.handlers.point(this.lastTap);
  };

  onWheel = (e) => {
    e.preventDefault();
    const pinching = e.ctrlKey ? 6 : 1;   // 触控板捏合以 Ctrl+滚轮上报，幅度较小
    const amount = Math.max(-240, Math.min(240, e.deltaY * WHEEL_UNITS[e.deltaMode])) * pinching;
    this.handlers.begin();
    this.handlers.zoom(Math.exp(amount * 0.0013), { x: e.clientX, y: e.clientY });
  };

  /** 双指中点与间距。 */
  spread() {
    const [a, b = a] = [...this.pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.hypot(a.x - b.x, a.y - b.y) };
  }
}
