import { Group, Matrix4 } from 'three';
import { SWORD_RIDE } from '../config/rides.js';
import { Motes } from '../effects/Motes.js';
import { Plumes } from '../effects/Plumes.js';
import { Trails } from '../effects/Trails.js';
import { Cranes } from './Cranes.js';
import { MOTIONS } from './motions.js';
import { Rider } from './Rider.js';
import { Route } from './Route.js';

/** 宗门生机：自转的法器、舟船与御剑弟子、鹤群，以及流光、烟火与灵光等特效。 */
export class Life {
  constructor({ routes, movers, flocks, plumes, motes }, architecture) {
    this.routes = Object.fromEntries(Object.entries(routes).map(([name, points]) => [name, new Route(points)]));
    const byPrefab = Map.groupBy(movers, ({ prefab }) => prefab);
    this.batches = [...byPrefab].map(([prefab, list]) => ({
      batch: architecture.createMovers(prefab, list.length),
      motions: list.map(({ motion, ...params }) => MOTIONS[motion](params, this.routes)),
    }));
    this.cranes = new Cranes(architecture.createVariant({ WINGED: 1 }), architecture.library.get('crane'), flocks, this.routes);
    architecture.group.add(this.cranes.mesh);
    const disciples = movers.filter(({ trail }) => trail).map((mover) => ({ ...mover, route: this.routes[mover.route] }));
    /** 御剑弟子，镜头可随之而行。 */
    this.riders = disciples.map((disciple, i) => new Rider({ ...SWORD_RIDE, ...disciple, id: `${SWORD_RIDE.id}-${i}` }));
    this.trails = new Trails(disciples);
    this.motes = new Motes(motes);
    this.effects = new Group();
    this.effects.add(new Plumes(plumes).mesh, this.trails.mesh, this.motes.mesh);
    this.transform = new Matrix4();
  }

  update(eye, detail, time) {
    for (const { batch, motions } of this.batches) {
      motions.forEach((motion, i) => batch.move(i, motion(time, this.transform)));
      batch.update(eye, detail);
    }
    this.cranes.update(time);
    this.trails.update(time);
  }
}
