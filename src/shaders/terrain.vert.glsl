in vec4 color;
in vec2 _aux;

out vec3 vWorld;
out vec3 vNormal;
out vec4 vSurface;
out vec2 vAux;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normal;
  vSurface = color;
  vAux = _aux;
  gl_Position = projectionMatrix * viewMatrix * world;
}
