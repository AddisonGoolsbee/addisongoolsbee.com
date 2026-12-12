import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, Quaternion, Vector3 } from "three";
import { hash } from "../../../engine/style";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { END_Z } from "../layout";

export const GLASS: [number, number, number, number][] = [
  [5.2, 6.8, END_Z - 4.8, END_Z + 0.2],
  [0.4, 6.8, END_Z - 4.8, END_Z - 3.8],
  [0.4, 2.4, END_Z - 4.8, END_Z - 2.8],
];
export const LEDGE = new Vector3(1.4, 0, END_Z - 3.8);

export const DEN = { x0: 8.2, x1: 11.8, z0: 12, z1: 14.4, wall: 1.2, h: 2.4, door: 13.2 };

function edge(k: Kit) {
  const pane = new MeshStandardMaterial({ color: "#e8edff", transparent: true, opacity: 0.035, roughness: 0.05, depthWrite: false });
  for (const [x0, x1, z0, z1] of GLASS) k.solid([x1 - x0, 0.1, z1 - z0], new Vector3((x0 + x1) / 2, -0.05, (z0 + z1) / 2), "#e8edff", { material: pane, outline: false, friction: 0.9 });
  const [, , , front] = GLASS[2];
  k.solid([2.4, 2.6, 0.06], new Vector3(1.4, 1.3, front + 0.03), "#e8edff", { material: pane, outline: false });
  k.solid([0.06, 2.6, 1], new Vector3(2.4 + 0.03, 1.3, front - 0.5), "#e8edff", { material: pane, outline: false });
  const dust = new MeshBasicMaterial({ color: "#8d8a86", transparent: true, opacity: 0.55, depthWrite: false });
  for (let i = 0; i < 26; i++) {
    const [x0, x1, z0, z1] = GLASS[i % GLASS.length];
    const m = new Mesh(new BoxGeometry(0.05 + hash(i, 1, 9) * 0.06, 0.004, 0.05 + hash(i, 2, 9) * 0.06), dust);
    m.position.set(x0 + 0.1 + hash(i, 3, 9) * (x1 - x0 - 0.2), 0.003, z0 + 0.1 + hash(i, 4, 9) * (z1 - z0 - 0.2));
    if (m.position.z < END_Z) k.group.add(m);
  }
  const [x0, x1, z0, z1] = GLASS[2];
  k.spot("lost-void", { center: new Vector3((x0 + x1) / 2, 0.4, z0 + 1), size: new Vector3(x1 - x0, 1, 2) }, LEDGE.clone().setY(0.6));
}

function den(k: Kit) {
  const { x0, x1, z0, z1, wall, h, door } = DEN;
  const ink = "#c9a06a";
  const crate = (size: [number, number, number], at: Vector3, seed: number) => {
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (hash(seed, 3, 5) - 0.5) * 0.16);
    const tint = hash(seed, 1, 5) > 0.5 ? ink : "#b88d58";
    k.solid(size, at, tint, { q, collide: false });
  };
  const hidden = { visible: false } as const;
  const W = x0 - wall;
  const E = x1 + wall;
  const S = z0 - wall;
  k.solid([E - W, h, wall], new Vector3((W + E) / 2, h / 2, z0 - wall / 2), ink, hidden);
  k.solid([E - W, h, 16 - z1], new Vector3((W + E) / 2, h / 2, (z1 + 16) / 2), ink, hidden);
  k.solid([wall, h, z1 - z0], new Vector3(x1 + wall / 2, h / 2, (z0 + z1) / 2), ink, hidden);
  k.solid([wall, h, door - z0], new Vector3(x0 - wall / 2, h / 2, (z0 + door) / 2), ink, hidden);
  k.solid([E - W + 0.2, 0.9, 16 - S + 0.1], new Vector3((W + E) / 2, h + 0.45, (S + 16) / 2), ink, hidden);
  let seed = 0;
  for (let y = 0.6; y < h; y += 1.2)
    for (let z = S + 0.6; z < 16; z += 1.2)
      for (let x = W + 0.6; x < E; x += 1.2) {
        const rim = x < x0 || x > x1 || z < z0 || z > z1;
        if (rim) crate([1.15, 1.15, 1.15], new Vector3(x, y, z), seed++);
      }
  for (let z = S + 0.6; z < 16; z += 1.4)
    for (let x = W + 0.7; x < E; x += 1.4) if (hash(x, z, 2) > 0.25) crate([1.3, 0.85, 1.3], new Vector3(x, h + 0.45, z), seed++);
  const glow = new MeshBasicMaterial({ color: "#ffd98a" });
  for (const [x, z] of [
    [x0 + 0.4, z0 + 0.3],
    [x1 - 0.8, z1 - 0.2],
  ]) {
    const seam = new Mesh(new BoxGeometry(0.5, 0.04, 0.08), glow);
    seam.position.set(x, h + 0.92, z);
    k.group.add(seam);
  }
  const lamp = new Mesh(new BoxGeometry(0.16, 0.22, 0.16), glow);
  lamp.position.set(x1 - 0.5, 0.95, z1 - 0.5);
  k.group.add(lamp);
  const light = new PointLight("#ffd98a", 4, 4.5, 2);
  light.position.copy(lamp.position);
  k.group.add(light);
  k.solid([0.9, 0.7, 0.9], new Vector3(x1 - 0.5, 0.35, z1 - 0.5), "#8a5a35");
  k.spot("lost-den", { center: new Vector3((x0 + x1) / 2, 0.5, (z0 + z1) / 2), size: new Vector3(x1 - x0, 1.2, z1 - z0) }, new Vector3((x0 + x1) / 2, 0.9, (z0 + z1) / 2));
}

export function mountHidden(host: Host) {
  return mountSpots(host, edge, den);
}
