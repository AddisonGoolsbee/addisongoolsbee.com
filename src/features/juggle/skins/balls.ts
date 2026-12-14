import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { tube } from "../../../engine/style/shapes";
import type { PaletteName } from "../../../palette";
import { Build, ballOf, cached, fit, mix, type Skin } from "./kit/look";

const GRID = 5;
const SEAM = 0.91;

const SETS: [PaletteName, PaletteName, PaletteName][] = [
  ["berry", "gold", "berry"],
  ["gold", "turquoise", "gold"],
  ["lagoon", "moonlit", "plum"],
  ["plum", "gold", "plum"],
  ["crystal", "berry", "crystal"],
  ["go", "plum", "moonlit"],
  ["moonlit", "berry", "moonlit"],
  ["portal", "crystal", "gold"],
];

const FACES: [Vector3, Vector3, Vector3][] = [
  [new Vector3(1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, 1, 0)],
  [new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)],
  [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, -1)],
  [new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
  [new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
  [new Vector3(0, 0, -1), new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
];

const pillow = (n: Vector3, a: Vector3, b: Vector3, u: number, v: number) => {
  const edge = 1 - Math.max(Math.abs(u), Math.abs(v));
  const k = Math.min(1, edge / 0.55);
  const r = SEAM + (1 - SEAM) * (1 - (1 - k) * (1 - k));
  return n.clone().add(a.clone().multiplyScalar(u)).add(b.clone().multiplyScalar(v)).normalize().multiplyScalar(r);
};

function panel([n, a, b]: [Vector3, Vector3, Vector3]) {
  const pos: number[] = [];
  const at = (i: number, j: number) => pillow(n, a, b, -1 + (2 * i) / GRID, -1 + (2 * j) / GRID).toArray();
  for (let i = 0; i < GRID; i++)
    for (let j = 0; j < GRID; j++) {
      const flip = (i + j) % 2 === 0;
      const [p00, p10, p11, p01] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (flip) pos.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
      else pos.push(...p00, ...p10, ...p01, ...p10, ...p11, ...p01);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  return g;
}

function seams() {
  const out: BufferGeometry[] = [];
  const corners = [-1, 1];
  for (let axis = 0; axis < 3; axis++)
    for (const s of corners)
      for (const t of corners) {
        const points: Vector3[] = [];
        for (let k = 0; k <= 6; k++) {
          const c = [0, 0, 0];
          c[axis] = -1 + k / 3;
          c[(axis + 1) % 3] = s;
          c[(axis + 2) % 3] = t;
          points.push(new Vector3(...c).normalize().multiplyScalar(SEAM + 0.008));
        }
        out.push(tube(points, 0.028, 8, 4));
      }
  return out;
}

function build(i: number) {
  const [side, cap, third] = SETS[i];
  const b = new Build();
  FACES.forEach((face, f) => b.add(panel(face), f < 2 ? side : f < 4 ? cap : third, { seed: i * 10 + f, jitter: 0.04 }));
  const thread = mix(side, "ink", 0.55);
  for (const s of seams()) b.add(s, thread, { outline: false, jitter: 0.02 });
  return fit(b.geometry(), 0.97);
}

const balls: Skin = {
  id: "balls",
  name: "Balls",
  ball: (index, seed) => ballOf(seed + index * 31, cached(`balls-${index % SETS.length}`, () => build(index % SETS.length))),
};

export default balls;
