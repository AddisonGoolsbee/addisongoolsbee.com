import { leaf, leafY, leafYaw, maturity, poseOf, stemAt, type Leaf } from "./model";

export interface PlantPerch {
  key: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

let perches: readonly PlantPerch[] = [];

export const plantPerches = () => perches;
export const setPlantPerches = (list: readonly PlantPerch[]) => void (perches = list);

const REACH = 0.75;
const specs = new Map<number, Leaf>();
const spec = (k: number) => {
  let s = specs.get(k);
  if (!s) specs.set(k, (s = leaf(k)));
  return s;
};

export function leafPerches(leaves: number, shown: number, low: number, high: number, project: (p: [number, number, number]) => [number, number]): PlantPerch[] {
  const out: PlantPerch[] = [];
  for (let k = 1; k <= leaves; k++) {
    const y = leafY(k);
    if (y < low) continue;
    if (y > high || y > shown) break;
    const s = spec(k);
    const len = s.length * maturity(k, shown) * REACH;
    const [yaw, rise] = poseOf(s, leafYaw(s));
    const flat = Math.cos(rise) * len;
    const [sx, , sz] = stemAt(y);
    const a = project([sx, y, sz]);
    const b = project([sx + Math.cos(yaw) * flat, y + Math.sin(rise) * len * 0.45, sz + Math.sin(yaw) * flat]);
    if (Math.abs(b[0] - a[0]) < 8) continue;
    out.push({ key: k, x0: a[0], y0: a[1], x1: b[0], y1: b[1] });
  }
  return out;
}
