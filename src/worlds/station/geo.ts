import * as THREE from "three";
import type { V3 } from "./layout";

export interface Lamp {
  pos: V3;
  color: THREE.Color;
  power: number;
  range: number;
}

export interface Bake {
  lamps: Lamp[];
  sky: THREE.Color;
  ground: THREE.Color;
}

export const color = (hex: string | number) => new THREE.Color(hex);

export const hash = (x: number, y = 0, z = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];

export interface Opening {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

export class Builder {
  positions: number[] = [];
  colors: number[] = [];
  glows: number[] = [];
  pairs: boolean[] = [];

  tri(a: V3, b: V3, c: V3, col: THREE.Color, glow = 0) {
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(col.r, col.g, col.b);
    this.glows.push(glow);
    this.pairs.push(false);
  }

  add(g: THREE.BufferGeometry, glow = 0) {
    const p = g.getAttribute("position");
    const c = g.getAttribute("color");
    const at = (i: number): V3 => [p.getX(i), p.getY(i), p.getZ(i)];
    const plane = (i: number) => {
      const n = new THREE.Vector3(...at(i + 1)).sub(new THREE.Vector3(...at(i))).cross(new THREE.Vector3(...at(i + 2)).sub(new THREE.Vector3(...at(i)))).normalize();
      return [n.x, n.y, n.z, n.dot(new THREE.Vector3(...at(i)))];
    };
    let last: number[] | null = null;
    for (let i = 0; i < p.count; i += 3) {
      this.tri(at(i), at(i + 1), at(i + 2), new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)), glow);
      const here = plane(i);
      const prev = last;
      if (prev && here.every((v, k) => Math.abs(v - prev[k]) < 1e-4)) {
        this.pairs[this.pairs.length - 1] = true;
        last = null;
      } else last = here;
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, col: THREE.Color, glow = 0) {
    this.tri(a, b, c, col, glow);
    this.tri(a, c, d, col, glow);
    this.pairs[this.pairs.length - 1] = true;
  }

  box(min: V3, max: V3, col: THREE.Color, glow = 0, jitter = 0.06) {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const tone = (k: number) => col.clone().multiplyScalar(1 - jitter + 2 * jitter * hash(x0 + k, y0 * 3 + k, z0 * 7));
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], tone(1), glow);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], tone(2), glow);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], tone(3), glow);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], tone(4), glow);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], tone(5), glow);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], tone(6), glow);
  }

  tube(from: V3, to: V3, r: number, sides: number, col: THREE.Color, glow = 0, inward = false) {
    const axis = sub(to, from);
    const len = Math.hypot(...axis);
    const d = mul(axis, 1 / len);
    const ref: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = new THREE.Vector3(...ref).cross(new THREE.Vector3(...d)).normalize();
    const v = new THREE.Vector3(...d).cross(u).normalize();
    const ring = (base: V3, i: number): V3 => {
      const a = (i / sides) * Math.PI * 2;
      return add(base, add(mul([u.x, u.y, u.z], Math.cos(a) * r), mul([v.x, v.y, v.z], Math.sin(a) * r)));
    };
    for (let i = 0; i < sides; i++) {
      const a0 = ring(from, i);
      const a1 = ring(from, i + 1);
      const b0 = ring(to, i);
      const b1 = ring(to, i + 1);
      const tone = col.clone().multiplyScalar(0.92 + 0.16 * hash(i, from[0], from[2]));
      if (inward) this.quad(a0, b0, b1, a1, tone, glow);
      else this.quad(a0, a1, b1, b0, tone, glow);
    }
  }

  disc(center: V3, normal: V3, r: number, sides: number, col: THREE.Color, glow = 0) {
    const n = new THREE.Vector3(...normal).normalize();
    const ref = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = ref.clone().cross(n).normalize();
    const v = n.clone().cross(u).normalize();
    const at = (i: number): V3 => {
      const a = (i / sides) * Math.PI * 2;
      return [center[0] + (u.x * Math.cos(a) + v.x * Math.sin(a)) * r, center[1] + (u.y * Math.cos(a) + v.y * Math.sin(a)) * r, center[2] + (u.z * Math.cos(a) + v.z * Math.sin(a)) * r];
    };
    for (let i = 0; i < sides; i++) this.tri(center, at(i), at(i + 1), col, glow);
  }

  panelWall(origin: V3, uDir: V3, vDir: V3, uLen: number, vLen: number, col: THREE.Color, openings: Opening[] = [], tile = 1.25) {
    const cuts = (len: number, edges: number[]) => {
      const marks = [...new Set([0, len, ...edges.filter((e) => e > 0.01 && e < len - 0.01)])].sort((a, b) => a - b);
      const out: number[] = [marks[0]];
      for (let i = 1; i < marks.length; i++) {
        const span = marks[i] - marks[i - 1];
        const n = Math.max(1, Math.round(span / tile));
        for (let k = 1; k <= n; k++) out.push(marks[i - 1] + (span * k) / n);
      }
      return out;
    };
    const us = cuts(uLen, openings.flatMap((o) => [o.u0, o.u1]));
    const vs = cuts(vLen, openings.flatMap((o) => [o.v0, o.v1]));
    const at = (u: number, v: number): V3 => add(origin, add(mul(uDir, u), mul(vDir, v)));
    for (let i = 0; i < us.length - 1; i++) {
      for (let j = 0; j < vs.length - 1; j++) {
        const cu = (us[i] + us[i + 1]) / 2;
        const cv = (vs[j] + vs[j + 1]) / 2;
        if (openings.some((o) => cu > o.u0 && cu < o.u1 && cv > o.v0 && cv < o.v1)) continue;
        const tone = col.clone().multiplyScalar(0.9 + 0.2 * hash(origin[0] + i * 1.3, origin[1] + j * 2.1, origin[2] + i * j));
        this.quad(at(us[i], vs[j]), at(us[i + 1], vs[j]), at(us[i + 1], vs[j + 1]), at(us[i], vs[j + 1]), tone);
      }
    }
  }

  bake(bake: Bake, powered: boolean) {
    const out = new Float32Array(this.colors.length);
    const c = this.colors;
    let light = [0, 0, 0];
    for (let f = 0; f < this.glows.length; f++) {
      const o = f * 9;
      if (!this.pairs[f]) light = this.lightAt(bake, f, this.pairs[f + 1] === true);
      const [r, g, b] = light;
      const glow = this.glows[f] > 0 ? (powered ? this.glows[f] : 0) : -this.glows[f];
      for (let v = 0; v < 3; v++) {
        const i = o + v * 3;
        out[i] = Math.min(1.5, c[i] * (r + glow));
        out[i + 1] = Math.min(1.5, c[i + 1] * (g + glow));
        out[i + 2] = Math.min(1.5, c[i + 2] * (b + glow));
      }
    }
    return out;
  }

  private lightAt(bake: Bake, f: number, paired: boolean) {
    const p = this.positions;
    const o = f * 9;
    const ax = p[o + 3] - p[o];
    const ay = p[o + 4] - p[o + 1];
    const az = p[o + 5] - p[o + 2];
    const bx = p[o + 6] - p[o];
    const by = p[o + 7] - p[o + 1];
    const bz = p[o + 8] - p[o + 2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const n = paired ? 6 : 3;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let k = 0; k < n; k++) {
      cx += p[o + k * 3] / n;
      cy += p[o + k * 3 + 1] / n;
      cz += p[o + k * 3 + 2] / n;
    }
    const h = ny * 0.5 + 0.5;
    let r = bake.ground.r + (bake.sky.r - bake.ground.r) * h;
    let g = bake.ground.g + (bake.sky.g - bake.ground.g) * h;
    let b = bake.ground.b + (bake.sky.b - bake.ground.b) * h;
    for (const l of bake.lamps) {
      const dx = l.pos[0] - cx;
      const dy = l.pos[1] - cy;
      const dz = l.pos[2] - cz;
      const d = Math.hypot(dx, dy, dz) || 1;
      if (d > l.range) continue;
      const lam = Math.max(0, (nx * dx + ny * dy + nz * dz) / d) * 0.85 + 0.15;
      const k = l.power * lam * (1 - d / l.range) ** 2;
      r += l.color.r * k;
      g += l.color.g * k;
      b += l.color.b * k;
    }
    return [r, g, b];
  }

  twoStateGeometry(dark: Bake, lit: Bake) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("dark", new THREE.BufferAttribute(this.bake(dark, false), 3));
    g.setAttribute("lit", new THREE.BufferAttribute(this.bake(lit, true), 3));
    g.computeBoundingSphere();
    return g;
  }

  flatGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    return g;
  }
}

export const shared = {
  lit: { value: 0 },
  flicker: { value: 1 },
  fogNear: { value: 10 },
  fogFar: { value: 38 },
  fog: { value: new THREE.Color("#05070f") },
  uv: { value: 0 },
};

export function bakedMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uLit: shared.lit, uFlicker: shared.flicker, uFogNear: shared.fogNear, uFogFar: shared.fogFar, uFog: shared.fog, uUv: shared.uv },
    vertexShader: `
attribute vec3 dark;
attribute vec3 lit;
uniform float uLit;
varying vec3 vColor;
varying float vDepth;
void main() {
  vColor = mix(dark, lit, uLit);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform float uFlicker;
uniform float uUv;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uFog;
varying vec3 vColor;
varying float vDepth;
void main() {
  float f = smoothstep(uFogNear, uFogFar, vDepth);
  vec3 c = vColor * uFlicker + uUv * vec3(0.16, 0.03, 0.26) * (0.6 + 0.4 * vColor.b);
  gl_FragColor = vec4(mix(c, uFog, f), 1.0);
}`,
  });
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose();
      m.dispose();
    }
  });
}
