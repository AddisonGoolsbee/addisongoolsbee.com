import { BoxGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, Quaternion, Vector3 } from "three";
import { convexGeometry } from "../../../engine/physics3d";
import { hash } from "../../../engine/style";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { CHUTE, END_Z, FLOOR } from "../layout";

export const GLASS: [number, number, number, number][] = [
  [5.2, 6.8, END_Z - 4.8, END_Z + 0.2],
  [1.4, 6.8, END_Z - 4.8, END_Z - 3.8],
  [1.4, 3.4, END_Z - 4.8, END_Z - 2.8],
];
export const LEDGE = new Vector3(2.4, 0, END_Z - 3.8);

export const DEN = { x0: 8.2, x1: 11.8, z0: 12, z1: 14.4, wall: 1.2, h: 2.4, door: 13.2 };

function edge(k: Kit) {
  const pane = new MeshStandardMaterial({ color: "#e8edff", transparent: true, opacity: 0.025, roughness: 0.05, depthWrite: false });
  for (const [x0, x1, z0, z1] of GLASS) k.solid([x1 - x0, 0.1, z1 - z0], new Vector3((x0 + x1) / 2, -0.05, (z0 + z1) / 2), "#e8edff", { material: pane, outline: false, friction: 0.9 });
  const [, , , front] = GLASS[2];
  k.solid([2.4, 2.6, 0.06], new Vector3(LEDGE.x, 1.3, front + 0.03), "#e8edff", { visible: false });
  k.solid([0.06, 2.6, 1], new Vector3(GLASS[2][1] + 0.03, 1.3, front - 0.5), "#e8edff", { visible: false });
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
  for (let z = S + 0.65; z < 16; z += 1.3)
    for (let x = W + 0.7; x < E; x += 1.4) if (hash(x, z, 2) > 0.25) crate([1.3, 0.85, 1.2], new Vector3(x, h + 0.45, z), seed++);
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

const Z = new Vector3(0, 0, 1);

export const SLIDE = { z: -14, w: 1.8, x: FLOOR.x0, bend: 2.5, drop: 2.5, radius: 5, steep: -Math.PI / 3, to: (55 * Math.PI) / 180, piece: 0.5 };

export function slidePath() {
  const { x, bend, drop, radius, steep, to, piece } = SLIDE;
  const out: { at: Vector3; angle: number; length: number; roof: boolean }[] = [];
  const p = new Vector3(x, 0, SLIDE.z);
  const push = (angle: number, length: number, roof: boolean) => {
    const t = new Vector3(-Math.cos(angle), Math.sin(angle), 0);
    out.push({ at: p.clone().addScaledVector(t, length / 2), angle, length, roof });
    p.addScaledVector(t, length);
  };
  const arc = (from: number, end: number, r: number, roof: (a: number) => boolean) => {
    const n = Math.ceil((Math.abs(end - from) * r) / piece);
    for (let i = 0; i < n; i++) {
      const angle = from + ((i + 0.5) / n) * (end - from);
      push(angle, (Math.abs(end - from) * r) / n, roof(angle));
    }
  };
  arc(0, steep, bend, () => true);
  push(steep, drop, true);
  arc(steep, to, radius, (a) => a < -0.35);
  return { pieces: out, lip: p.clone() };
}

export const LIP = slidePath().lip;
export const ISLAND = { x0: LIP.x - 7.6, x1: LIP.x - 2, z: SLIDE.z, d: 3.4, top: -4 };

function slide(k: Kit) {
  const { pieces } = slidePath();
  for (const { at, angle, length, roof } of pieces) {
    const t = new Vector3(-Math.cos(angle), Math.sin(angle), 0);
    const n = new Vector3(Math.sin(angle), Math.cos(angle), 0);
    const q = new Quaternion().setFromAxisAngle(Z, Math.PI - angle);
    k.solid([length + 1.2, 0.8, SLIDE.w], at.clone().addScaledVector(n, -0.4), "#b9c0cf", { q, outline: false, friction: 0 });
    const clear = 2.4;
    for (const s of [-1, 1]) k.solid([length + 0.06, roof ? clear : 0.3, 0.08], at.clone().addScaledVector(n, (roof ? clear : 0.3) / 2).add(new Vector3(0, 0, s * (SLIDE.w / 2 + 0.04))), "#8f96a8", { q, outline: false, friction: 0 });
    if (roof) k.solid([length + 0.5, 0.12, SLIDE.w + 0.16], at.clone().addScaledVector(n, clear + 0.06), "#b9c0cf", { q, outline: false, friction: 0 });
  }
  const { x0, x1, z, d, top } = ISLAND;
  const tints = ["#ff8fab", "#7aa2ff", "#ffcf3f", "#2fc6b3"];
  for (let i = 0; i < 4; i++) {
    const w = (x1 - x0) / 4;
    const h = 0.9 + hash(i, 7, 3) * 0.5;
    k.solid([w - 0.04, h, d], new Vector3(x0 + w * (i + 0.5), top - h / 2, z), tints[i]);
    k.solid([0.5, 0.12, 0.16], new Vector3(x0 + w * (i + 0.5), top + 0.06, z + d / 2 - 0.4), "#2a2f42", { collide: false, outline: false });
  }

  const zone = { min: new Vector3(LIP.x - 1, -6.8, SLIDE.z - SLIDE.w / 2 - 0.4), max: new Vector3(SLIDE.x + 0.2, 0.6, SLIDE.z + SLIDE.w / 2 + 0.4) };
  const c = k.character;
  let carried = 0;
  k.step((h) => {
    const f = c.body.position;
    const inChute = f.x > zone.min.x && f.x < zone.max.x && f.y > zone.min.y && f.y < zone.max.y && f.z > zone.min.z && f.z < zone.max.z;
    if (inChute && c.body.velocity.x < -0.5) carried = 2.5;
    else if (!inChute && carried > 0 && k.world.contacts(c.body).length > 0) carried = 0;
    if (carried <= 0) return;
    carried -= h;
    c.launch(c.body.velocity.clone(), (3 * h) / 0.85);
  });
  k.spot("lost-island", { center: new Vector3((x0 + x1) / 2, top + 0.5, z), size: new Vector3(x1 - x0, 1.2, d) }, new Vector3(x0 + 1.2, top + 0.55, z - 0.6));
}

export const DRUM = { x: CHUTE.x, z: CHUTE.z - 3.6, r: 1.05, h: 0.75 };
export const RACK = { x: CHUTE.x, y: 7.1, z: CHUTE.z - 1.35, w: 1.9, d: 1.6 };

function drum(k: Kit) {
  const { x, z, r, h } = DRUM;
  const shell = new CylinderGeometry(r, r, h, 16);
  const hull = convexGeometry(shell, 48);
  k.solid([0, 0, 0], new Vector3(x, h / 2, z).add(hull.center), "#d43c5a", { shape: hull.shape, geometry: shell });
  k.solid([0, 0, 0], new Vector3(x, h + 0.01, z), "#fff5dc", { geometry: new CylinderGeometry(r - 0.06, r - 0.06, 0.03, 16), collide: false, outline: false });
  for (const s of [-1, 1]) k.solid([0, 0, 0], new Vector3(x, h / 2 + s * (h / 2 - 0.05), z), "#ffcf3f", { geometry: new CylinderGeometry(r + 0.03, r + 0.03, 0.09, 16), collide: false, outline: false });
  const c = k.character;
  let vy = 0;
  let pressed = 1;
  let held = false;
  let late = { left: 0, boost: 0 };
  const kick = (up: number, time: number) => {
    const v = c.body.velocity.clone();
    v.y = up;
    c.launch(v, time);
  };
  k.step((dt) => {
    const edge = c.input.jump && !held;
    held = c.input.jump;
    pressed = edge ? 0 : pressed + dt;
    late.left -= dt;
    if (edge && late.left > 0) {
      kick(c.body.velocity.y + late.boost, 0.08);
      late.left = 0;
    }
    const f = c.feet;
    const over = Math.hypot(f.x - x, f.z - z) < r - 0.1 && f.y > h - 0.1 && f.y < h + 0.5;
    if (over && vy < -1.5) {
      const timed = Math.min(14, -vy * 0.9 + 3);
      const out = pressed < 0.18 ? timed : -vy * 0.6;
      if (timed > 2) {
        kick(Math.max(out, 2.2), 0.12);
        late = { left: pressed < 0.18 ? 0 : 0.14, boost: timed - Math.max(out, 2.2) };
        pressed = 1;
      }
    }
    vy = c.body.velocity.y;
  });
  const { y, w, d } = RACK;
  k.solid([w, 0.12, d], new Vector3(RACK.x, y - 0.06, RACK.z), "#8f96a8");
  for (const s of [-1, 1]) k.solid([0.06, 0.9, 0.06], new Vector3(RACK.x + s * (w / 2 - 0.05), y - 0.5, RACK.z + d / 2 - 0.1), "#3a4058", { collide: false, outline: false });
  k.solid([0.7, 0.45, 0.5], new Vector3(RACK.x - 0.5, y + 0.225, RACK.z + 0.45), "#b07a45");
  k.spot("lost-rack", { center: new Vector3(RACK.x, y + 0.5, RACK.z), size: new Vector3(w, 1.2, d) }, new Vector3(RACK.x + 0.45, y + 0.5, RACK.z - 0.2));
}

export function mountHidden(host: Host) {
  return mountSpots(host, edge, den, slide, drum);
}
