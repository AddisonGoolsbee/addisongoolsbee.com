import { Vector3 } from "three";

export interface AmesSpec {
  eye: Vector3;
  forward: Vector3;
  width: number;
  front: number;
  depth: number;
  below: number;
  above: number;
  deep: number;
  shallow: number;
}

export function amesRoom(s: AmesSpec) {
  const f = s.forward.clone().normalize();
  const up = new Vector3(0, 1, 0);
  const right = f.clone().cross(up).normalize();
  const half = s.width / 2;
  const af = (1 - 1 / s.deep + (1 - 1 / s.shallow)) / (2 * s.depth);
  const ar = (1 - 1 / s.deep - af * s.depth) / half;

  const scale = (r: number, fw: number) => 1 / (1 - ar * r - af * fw);
  const real = (r: number, y: number, fw: number) => {
    const k = scale(r, fw);
    return s.eye.clone().addScaledVector(right, r * k).addScaledVector(up, y * k).addScaledVector(f, fw * k);
  };
  const apparent = (p: Vector3) => {
    const d = p.clone().sub(s.eye);
    const r = d.dot(right);
    const y = d.dot(up);
    const fw = d.dot(f);
    const k = 1 + ar * r + af * fw;
    return { r: r / k, y: y / k, f: fw / k };
  };
  const corner = (r: -1 | 1, y: -1 | 1, back: boolean) => real(r * half, y < 0 ? -s.below : s.above, back ? s.depth : s.front);
  return { right, up, forward: f, half, real, apparent, scale, corner };
}

export type Ames = ReturnType<typeof amesRoom>;
