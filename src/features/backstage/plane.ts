import { pose, type Metrics } from "./spring";

type M4 = number[];

const mul = (a: M4, b: M4): M4 => {
  const out = new Array<number>(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) out[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c];
  return out;
};

const move = (x: number, y: number, z: number): M4 => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
const turnX = (t: number): M4 => [1, 0, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, 0, Math.sin(t), Math.cos(t), 0, 0, 0, 0, 1];
const turnY = (t: number): M4 => [Math.cos(t), 0, Math.sin(t), 0, 0, 1, 0, 0, -Math.sin(t), 0, Math.cos(t), 0, 0, 0, 0, 1];
const lens = (d: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -1 / d, 1];

export type Homography = [number, number, number, number, number, number, number, number, number];

export function planeToScreen(m: Metrics, angle: number, z: number): Homography {
  const p = pose(angle, m);
  const origin = move(m.width / 2, m.height / 2, 0);
  const back = move(-m.width / 2, -m.height / 2, 0);
  const chain = [
    origin,
    lens(m.perspective),
    move(0, 0, -p.push),
    turnX((p.tilt * Math.PI) / 180),
    move(0, 0, p.pivot),
    turnY(-angle),
    move(0, 0, -p.pivot),
    turnY(Math.PI),
    back,
    move(0, 0, z),
  ];
  const t = chain.reduce(mul);
  return [t[0], t[1], t[3], t[4], t[5], t[7], t[12], t[13], t[15]];
}

export function invert(h: Homography): Homography {
  const [a, b, c, d, e, f, g, i, j] = h;
  const A = e * j - f * i;
  const B = -(d * j - f * g);
  const C = d * i - e * g;
  const det = a * A + b * B + c * C;
  return [A / det, -(b * j - c * i) / det, (b * f - c * e) / det, B / det, (a * j - c * g) / det, -(a * f - c * d) / det, C / det, -(a * i - b * g) / det, (a * e - b * d) / det];
}

export function apply(h: Homography, x: number, y: number) {
  const w = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
}
