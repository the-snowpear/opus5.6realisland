const STAGES = [[0, '拓山石'], [0.3, '引沧海'], [0.5, '起楼台'], [0.7, '植松竹'], [0.86, '布云气'], [1, '山门已开']];

/** 载入画面：进度沿玉玦环行，缺口恰与天上石环同向。 */
export class LoadingScreen {
  constructor(root) {
    this.root = root;
    this.ring = root.querySelector('.jue-progress');
    this.status = root.querySelector('.loading-status');
    this.button = root.querySelector('.loading-enter');
    this.notice = root.querySelector('.loading-notice');
    root.addEventListener('transitionend', ({ target }) => {
      if (target === root && root.dataset.state === 'leaving') root.hidden = true;
    });
    this.progress(0);
  }

  progress(value) {
    const [, label] = STAGES.findLast(([at]) => value >= at);
    this.ring.style.strokeDashoffset = 1 - value;
    this.status.textContent = value < 1 ? `${label} ${Math.round(value * 100)}` : label;
  }

  /** 载入完毕，等候访客入山；returning 者径直放行。notice 为入山前的提示。 */
  async ready({ returning, notice = '' }) {
    this.progress(1);
    if (!returning) {
      this.notice.textContent = notice;
      this.root.dataset.state = 'ready';
      this.button.disabled = false;
      this.button.focus({ preventScroll: true });
      await new Promise((resolve) => this.button.addEventListener('click', resolve, { once: true }));
    }
    this.root.dataset.state = 'leaving';
  }

  fail(message) {
    this.root.hidden = false;
    this.root.dataset.state = 'failed';
    this.status.textContent = message;
  }
}
