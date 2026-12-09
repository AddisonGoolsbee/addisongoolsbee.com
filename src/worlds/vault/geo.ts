import * as THREE from "three";
import type { V3 } from "./layout";

export interface BakeLight {
  pos: V3;
  color: THREE.Color;
  power: number;
  range: number;
}

export interface Ambient {
  sky: THREE.Color;
  ground: THREE.Color;
}

export const color = (hex: string | number) => new THREE.Color(hex);

export const hash = (x: number, y = 0, z = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export class Builder {
  positions: number[] = [];
  colors: number[] = [];
  private glow: number[] = [];

  tri(a: V3, b: V3, c: V3, col: THREE.Color, glow = 0) {
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(col.r, col.g, col.b);
    this.glow.push(glow);
  }

  quad(a: V3, b: V3, c: V3, d: V3, col: THREE.Color, glow = 0) {
    this.tri(a, b, c, col, glow);
    this.tri(a, c, d, col, glow);
  }

  box(min: V3, max: V3, col: THREE.Color, opts: { jitter?: number; skipBottom?: boolean; glow?: number } = {}) {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const j = opts.jitter ?? 0;
    const tone = (k: number) => col.clone().multiplyScalar(1 - j + 2 * j * hash(x0 + k, y0 * 3 + k, z0 * 7));
    const g = opts.glow ?? 0;
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], tone(1), g);
    if (!opts.skipBottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], tone(2), g);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], tone(3), g);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], tone(4), g);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], tone(5), g);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], tone(6), g);
  }

  cylinder(
    center: V3,
    r0: number,
    r1: number,
    h: number,
    sides: number,
    col: THREE.Color,
    opts: { caps?: boolean; inward?: boolean; glow?: number; axis?: "y" | "z"; spin?: number; jitter?: number } = {},
  ) {
    const g = opts.glow ?? 0;
    const spin = opts.spin ?? 0;
    const at = (r: number, a: number, y: number): V3 => {
      const u = Math.cos(a) * r;
      const v = Math.sin(a) * r;
      return opts.axis === "z" ? [center[0] + u, center[1] + v, center[2] + y] : [center[0] + u, center[1] + y, center[2] + v];
    };
    const j = opts.jitter ?? 0;
    for (let i = 0; i < sides; i++) {
      const a0 = spin + (i / sides) * Math.PI * 2;
      const a1 = spin + ((i + 1) / sides) * Math.PI * 2;
      const tone = j ? col.clone().multiplyScalar(1 - j + 2 * j * hash(i, center[0], center[2])) : col;
      const p = [at(r0, a0, 0), at(r0, a1, 0), at(r1, a1, h), at(r1, a0, h)] as V3[];
      const zSide = opts.axis === "z";
      if (opts.inward !== zSide) this.quad(p[0], p[1], p[2], p[3], tone, g);
      else this.quad(p[3], p[2], p[1], p[0], tone, g);
      if (opts.caps) {
        const top = opts.axis === "z" ? ([center[0], center[1], center[2] + h] as V3) : ([center[0], center[1] + h, center[2]] as V3);
        if (zSide) {
          this.tri(top, p[3], p[2], tone, g);
          this.tri(center, p[1], p[0], tone, g);
        } else {
          this.tri(top, p[2], p[3], tone, g);
          this.tri(center, p[0], p[1], tone, g);
        }
      }
    }
  }

  ring(center: V3, rIn: number, rOut: number, z0: number, z1: number, sides: number, col: THREE.Color, rim?: THREE.Color) {
    const at = (r: number, a: number, z: number): V3 => [center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r, center[2] + z];
    const side = rim ?? col;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      this.quad(at(rIn, a0, z1), at(rOut, a0, z1), at(rOut, a1, z1), at(rIn, a1, z1), col);
      this.quad(at(rOut, a0, z1), at(rOut, a0, z0), at(rOut, a1, z0), at(rOut, a1, z1), side);
      this.quad(at(rIn, a1, z1), at(rIn, a1, z0), at(rIn, a0, z0), at(rIn, a0, z1), side);
    }
  }

  get faceCount() {
    return this.glow.length;
  }

  bake(lights: BakeLight[], ambient: Ambient, from = 0) {
    const p = this.positions;
    const c = this.colors;
    const tmp = new THREE.Color();
    for (let f = from; f < this.glow.length; f++) {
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
      const cx = (p[o] + p[o + 3] + p[o + 6]) / 3;
      const cy = (p[o + 1] + p[o + 4] + p[o + 7]) / 3;
      const cz = (p[o + 2] + p[o + 5] + p[o + 8]) / 3;
      const h = ny * 0.5 + 0.5;
      tmp.copy(ambient.ground).lerp(ambient.sky, h);
      let r = tmp.r;
      let g = tmp.g;
      let b = tmp.b;
      for (const l of lights) {
        const dx = l.pos[0] - cx;
        const dy = l.pos[1] - cy;
        const dz = l.pos[2] - cz;
        const d = Math.hypot(dx, dy, dz) || 1;
        if (d > l.range) continue;
        const lam = Math.max(0, (nx * dx + ny * dy + nz * dz) / d) * 0.8 + 0.2;
        const fall = (1 - d / l.range) ** 2 / (1 + d * d * 0.08);
        const k = l.power * lam * fall;
        r += l.color.r * k;
        g += l.color.g * k;
        b += l.color.b * k;
      }
      const glow = this.glow[f];
      for (let v = 0; v < 3; v++) {
        const i = o + v * 3;
        c[i] = Math.min(1.4, c[i] * (r + glow));
        c[i + 1] = Math.min(1.4, c[i + 1] * (g + glow));
        c[i + 2] = Math.min(1.4, c[i + 2] * (b + glow));
      }
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    return g;
  }
}

export const bakedMaterial = () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
export const litMaterial = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

export function rockLathe(
  b: Builder,
  profile: [number, number][],
  sides: number,
  col: THREE.Color,
  opts: { cx: number; cz: number; seed: number; bump: number; skip?: (a: number, y: number) => boolean },
) {
  const pts = profile.map(([r, y], ri) =>
    Array.from({ length: sides }, (_, i) => {
      const a = ((i + (ri % 2) * 0.5) / sides) * Math.PI * 2;
      const n = hash(i * 1.7 + opts.seed, ri * 3.1, opts.seed);
      const rr = r * (1 + (n - 0.5) * opts.bump);
      const yy = y + (hash(i, ri, opts.seed * 2) - 0.5) * opts.bump * 1.5;
      return [opts.cx + Math.sin(a) * rr, yy, opts.cz - Math.cos(a) * rr] as V3;
    }),
  );
  for (let ri = 0; ri < pts.length - 1; ri++) {
    const lo = pts[ri];
    const hi = pts[ri + 1];
    for (let i = 0; i < sides; i++) {
      const a = lo[i];
      const bb = lo[(i + 1) % sides];
      const c = hi[(i + 1) % sides];
      const d = hi[i];
      const angle = (((i + 0.5) / sides) * 360 + 360) % 360;
      if (opts.skip?.(angle > 180 ? angle - 360 : angle, (a[1] + d[1]) / 2)) continue;
      const tone = col.clone().multiplyScalar(0.86 + 0.28 * hash(i, ri, opts.seed + 9));
      if (ri % 2) {
        b.tri(a, bb, d, tone);
        b.tri(bb, c, d, tone.clone().multiplyScalar(0.95));
      } else {
        b.tri(a, c, d, tone);
        b.tri(a, bb, c, tone.clone().multiplyScalar(0.95));
      }
    }
  }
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

export function glowTexture() {
  return canvasTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}
