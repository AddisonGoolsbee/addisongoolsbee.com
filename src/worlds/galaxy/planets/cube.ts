import { Box3, BoxGeometry, Group, OctahedronGeometry, Vector3 } from "three";
import { box, uniform } from "../../../engine/physics3d";
import { pocket } from "../../../pocket";
import { registerSky } from "../../../pocket/sky";
import { shaded, type Kit } from "../kit/art";
import { PULL, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { CUBE, HOOP, WICK } from "../layout";

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const DEPTH = 3.5;
const FALLOFF = 1.4;

export function faceToward(d: Vector3, skip: Vector3[] = []) {
  let best = AXES[0].clone();
  let score = -Infinity;
  for (const a of AXES)
    for (const s of [1, -1]) {
      const n = a.clone().multiplyScalar(s);
      if (skip.some((k) => k.dot(n) > 0.5)) continue;
      const dd = n.dot(d);
      if (dd > score) {
        score = dd;
        best = n;
      }
    }
  return best;
}

export const onCube = (n: Vector3, a = 0, b = 0): Spot => {
  const [u, v] = AXES.filter((x) => Math.abs(x.dot(n)) < 0.5);
  return { at: CUBE.center.clone().addScaledVector(n, CUBE.half).addScaledVector(u, a).addScaledVector(v, b), up: n.clone() };
};

export function cubeFields() {
  const { center: c, half: h } = CUBE;
  const out: { region: Box3; g: Vector3 }[] = [];
  for (const a of AXES)
    for (const s of [1, -1]) {
      const n = a.clone().multiplyScalar(s);
      const lo = c.clone().subScalar(h);
      const hi = c.clone().addScalar(h);
      const k = a.x ? "x" : a.y ? "y" : "z";
      const near = c[k] + s * h;
      const far = c[k] + s * (h + DEPTH);
      lo[k] = Math.min(near, far);
      hi[k] = Math.max(near, far);
      out.push({ region: new Box3(lo, hi), g: n.multiplyScalar(-PULL) });
    }
  return out;
}

function squareRoot(kit: Kit) {
  const g = new Group();
  const bits: [number, number, number, number, number, number][] = [
    [0.12, 0.34, 0.12, 0, 0.17, 0],
    [0.3, 0.1, 0.1, 0.14, 0.32, 0],
    [0.09, 0.22, 0.09, 0.26, 0.45, 0],
    [0.08, 0.08, 0.24, 0, 0.05, 0.12],
  ];
  for (const [w, h, d, x, y, z] of bits) {
    const m = shaded(kit, new BoxGeometry(w, h, d), "#b07a45", 0.12);
    m.position.set(x, y, z);
    g.add(m);
  }
  const leaf = shaded(kit, new OctahedronGeometry(0.09, 0).scale(1.4, 0.4, 0.8), "go", 0.05, false);
  leaf.position.set(0.3, 0.6, 0);
  g.add(leaf);
  return g;
}

export const ARRIVE = faceToward(toward(CUBE.center, WICK.center).add(new Vector3(0, 0.4, 0)));
export const ONWARD = faceToward(toward(CUBE.center, HOOP.center), [ARRIVE]);
export const BOTTOM = ARRIVE.clone().negate();

export const cube: Planet = {
  id: "cube",
  name: "The Cube",
  region: "hoop",
  center: CUBE.center,
  size: CUBE.half * 1.8,
  build(b) {
    registerSky(pocket);
    for (const { region, g } of cubeFields()) b.field(uniform(g, region, FALLOFF));
    b.still(box(CUBE.half * 2, CUBE.half * 2, CUBE.half * 2), CUBE.center);
    const mesh = shaded(b.kit, new BoxGeometry(CUBE.half * 2, CUBE.half * 2, CUBE.half * 2, 3, 3, 3), "cream", 0.09);
    mesh.position.copy(CUBE.center);
    b.add(mesh);
    const third = faceToward(new Vector3(0, 1, 0), [ARRIVE, ONWARD, BOTTOM]);

    b.arrival(b.spot("wick", onCube(ARRIVE, 0.8, -0.6)));
    b.bloom({ id: "cube-home", pad: onCube(ARRIVE, -1.2, 1.2), to: "wick:cube", tint: "seafoam" });
    b.bloom({ id: "cube-on", pad: onCube(ONWARD, 0.9, 0.9), to: "hoop:cube", tint: "berry", time: 2.7 });
    b.spot("hoop", onCube(ONWARD, -1, -1));
    b.jug(onCube(ARRIVE, -1.5, -1.4), 0.5, true);
    b.find("sky-root", "Square root", squareRoot(b.kit), onCube(BOTTOM, -1.1, 0.9));
    b.beacon("cube", "The Cube", onCube(BOTTOM, 1.2, -1.2));
    for (const [n, a, c] of [
      [third, 0, 0],
      [third, 1.5, 1.5],
      [third.clone().negate(), 0, 0],
      [ONWARD.clone().negate(), 0.8, 0.8],
    ] as [Vector3, number, number][])
      b.glint(onCube(n, a, c));
  },
};
