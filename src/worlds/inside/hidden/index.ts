import { Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, Quaternion, SphereGeometry, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { convex } from "../../../engine/physics3d";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { BUBBLE, R_NECK, R_WALL, inward, radial, standing } from "../layout";

export const JAR = { phi: Math.PI / 2, z: 28.2, w: 2.4, body: 1.1, shoulder: 1.2, mouth: 1 };
export const GROTTO = { phi: -1.6, z: -12, w: 3, d: 2.8, h: 2, wall: 0.5, roof: 0.3 };
export const CORK = { phi: BUBBLE.phi, top: 3.75, z: BUBBLE.z - 3.2, w: 3, d: 2.6, thick: 0.6 };

const Y = new Vector3(0, 1, 0);

const local = (phi: number, r: number, z: number, x: number, y: number, dz: number) => radial(phi, r, z).add(new Vector3(x, y, dz).applyQuaternion(standing(phi)));

function jar(k: Kit) {
  const { phi, z, w, body, shoulder, mouth } = JAR;
  const q = standing(phi);
  const glass = new MeshStandardMaterial({ color: "#a8f0dd", transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false });
  const t = 0.08;
  const turn = new Quaternion();
  for (let i = 0; i < 4; i++) {
    turn.setFromAxisAngle(Y, (i * Math.PI) / 2);
    const wall = new Vector3(0, body / 2, w / 2 - t / 2).applyQuaternion(turn);
    k.solid(i % 2 ? [t, body, w] : [w, body, t], local(phi, R_NECK, z, wall.x, wall.y, wall.z), "#a8f0dd", { q, material: glass, outline: false });
    const wedge = [
      new Vector3(-w / 2, body, w / 2),
      new Vector3(w / 2, body, w / 2),
      new Vector3(-w / 2 + t, body, w / 2 - t),
      new Vector3(w / 2 - t, body, w / 2 - t),
      new Vector3(-mouth / 2, body + shoulder, mouth / 2),
      new Vector3(mouth / 2, body + shoulder, mouth / 2),
    ].map((p) => p.applyQuaternion(turn));
    const hull = convex(wedge);
    k.solid([0, 0, 0], local(phi, R_NECK, z, hull.center.x, hull.center.y, hull.center.z), "#a8f0dd", {
      q,
      shape: hull.shape,
      geometry: new ConvexGeometry(wedge.map((p) => p.sub(hull.center))),
      material: glass,
      outline: false,
    });
    const lip = new Vector3(0, body + shoulder, mouth / 2).applyQuaternion(turn);
    k.solid(i % 2 ? [0.08, 0.08, mouth + 0.08] : [mouth + 0.08, 0.08, 0.08], local(phi, R_NECK, z, lip.x, lip.y, lip.z), "#2fc6b3", { q, collide: false, outline: false });
  }
  k.spot("inside-jar", { center: radial(phi, R_NECK - 0.6, z), size: new Vector3(1.4, 1.4, w - 0.4) }, local(phi, R_NECK, z, 0.5, 0.45, 0.4), { up: inward(phi) });
}

function cork(k: Kit) {
  const { phi, top, z, w, d, thick } = CORK;
  k.solid([w, thick, d], radial(phi, top + thick / 2, z), "#c9925a", { q: standing(phi) });
  k.solid([w * 0.7, 0.04, d * 0.7], radial(phi, top - 0.02, z), "#8d5b2e", { q: standing(phi), collide: false, outline: false });
  k.spot("inside-cork", { center: radial(phi, top - 0.5, z), size: new Vector3(2.2, 2.2, d) }, radial(phi, top - 0.45, z - 0.5), { up: inward(phi) });
}

function grotto(k: Kit) {
  const { phi, z, w, d, h, wall, roof } = GROTTO;
  const q = standing(phi);
  const rock = "#1f5f66";
  const at = (x: number, y: number, dz: number) => local(phi, R_WALL, z, x, y, dz);
  k.solid([wall, h, d + wall], at(-(w + wall) / 2, h / 2, -wall / 2), rock, { q });
  k.solid([wall, h, d + wall], at((w + wall) / 2, h / 2, -wall / 2), rock, { q });
  k.solid([w, h, wall], at(0, h / 2, -(d + wall) / 2), rock, { q });
  k.solid([w + wall * 2 + 0.4, roof, d + wall + 0.4], at(0, h + roof / 2, -wall / 2), "#174850", { q });
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    k.solid([0.5 + i * 0.07, 0.45, 0.6], at(side * (w / 2 + wall + 0.15), h + roof + 0.1 - i * 0.05, -d / 2 + i * 0.6), "#174850", { q, collide: false });
  }
  const glow = new MeshBasicMaterial({ color: "#8ff7e4" });
  for (const [x, dz] of [[-0.9, -0.9], [1, -0.7], [0.6, 0.6]]) {
    const bead = new Mesh(new SphereGeometry(0.12, 6, 4), glow);
    bead.position.copy(at(x, 0.12, dz));
    k.group.add(bead);
  }
  const light = new PointLight("#8ff7e4", 6, 7, 2);
  light.position.copy(at(0, 1.2, -0.4));
  k.group.add(light);
  k.spot("inside-grotto", { center: radial(phi, R_WALL - 0.6, z - 0.3), size: new Vector3(2.4, 2.4, d - 0.4) }, at(0.5, 0.5, -0.6), { up: inward(phi) });
}

export function mountHidden(host: Host) {
  return mountSpots(host, jar, cork, grotto);
}
