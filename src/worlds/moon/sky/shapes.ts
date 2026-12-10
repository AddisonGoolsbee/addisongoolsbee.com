import { LatheGeometry, Matrix4, Quaternion, Vector2, Vector3, type BufferGeometry } from "three";
import { TriMesh, box, capsule, sphere, type World } from "../../../engine/physics3d";
import { CUBE, HOLE_AXIS, HOOP, INKWELL, LOCKET, SPRIG, TREE, type Spot } from "./layout";

const Y = new Vector3(0, 1, 0);

export function shellGeometry(): BufferGeometry {
  const { radius: R, inner: r, hole } = LOCKET;
  const pts: Vector2[] = [];
  const outer = 8;
  for (let i = 0; i <= outer; i++) {
    const a = Math.PI - (i / outer) * (Math.PI - hole);
    pts.push(new Vector2(Math.max(0, R * Math.sin(a)), R * Math.cos(a)));
  }
  const innerSteps = 7;
  for (let i = 0; i <= innerSteps; i++) {
    const a = hole + (i / innerSteps) * (Math.PI - hole);
    pts.push(new Vector2(Math.max(0, r * Math.sin(a)), r * Math.cos(a)));
  }
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;
  return new LatheGeometry(pts, 12);
}

export function ringGeometry(): BufferGeometry {
  const { inside, outside, rail, thick } = HOOP;
  const t = thick / 2;
  const pts = [
    new Vector2(inside, t),
    new Vector2(inside, -t),
    new Vector2(outside, -t),
    new Vector2(outside, rail),
    new Vector2(outside - 0.25, rail),
    new Vector2(outside - 0.25, t),
    new Vector2(inside, t),
  ];
  return new LatheGeometry(pts, 28);
}

export const shellMatrix = () => new Matrix4().compose(LOCKET.center, new Quaternion().setFromUnitVectors(Y, HOLE_AXIS), new Vector3(1, 1, 1));
export const ringMatrix = () => new Matrix4().makeTranslation(HOOP.center.x, HOOP.center.y, HOOP.center.z);

export const TRUNK = 1.5;
export const CROWN: [number, number, number, number][] = [
  [0.85, 0, 1.55, 0],
  [0.62, 0.32, 1.95, 0.25],
  [0.5, -0.3, 2.1, -0.2],
];
export const TREE_POSE = { lift: -0.05, spin: 0.6, scale: 1 };
export const GROVE_POSE = { lift: -0.05, spin: 2.1, scale: 0.7 };

export function addTree(world: World, spot: Pick<Spot, "at" | "up">, pose: typeof TREE_POSE) {
  const q = new Quaternion().setFromUnitVectors(Y, spot.up).multiply(new Quaternion().setFromAxisAngle(Y, pose.spin));
  const base = spot.at.clone().addScaledVector(spot.up, pose.lift);
  const k = pose.scale;
  const still = (shape: ReturnType<typeof sphere>, local: Vector3) =>
    world.add({ shape, kind: "static", position: local.applyQuaternion(q).add(base), quaternion: q, friction: 0.9, restitution: 0.1, grabbable: false });
  return [
    still(capsule(0.16 * k, (TRUNK + 0.32) * k), new Vector3(0, (TRUNK * k) / 2, 0)),
    ...CROWN.map(([r, x, y, z]) => still(sphere(r * k * 0.92), new Vector3(x * k, y * k, z * k))),
  ];
}

export function addColliders(world: World) {
  const still = (shape: ReturnType<typeof sphere>, position: Vector3, quaternion?: Quaternion) =>
    world.add({ shape, kind: "static", position: position.clone(), quaternion, friction: 0.9, restitution: 0.1, grabbable: false });
  still(sphere(SPRIG.radius), SPRIG.center);
  still(sphere(LOCKET.core), LOCKET.center);
  still(sphere(HOOP.radius), HOOP.center);
  still(sphere(INKWELL.radius), INKWELL.center);
  still(box(CUBE.half * 2, CUBE.half * 2, CUBE.half * 2), CUBE.center);
  addTree(world, TREE, TREE_POSE);
  world.addMesh(TriMesh.fromGeometry(shellGeometry(), shellMatrix(), { cell: 1.5, friction: 0.9, restitution: 0.1 }));
  world.addMesh(TriMesh.fromGeometry(ringGeometry(), ringMatrix(), { cell: 1.5, friction: 0.9, restitution: 0.1 }));
}
