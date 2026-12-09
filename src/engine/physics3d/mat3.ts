import type { Quaternion } from "three";

export function invert3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-18) return [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const s = 1 / det;
  return [
    A * s,
    -(b * i - c * h) * s,
    (b * f - c * e) * s,
    B * s,
    (a * i - c * g) * s,
    -(a * f - c * d) * s,
    C * s,
    -(a * h - b * g) * s,
    (a * e - b * d) * s,
  ];
}

export function rotation(q: Quaternion, out: number[]) {
  const { x, y, z, w } = q;
  out[0] = 1 - 2 * (y * y + z * z);
  out[1] = 2 * (x * y - z * w);
  out[2] = 2 * (x * z + y * w);
  out[3] = 2 * (x * y + z * w);
  out[4] = 1 - 2 * (x * x + z * z);
  out[5] = 2 * (y * z - x * w);
  out[6] = 2 * (x * z - y * w);
  out[7] = 2 * (y * z + x * w);
  out[8] = 1 - 2 * (x * x + y * y);
  return out;
}

const R = [0, 0, 0, 0, 0, 0, 0, 0, 0];
const T = [0, 0, 0, 0, 0, 0, 0, 0, 0];

export function rotateTensor(local: number[], q: Quaternion, out: number[]) {
  rotation(q, R);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) T[r * 3 + c] = R[r * 3] * local[c] + R[r * 3 + 1] * local[3 + c] + R[r * 3 + 2] * local[6 + c];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) out[r * 3 + c] = T[r * 3] * R[c * 3] + T[r * 3 + 1] * R[c * 3 + 1] + T[r * 3 + 2] * R[c * 3 + 2];
  return out;
}
