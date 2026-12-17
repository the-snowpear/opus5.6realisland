/** 将项目内的 GLSL 公共片段注册到 three 的 #include 机制。 */
import { ShaderChunk } from 'three';
import atmosphere from './atmosphere.glsl?raw';
import common from './common.glsl?raw';
import effects from './effects.glsl?raw';
import kun from './kun.glsl?raw';
import lighting from './lighting.glsl?raw';
import sky from './sky.glsl?raw';
import strata from './strata.glsl?raw';
import view from './view.glsl?raw';
import world from './world.glsl?raw';

Object.assign(ShaderChunk, {
  xs_common: common,
  xs_atmosphere: atmosphere,
  xs_world: world,
  xs_lighting: lighting,
  xs_strata: strata,
  xs_view: view,
  xs_sky: sky,
  xs_effects: effects,
  xs_kun: kun,
});
