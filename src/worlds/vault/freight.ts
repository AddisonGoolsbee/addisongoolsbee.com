import * as THREE from "three";
import { palette } from "../../palette";
import { Builder, color, litMaterial } from "./geo";
import { CABINET } from "./layout";

export const FREIGHT = { seat: 1.5, eye: 1.2, tubeR: 0.56, ringGap: 0.9, length: 16, board: 0.7, rise: 7, cut: 2.3 };

const CEILING = CABINET.y0 + CABINET.h;

export function freightRide(t: number) {
  const r = Math.max(0, t - FREIGHT.board);
  return { y: CABINET.y0 + 0.5 * FREIGHT.rise * r * r, v: FREIGHT.rise * r };
}

export function buildCapsule() {
  const b = new Builder();
  const brass = color(palette.gold);
  const shell = color("#232c4a");
  b.cylinder([0, 0, 0], 0.48, 0.48, 0.08, 16, shell, { caps: true });
  b.cylinder([0, 0.08, 0], 0.49, 0.49, 0.03, 16, brass, { caps: true });
  b.cylinder([0, 1.98, 0], 0.48, 0.48, 0.06, 16, shell, { caps: true });
  for (const a of [0, Math.PI, Math.PI / 2]) {
    const x = Math.cos(a) * 0.44;
    const z = Math.sin(a) * 0.44;
    b.box([x - 0.03, 0.08, z - 0.03], [x + 0.03, 2.0, z + 0.03], brass);
  }
  b.box([-0.26, 0.08, 0.1], [0.26, 0.5, 0.42], shell);
  b.box([-0.26, 0.5, 0.34], [0.26, 1.3, 0.42], shell);
  b.box([-0.22, 0.5, 0.14], [0.22, 0.56, 0.38], color(palette.turquoise));
  const group = new THREE.Group();
  group.add(new THREE.Mesh(b.geometry(), litMaterial()));
  return group;
}

export function buildFreightTube() {
  const group = new THREE.Group();
  const lining = new THREE.Mesh(
    new THREE.CylinderGeometry(FREIGHT.tubeR, FREIGHT.tubeR, FREIGHT.length, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: "#0b0f24", side: THREE.BackSide }),
  );
  lining.position.y = CEILING + FREIGHT.length / 2;
  group.add(lining);
  const tones = [palette.turquoise, palette.gold, palette.berry];
  for (let i = 0, y = CEILING + 0.4; y < CEILING + FREIGHT.length; i++, y += FREIGHT.ringGap) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(FREIGHT.tubeR - 0.02, 0.025, 4, 20), new THREE.MeshBasicMaterial({ color: tones[i % 3] }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
  }
  return group;
}
