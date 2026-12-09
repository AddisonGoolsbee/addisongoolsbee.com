import { BufferGeometry, Color, Float32BufferAttribute } from "three";

export type V3 = [number, number, number];

export class Mesher {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  readonly part: number[] = [];

  tri(a: V3, b: V3, c: V3, ca: Color, cb: Color = ca, cc: Color = ca, part = 0) {
    this.pos.push(...a, ...b, ...c);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    this.part.push(part, part, part);
  }

  quad(a: V3, b: V3, c: V3, d: V3, ca: Color, cb: Color, cc: Color, cd: Color, part = 0) {
    this.tri(a, b, c, ca, cb, cc, part);
    this.tri(a, c, d, ca, cc, cd, part);
  }

  facets(rng: () => number, amount: number) {
    for (let i = 0; i < this.col.length; i += 9) {
      const k = 1 + (rng() - 0.5) * amount;
      for (let j = 0; j < 9; j++) this.col[i + j] *= k;
    }
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.col, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

export interface Ring {
  r: number;
  y: number;
  color: Color;
}

export function lathe(
  m: Mesher,
  rings: Ring[],
  segments: number,
  part: number,
  radial: (theta: number, r: number) => number = () => 1,
  map: (p: V3) => V3 = (p) => p,
) {
  const step = (Math.PI * 2) / segments;
  const at = (ring: number, seg: number): V3 => {
    const theta = seg * step;
    const { r, y } = rings[ring];
    const k = r * radial(theta, r);
    return map([Math.cos(theta) * k, y, Math.sin(theta) * k]);
  };
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < segments; s++) {
      const a = at(i, s);
      const b = at(i, s + 1);
      const c = at(i + 1, s + 1);
      const d = at(i + 1, s);
      const ca = rings[i].color;
      const cb = rings[i + 1].color;
      if (rings[i].r === 0) m.tri(a, d, c, ca, cb, cb, part);
      else m.quad(a, d, c, b, ca, cb, cb, ca, part);
    }
  }
}

export const shade = (color: Color, k: number) => color.clone().multiplyScalar(k);
export const mix = (a: Color, b: Color, t: number) => a.clone().lerp(b, t);
