import { MathUtils, Vector3 } from 'three';
import { SHOT_SECONDS, TOUR } from '../config/tour.js';
import { VIEWPOINTS } from '../config/viewpoints.js';
import { EscortRig } from './EscortRig.js';
import { FlightRig } from './FlightRig.js';
import { Journey } from './Journey.js';
import { OrbitRig } from './OrbitRig.js';
import { Pose, damping } from './Pose.js';

const CLEARANCE = 1.6;
const AT_HAND = 1;   // 已在目的地近旁（米），无须飞渡
const UP = new Vector3(0, 1, 0);

/** 巡游分镜的镜头：绕注视点缓缓移动，前后推拉。 */
class DriftRig {
  film({ position, target, fov }, { sweep, dolly }) {
    Object.assign(this, { offset: position.clone().sub(target), target, fov, sweep: MathUtils.degToRad(sweep), dolly, elapsed: 0 });
  }

  update(delta, pose) {
    this.elapsed += delta;
    const t = Math.min(1, this.elapsed / SHOT_SECONDS);
    pose.target.copy(this.target);
    pose.position.copy(this.offset).applyAxisAngle(UP, this.sweep * (t - 0.5)).multiplyScalar(MathUtils.lerp(...this.dolly, t)).add(this.target);
    pose.fov = this.fov;
    pose.roll = 0;
  }
}

/**
 * 镜头调度：环览（orbit）、御剑（flight）、随行（escort）、巡游（tour）四种模式，
 * 以及往来各景的飞渡。状态变化以事件通知界面：mode、depart、arrive（detail 为景点）。
 */
export class Director extends EventTarget {
  /** riders 为可随行者（见 world/Rider.js）；stage 提供 transition(change) 水墨转场与 setTime(id)。 */
  constructor({ camera, obstacles, riders, stage }) {
    super();
    Object.assign(this, { camera, obstacles, riders, stage });
    this.rigs = { orbit: new OrbitRig(), flight: new FlightRig(obstacles), escort: new EscortRig(), drift: new DriftRig() };
    this.rig = this.rigs.orbit;
    this.pose = new Pose();
    this.nudge = new Vector3();
  }

  /** 镜头是否在自行运动，而非由用户操控。 */
  get guided() {
    return Boolean(this.journey) || this.mode === 'tour' || this.mode === 'escort';
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /** 以指定机位接管镜头。 */
  take(rig) {
    this.rig = rig;
    this.journey = null;
    this.nudge.set(0, 0, 0);
  }

  /** 直接就位于 view，不经飞渡。 */
  place(view) {
    this.pose = new Pose(view);
    this.settle('orbit');
  }

  /** 自当前姿态转入环览或御剑。 */
  settle(mode) {
    this.take(this.rigs[mode]);
    this.rig.adopt(this.pose);
    this.enter(mode);
  }

  enter(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.emit('mode', mode);
  }

  setMode(mode) {
    this.emit('depart');
    if (mode === 'tour') this.startTour();
    else if (mode === 'escort') this.ride(this.riders[(this.riders.indexOf(this.rider) + 1) % this.riders.length]);
    else this.settle(mode);
  }

  /** 飞往观景点，抵达后即可环览。 */
  visit(viewpoint, options) {
    this.settle('orbit');
    this.emit('depart');
    const goal = new Pose(viewpoint);
    if (goal.position.distanceTo(this.pose.position) < AT_HAND) {
      this.place(viewpoint);
      this.emit('arrive', viewpoint);
      return;
    }
    this.journey = new Journey(this.obstacles, this.pose, goal, options);
    this.destination = viewpoint;
  }

  /** 转场至 rider 处随行。 */
  async ride(rider) {
    this.enter('escort');
    this.rider = rider;
    this.emit('depart');
    await this.stage.transition(() => {
      if (this.mode === 'escort' && this.rider === rider) this.escort(rider);
    });
    if (this.mode === 'escort' && this.rider === rider) this.emit('arrive', rider);
  }

  escort(rider) {
    this.rigs.escort.follow(rider);
    this.take(this.rigs.escort);
  }

  startTour() {
    this.shot = -1;
    this.enter('tour');
    this.nextShot();
  }

  async nextShot() {
    this.shot = (this.shot + 1) % TOUR.length;
    this.remaining = Infinity;
    const { place, ride, time, ...motion } = TOUR[this.shot];
    const rider = this.riders.find(({ id }) => id === ride);
    const scene = rider ?? VIEWPOINTS.find(({ id }) => id === place);
    await this.stage.transition(async () => {
      if (this.mode === 'tour' && time) await this.stage.setTime(time);
      if (this.mode !== 'tour') return;
      if (rider) return this.escort(rider);
      this.rigs.drift.film(new Pose(scene), motion);
      this.take(this.rigs.drift);
    });
    if (this.mode !== 'tour') return;
    this.remaining = SHOT_SECONDS;
    this.emit('arrive', scene);
  }

  /** 用户着手操作：飞渡与巡游随即让出控制。 */
  interrupt() {
    if (this.mode === 'tour' || this.journey) this.settle('orbit');
  }

  update(delta, keys, time) {
    const { pose } = this;
    if (this.journey) {
      this.journey.update(delta, pose);
      if (this.journey.finished) {
        this.settle('orbit');
        this.emit('arrive', this.destination);
      }
    } else {
      this.rig.update(delta, pose, keys, time);
      if (this.rig !== this.rigs.flight) this.avoidRock(delta);
    }
    if (this.mode === 'tour' && (this.remaining -= delta) < 0) this.nextShot();
    pose.apply(this.camera);
  }

  /** 机位若落入岩体则平滑推开；飞渡与御剑自有避让。 */
  avoidRock(delta) {
    const { pose, nudge } = this;
    const push = this.obstacles.resolve(pose.position.clone(), CLEARANCE).sub(pose.position);
    nudge.lerp(push, damping(push.lengthSq() > nudge.lengthSq() ? 14 : 4, delta));
    this.obstacles.resolve(pose.position.add(nudge), CLEARANCE * 0.4);
  }
}
