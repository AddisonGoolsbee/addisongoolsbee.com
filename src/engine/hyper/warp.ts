import { BackSide, DoubleSide, Color, Matrix3, ShaderMaterial, Vector2, Vector3 } from "three";
import { color } from "../style";

export interface HyperUniforms {
  [name: string]: { value: unknown };
  hView: { value: Matrix3 };
  hAnchor: { value: Vector3 };
  hTurn: { value: Vector2 };
  hR: { value: number };
  hDoorO: { value: Vector3 };
  hDoorF: { value: Vector3 };
  hDoorA: { value: Vector3 };
  hDoorSize: { value: Vector2 };
  hInside: { value: number };
  hFog: { value: Color };
  hFogRange: { value: Vector2 };
  hLight: { value: Vector3 };
  hSky: { value: Color };
  hGround: { value: Color };
}

export function hyperUniforms(radius: number): HyperUniforms {
  return {
    hView: { value: new Matrix3() },
    hAnchor: { value: new Vector3() },
    hTurn: { value: new Vector2(1, 0) },
    hR: { value: radius },
    hDoorO: { value: new Vector3() },
    hDoorF: { value: new Vector3(0, 0, 1) },
    hDoorA: { value: new Vector3(1, 0, 0) },
    hDoorSize: { value: new Vector2(0.7, 2.3) },
    hInside: { value: 0 },
    hFog: { value: new Color("#1a2150") },
    hFogRange: { value: new Vector2(9, 24) },
    hLight: { value: new Vector3(-0.55, 0.75, 0.36).normalize() },
    hSky: { value: new Color(0.62, 0.68, 1).multiplyScalar(1.5) },
    hGround: { value: color("night").multiplyScalar(1.5) },
  };
}

const WARP = /* glsl */ `
uniform mat3 hView;
uniform vec3 hAnchor;
uniform vec2 hTurn;
uniform float hR;
vec3 hyperWarp(vec3 pos, mat3 inst) {
  vec2 k = pos.xz / hR;
  float w = inversesqrt(max(1e-6, 1.0 - dot(k, k)));
  vec3 q = hView * (inst * vec3(k * w, w));
  float s = length(q.xy);
  vec2 c = (s < 1e-5 ? q.xy : q.xy * (asinh(s) / s)) * hR;
  return hAnchor + vec3(hTurn.x * c.x + hTurn.y * c.y, pos.y, -hTurn.y * c.x + hTurn.x * c.y);
}
`;

const CLIP = /* glsl */ `
uniform vec3 hDoorO;
uniform vec3 hDoorF;
uniform vec3 hDoorA;
uniform vec2 hDoorSize;
uniform float hInside;
void clipDoor(vec3 at) {
  vec3 d = at - cameraPosition;
  float fc = dot(cameraPosition - hDoorO, hDoorF);
  float fd = dot(d, hDoorF);
  bool through = false;
  if ((fc < 0.0) != (fc + fd < 0.0)) {
    vec3 x = cameraPosition + d * (-fc / fd) - hDoorO;
    through = abs(dot(x, hDoorA)) < hDoorSize.x && x.y > 0.0 && x.y < hDoorSize.y;
  }
  if (through == (hInside > 0.5)) discard;
}
`;

const FOG = /* glsl */ `
uniform vec3 hFog;
uniform vec2 hFogRange;
vec3 fogged(vec3 c, vec3 at) {
  return mix(c, hFog, smoothstep(hFogRange.x, hFogRange.y, distance(at, cameraPosition)));
}
`;

const SURFACE_VERT = /* glsl */ `
${WARP}
varying vec3 vWorld;
varying vec3 vNormalM;
varying vec3 vColor;
uniform vec3 uTint;
void main() {
  vWorld = hyperWarp(position, mat3(instanceMatrix));
  vNormalM = normal;
  #ifdef USE_COLOR
  vColor = color * uTint;
  #else
  vColor = uTint;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const SURFACE_FRAG = /* glsl */ `
${CLIP}
${FOG}
uniform vec3 hLight;
uniform vec3 hSky;
uniform vec3 hGround;
uniform float uGlow;
uniform float uClear;
varying vec3 vWorld;
varying vec3 vNormalM;
varying vec3 vColor;
void main() {
  clipDoor(vWorld);
  vec3 n = normalize(vNormalM);
  float i = floor(clamp(dot(n, hLight) * 0.5 + 0.5, 0.0, 0.999) * 4.0);
  float ramp = i < 1.0 ? 0.1216 : i < 2.0 ? 0.502 : i < 3.0 ? 0.7804 : 1.0;
  vec3 light = vec3(1.0, 0.953, 0.863) * 2.2 * ramp + mix(hGround, hSky, 0.5 * n.y + 0.5);
  vec3 c = mix(vColor * light * 0.3183, vColor, uGlow);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = mix(fogged(gl_FragColor.rgb, vWorld), gl_FragColor.rgb, uClear);
}
`;

const INK_VERT = /* glsl */ `
${WARP}
attribute vec3 hullNormal;
varying vec3 vWorld;
void main() {
  mat3 inst = mat3(instanceMatrix);
  vec3 at = hyperWarp(position, inst);
  float width = 0.012 * max(1.0, distance(at, cameraPosition) * 0.14);
  vWorld = hyperWarp(position + hullNormal * width, inst);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const INK_FRAG = /* glsl */ `
${CLIP}
${FOG}
uniform vec3 uColor;
varying vec3 vWorld;
void main() {
  clipDoor(vWorld);
  gl_FragColor = vec4(uColor, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = fogged(gl_FragColor.rgb, vWorld);
}
`;

const SKY_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const SKY_FRAG = /* glsl */ `
${CLIP}
uniform vec3 hFog;
uniform vec3 uTop;
uniform float uTwist;
varying vec3 vWorld;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  clipDoor(vWorld);
  vec3 d = normalize(vWorld - cameraPosition);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(hFog, uTop, pow(up, 0.6));
  float a = atan(d.z, d.x) + uTwist;
  vec2 g = vec2(a * 40.0, asin(clamp(d.y, -1.0, 1.0)) * 40.0);
  vec2 cell = floor(g);
  float s = h21(cell);
  vec2 f = fract(g) - vec2(h21(cell + 7.1), h21(cell + 3.3)) * 0.8 - 0.1;
  float star = s > 0.93 && d.y > 0.12 ? smoothstep(0.09, 0.0, length(f)) : 0.0;
  c += vec3(0.85, 0.9, 1.0) * star * up;
  gl_FragColor = vec4(c, 1.0);
}
`;

export function surface(u: HyperUniforms, o: { tint?: Color; glow?: number; clear?: number; vertexColors?: boolean } = {}) {
  return new ShaderMaterial({
    uniforms: { ...u, uTint: { value: o.tint ?? new Color(1, 1, 1) }, uGlow: { value: o.glow ?? 0 }, uClear: { value: o.clear ?? 0 } },
    vertexShader: SURFACE_VERT,
    fragmentShader: SURFACE_FRAG,
    vertexColors: o.vertexColors ?? true,
  });
}

export function ink(u: HyperUniforms) {
  return new ShaderMaterial({
    uniforms: { ...u, uColor: { value: color("ink") } },
    vertexShader: INK_VERT,
    fragmentShader: INK_FRAG,
    side: BackSide,
  });
}

export function skyMaterial(u: HyperUniforms, twist: { value: number }, o: { window?: boolean } = {}) {
  return new ShaderMaterial({
    uniforms: { ...u, uTop: { value: new Color("#0a0f2a") }, uTwist: twist },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: o.window ? DoubleSide : BackSide,
    depthWrite: !o.window,
  });
}
