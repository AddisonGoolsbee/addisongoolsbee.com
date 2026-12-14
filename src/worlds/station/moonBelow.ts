import * as THREE from "three";
import { basis, frameOf, type Frame, type V3 } from "../../engine/portals";
import { growGround } from "../moon/scene/ground";
import { HATCH, PAD, SPAWN, surfaceRadius } from "../moon/terrain";
import { cross, dot, normalize, surfacePoint, tangent } from "../moon/vec";
import { SUN_DIR } from "./space";

export const MOON_SCALE = 10;
export const POD_ALT = 150;
export const POD_DIR = surfacePoint(SPAWN, [0.5, 0, Math.cos(Math.PI / 6)], 0.5);

const n = normalize(POD_DIR);
const toSpawn = normalize(tangent(SPAWN, n));
const east = cross(toSpawn, n);

export const POD_MOON_FRAME: Frame = {
  origin: [n[0] * (surfaceRadius(n) + POD_ALT), n[1] * (surfaceRadius(n) + POD_ALT), n[2] * (surfaceRadius(n) + POD_ALT)],
  up: n,
  forward: east,
};

const STATION_POD_FRAME = frameOf("pod", "station");

const axes = (f: Frame) => {
  const b = basis(f);
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.right), new THREE.Vector3(...b.up), new THREE.Vector3(...b.forward).negate());
};

export function moonMatrix(link?: { station: Frame; here: Frame }) {
  const fromMoon = new THREE.Matrix4()
    .makeTranslation(...STATION_POD_FRAME.origin)
    .multiply(axes(STATION_POD_FRAME))
    .multiply(new THREE.Matrix4().makeScale(MOON_SCALE, MOON_SCALE, MOON_SCALE))
    .multiply(axes(POD_MOON_FRAME).transpose())
    .multiply(new THREE.Matrix4().makeTranslation(...(POD_MOON_FRAME.origin.map((x) => -x) as V3)));
  if (!link) return fromMoon;
  return new THREE.Matrix4()
    .makeTranslation(...link.here.origin)
    .multiply(axes(link.here))
    .multiply(axes(link.station).transpose())
    .multiply(new THREE.Matrix4().makeTranslation(...(link.station.origin.map((x) => -x) as V3)))
    .multiply(fromMoon);
}

function marker(dir: V3, size: number, hex: string) {
  const d = normalize(dir);
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), new THREE.MeshBasicMaterial({ color: hex, fog: false }));
  const r = surfaceRadius(d) + size * 0.6;
  m.position.set(d[0] * r, d[1] * r, d[2] * r);
  return m;
}

export function buildMoonBelow(matrix: THREE.Matrix4) {
  const build = growMoonBelow(matrix);
  for (let r = build.next(); ; r = build.next()) if (r.done) return r.value;
}

export function* growMoonBelow(matrix: THREE.Matrix4) {
  const ground = yield* growGround();
  const g = ground.geometry;
  (ground.material as THREE.Material).dispose();
  yield;
  const sun = new THREE.Vector3(...SUN_DIR).applyMatrix4(new THREE.Matrix4().extractRotation(matrix).transpose()).normalize();
  const normal = g.getAttribute("normal");
  const col = g.getAttribute("color");
  for (let i = 0; i < col.count; i++) {
    const lit = 0.3 + 0.85 * Math.max(0, dot([normal.getX(i), normal.getY(i), normal.getZ(i)], [sun.x, sun.y, sun.z]));
    col.setXYZ(i, col.getX(i) * lit, col.getY(i) * lit, col.getZ(i) * lit);
  }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  const hatch = marker(HATCH, 0.5, "#ffcf3f");
  const pad = marker(PAD, 0.7, "#2fc6b3");
  group.add(hatch, pad);
  group.matrixAutoUpdate = false;
  group.matrix.copy(matrix);
  return {
    group,
    update(time: number) {
      hatch.visible = time % 1.4 < 0.7;
    },
  };
}
