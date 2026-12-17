/**
 * 鲲身以局部坐标塑形（z 朝前），入世时放大 scale 倍。
 * 脊柱控制点自局部 front 起每隔 step 一个，共 nodes 个。
 */
export const SPINE = { nodes: 22, step: 20, front: 130, scale: 1.3 };
export const SPINE_DEFINES = {
  SPINE_NODES: SPINE.nodes, SPINE_STEP: SPINE.step.toFixed(1), SPINE_FRONT: SPINE.front.toFixed(1), SPINE_SCALE: SPINE.scale.toFixed(2),
};

/** 巡游：route 为航线名，speed 为米每秒，start 为入山时的沿程位置（米），恰在环后。 */
export const VOYAGE = { route: 'kun', speed: 15, start: -270 };

/** 摆动：beat 为摆尾一次的秒数，wave 为局部波长，heave 为首尾的起伏幅度（米）。 */
export const SWIM = { beat: 9, wave: 230, heave: [1, 14] };