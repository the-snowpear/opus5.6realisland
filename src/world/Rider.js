/**
 * 可供镜头随行者：循航线而行，back、above 为机位的后距与高差，ahead 为注视点的前距（米），yaw、pitch 为视线的侧偏与俯角（弧度）。
 * name 与 note 为随行时的题记。
 */
export class Rider {
  constructor({ id, name, note, route, speed, offset, back = 13, above = 3.6, ahead = 16, yaw = 0, pitch = 0 }) {
    Object.assign(this, { id, name, note, route, speed, offset, back, above, ahead, yaw, pitch });
  }

  /** time 时刻的 { position, forward, pull }，写入 out。 */
  frame(time, out) {
    this.route.frame(this.offset + time * this.speed, this.speed, out);
  }
}