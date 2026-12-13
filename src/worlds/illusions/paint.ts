import { Matrix4, ShaderMaterial, Vector3, Vector4 } from "three";
import { color } from "../../engine/style";

export interface PaintOptions {
  toLocal: Matrix4;
  eye: Vector3;
  floor: number;
  tile: number;
  rect?: [number, number, number, number];
  depth?: number;
  mode: "floor" | "hole";
}

const vertex = /* glsl */ `
uniform mat4 uToLocal;
varying vec3 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = (uToLocal * w).xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragment = /* glsl */ `
uniform mat4 uToLocal;
uniform vec3 uEye;
uniform float uFloor;
uniform float uTile;
uniform vec4 uRect;
uniform float uDepth;
uniform int uMode;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uWall;
uniform vec3 uMortar;
uniform vec3 uDeep;
varying vec3 vP;

vec3 checker(vec2 q) {
  vec2 c = floor(q / uTile);
  return mod(c.x + c.y, 2.0) < 1.0 ? uA : uB;
}

vec3 pit(vec3 p) {
  vec3 d = normalize(p - uEye);
  float tx = d.x > 0.0 ? (uRect.z - p.x) / d.x : (uRect.x - p.x) / d.x;
  float tz = d.z > 0.0 ? (uRect.w - p.z) / d.z : (uRect.y - p.z) / d.z;
  float ty = (uFloor - uDepth - p.y) / d.y;
  float t = min(tx, min(tz, ty));
  vec3 h = p + d * t;
  float down = uFloor - h.y;
  float depth = clamp(down / uDepth, 0.0, 1.0);
  vec3 c = uDeep;
  if (t < ty) {
    float u = t == tx ? h.z : h.x;
    float row = floor(down / 0.32);
    float brick = fract((u + mod(row, 2.0) * 0.35) / 0.7);
    float mortar = max(step(0.9, fract(down / 0.32)), step(0.94, brick));
    c = mix(uWall, uMortar, mortar);
  }
  return mix(c, uDeep, depth * 0.8);
}

vec3 hole(vec3 p) {
  vec3 d = p - uEye;
  float t = (uFloor - uEye.y) / d.y;
  return checker((uEye + d * t).xz);
}

void main() {
  vec3 c;
  if (uMode == 1) c = (uToLocal * vec4(cameraPosition, 1.0)).y < uFloor ? uWall : hole(vP);
  else if (vP.x > uRect.x && vP.x < uRect.z && vP.z > uRect.y && vP.z < uRect.w) c = pit(vP);
  else c = checker(vP.xz);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const TILES = { a: "#e9dcc0", b: "#3b4677", wall: "#2a3158", mortar: "#4f556e", deep: "#05070f" };

export function paintMaterial(o: PaintOptions) {
  const r = o.rect ?? [0, 0, 0, 0];
  return new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uToLocal: { value: o.toLocal },
      uEye: { value: o.eye.clone() },
      uFloor: { value: o.floor },
      uTile: { value: o.tile },
      uRect: { value: new Vector4(r[0], r[1], r[2], r[3]) },
      uDepth: { value: o.depth ?? 1 },
      uMode: { value: o.mode === "hole" ? 1 : 0 },
      uA: { value: color(TILES.a) },
      uB: { value: color(TILES.b) },
      uWall: { value: color(TILES.wall) },
      uMortar: { value: color(TILES.mortar) },
      uDeep: { value: color(TILES.deep) },
    },
  });
}
