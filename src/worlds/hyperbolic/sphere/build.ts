import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, PlaneGeometry, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { color, faceted, paint } from "../../../engine/style";
import { finish, slab } from "../build";
import { MS, ORB, POST_S } from "./layout";

export function sphereFloor(n: number) {
  const g = new PlaneGeometry(2 * MS, 2 * MS, n, n);
  g.rotateX(-Math.PI / 2);
  const edge = MS - (2 * MS) / n;
  return paint(faceted(g), "#ffffff", 0.07, (c) => (Math.max(Math.abs(c.x), Math.abs(c.z)) > edge ? color("#f3d9e6") : null));
}

export function sphereTrim() {
  return finish([slab(MS - 0.07, MS + 0.07, -MS, MS, 0, 0.04, 12)], "gold", 0.03);
}

export function spherePost() {
  const g = new CylinderGeometry(POST_S.radius, POST_S.radius * 1.15, POST_S.height, 7, 2);
  g.translate(MS, POST_S.height / 2, MS);
  const cap = new IcosahedronGeometry(POST_S.radius * 1.5, 0);
  cap.translate(MS, POST_S.height + 0.12, MS);
  return mergeGeometries([finish([g], "plum-deep", 0.05), finish([cap], "gold", 0.03)])!;
}

export function orbGeometry() {
  const g = new IcosahedronGeometry(ORB.radius, 1);
  g.translate(0, ORB.center, 0);
  return finish([g], "moon", 0.05);
}

export function orbPlinthGeometry() {
  const g = new CylinderGeometry(ORB.column * 0.8, ORB.column, ORB.plinth, 8, 2);
  g.translate(0, ORB.plinth / 2, 0);
  const ring = new TorusGeometry(ORB.radius * 0.9, 0.05, 4, 16);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, ORB.center, 0);
  return mergeGeometries([finish([g], "plum-deep", 0.05), finish([ring], "gold", 0.03)])!;
}

export function globeGeometry() {
  const g = new IcosahedronGeometry(0.15, 1);
  g.translate(0, 0.2, 0);
  const ring = new TorusGeometry(0.21, 0.018, 4, 14);
  ring.rotateX(Math.PI / 2 - 0.4);
  ring.translate(0, 0.2, 0);
  return mergeGeometries([finish([g], "crystal", 0.04), finish([ring], "gold", 0.02)])!;
}

const part = (w: number, h: number, d: number, x: number, y: number, z: number) => {
  const g = new BoxGeometry(w, h, d, 2, 2, 2);
  g.translate(x, y, z);
  return g.toNonIndexed();
};

export function selfGeometry() {
  const legs = [part(0.15, 0.8, 0.18, -0.11, 0.4, 0), part(0.15, 0.8, 0.18, 0.11, 0.4, 0)];
  const body = [part(0.46, 0.66, 0.26, 0, 1.13, 0), part(0.11, 0.6, 0.13, -0.29, 1.12, 0), part(0.11, 0.6, 0.13, 0.29, 1.12, 0)];
  const head = [part(0.26, 0.28, 0.26, 0, 1.6, 0)];
  const pack = [part(0.36, 0.44, 0.16, 0, 1.15, 0.2)];
  return mergeGeometries([finish(legs, "dusk", 0.04), finish(body, "berry", 0.04), finish(head, "paper", 0.03), finish(pack, "gold", 0.03)])!;
}
