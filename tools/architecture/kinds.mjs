/** 构件种类 → 构造函数。构件以 { kind, params } 描述，可在工作线程间传递。 */
import * as beings from './beings.mjs';
import * as halls from './halls.mjs';
import * as ornaments from './ornaments.mjs';
import * as paths from './paths.mjs';
import { huabiao, steps, stoneLantern } from './masonry.mjs';
import * as vessels from './vessels.mjs';

export const KINDS = {
  ...halls,
  ...paths,
  ...vessels,
  ...beings,
  ding: ornaments.ding,
  furnace: ornaments.furnace,
  armillaryBase: ornaments.armillaryBase,
  armillaryRing: ornaments.armillaryRing,
  jadeSlitRing: ornaments.jadeSlitRing,
  starCore: ornaments.starCore,
  sword: ornaments.sword,
  chainLink: ornaments.chainLink,
  stele: ornaments.stele,
  lanternPost: ornaments.lanternPost,
  hangingLantern: ornaments.hangingLantern,
  stoneLantern: (b, detail) => stoneLantern(b, detail),
  huabiao: (b, detail, { height }) => huabiao(b, height, detail),
  steps: (b, detail, { width, drop, ...options }) => steps(b, width, drop, { detail, ...options }),
};
