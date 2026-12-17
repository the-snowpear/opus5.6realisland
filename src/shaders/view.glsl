// 屏幕空间通道共用：由深度重建视线与距离。
uniform sampler2D uDepth;
uniform vec3 uEye;
uniform mat3 uViewRotation;  // 相机局部轴 → 世界
uniform vec2 uViewTan;       // 半视角正切 (x, y)
uniform vec2 uJitter;        // 当前帧 NDC 抖动
uniform vec2 uNearFar;

const float SKY_DISTANCE = 6.0e4;

/** 未归一化视线：z 分量为 -1，长度即“视深 → 距离”的换算系数。 */
vec3 viewRay(vec2 uv) {
  return vec3((uv * 2.0 - 1.0 - uJitter) * uViewTan, -1.0);
}
float viewDepth(float d) {
  return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x));
}
float sceneDistance(vec2 uv, vec3 ray) {
  float d = textureLod(uDepth, uv, 0.0).r;
  return d >= 1.0 ? SKY_DISTANCE : viewDepth(d) * length(ray);
}
