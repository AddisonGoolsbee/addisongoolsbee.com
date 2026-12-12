import { AdditiveBlending, BoxGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3 } from "three";
import { box, planet, sphere, type GravityField } from "../../../engine/physics3d";
import { color, faceted, paint, rock } from "../../../engine/style";
import { orient } from "../kit/art";
import { frame, lift } from "../kit/place";
import type { Builder, Spot } from "../kit/types";
import type { darkness } from "./lodestone-lamps";

type Dark = ReturnType<typeof darkness>;
type Point = Extract<GravityField, { kind: "point" }>;

export interface StoneOptions {
  center: Vector3;
  up: Vector3;
  radius: number;
  pull: number;
  hold: number;
  reach: number;
  tint: string;
  seed: number;
  light: number;
  filings?: Spot;
}

export interface Stone {
  center: Vector3;
  up: Vector3;
  radius: number;
  field: Point;
  pull: number;
  on: boolean;
  warn: boolean;
  set(on: boolean): void;
}

const dim = new Color(color("ink"));

export function stone(b: Builder, dark: Dark, o: StoneOptions, wake: { wake(): void }[] = []): Stone {
  const field = b.field(planet(o.center.clone(), o.radius + o.hold, 0, o.radius + o.reach, b.planet.id)) as Point;
  b.still(sphere(o.radius), o.center);
  const g = rock(o.radius, o.seed, 1, 0.1, 1);
  paint(g, "muted", 0.12, (p) => (Math.sin(p.x * 3.1 + o.seed) * Math.sin(p.z * 2.7) > 0.55 ? color("dusk") : null));
  const lump = new Mesh(g, dark.lamp("#ffffff", { vertexColors: true, rim: 0.5 }));
  lump.position.copy(o.center);
  b.add(lump);

  const view = new Group();
  orient(view, { at: o.center, up: o.up });
  const tint = color(o.tint);
  const bandMat = new MeshBasicMaterial({ color: dim.clone() });
  for (const [tilt, scale] of [
    [0, 1.05],
    [1.1, 0.98],
  ]) {
    const band = new Mesh(new TorusGeometry(o.radius * scale, 0.06 + o.radius * 0.02, 3, 16), bandMat);
    band.rotation.x = Math.PI / 2 + tilt;
    view.add(band);
  }
  const shellMat = new MeshBasicMaterial({ color: tint, wireframe: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  const shell = new Mesh(new IcosahedronGeometry(o.radius + o.hold + 0.3, 1), shellMat);
  view.add(shell);
  b.add(view);

  const sticks: Group[] = [];
  if (o.filings) {
    const bed = new Group();
    orient(bed, o.filings);
    const geo = new BoxGeometry(0.05, 0.34, 0.05).translate(0, 0.17, 0);
    const mat = dark.lamp("muted", { glow: 0.04 });
    for (let i = 0; i < 14; i++) {
      const a = i * 2.399;
      const rr = 0.45 + 0.75 * ((i * 7) % 14) / 14;
      const yaw = new Group();
      yaw.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      yaw.rotation.y = Math.PI / 2 - a;
      const tiltG = new Group();
      tiltG.add(new Mesh(geo, mat));
      yaw.add(tiltG);
      bed.add(yaw);
      sticks.push(tiltG);
    }
    b.add(bed);
  }

  const light = dark.lights[o.light];
  const lightAt = o.center.clone().addScaledVector(o.up, -(o.radius + 0.7));
  let k = 0;
  let spin = 0;
  const s: Stone = {
    center: o.center,
    up: o.up,
    radius: o.radius,
    field,
    pull: o.pull,
    on: false,
    warn: false,
    set(next) {
      if (next === s.on) return;
      s.on = next;
      field.strength = next ? o.pull : 0;
      for (const w of wake) w.wake();
    },
  };

  b.frame((dt, t) => {
    const flicker = s.warn && !b.reduced && Math.sin(t * 40) > 0 ? 0.35 : 1;
    k += ((s.on ? 1 : 0) - k) * Math.min(1, dt * 8);
    bandMat.color.copy(dim).lerp(tint, k * flicker);
    shellMat.opacity = 0.22 * k * flicker;
    if (!b.reduced) spin += dt * 0.6 * k;
    shell.rotation.y = spin;
    if (k > 0.05) light.copy(lightAt);
    else light.set(0, 0, 0);
    if (sticks.length) for (const st of sticks) st.rotation.x = 1.45 - 1.7 * k;
  });
  return s;
}

export interface Stud {
  top: Vector3;
  press(): void;
}

export function stud(b: Builder, dark: Dark, spot: Spot, tint: string): Stud {
  const q = frame(spot.up);
  b.still(box(0.62, 0.16, 0.62), spot.at.clone().addScaledVector(spot.up, 0.08), q);
  const g = new Group();
  orient(g, spot);
  const base = new Mesh(paint(faceted(new CylinderGeometry(0.34, 0.4, 0.16, 6).translate(0, 0.08, 0)), "muted", 0.1), dark.lamp("#ffffff", { vertexColors: true, rim: 0.4 }));
  const cap = new Mesh(new CylinderGeometry(0.2, 0.24, 0.12, 6).translate(0, 0.06, 0), new MeshBasicMaterial({ color: color(tint) }));
  cap.position.y = 0.16;
  g.add(base, cap);
  b.add(g);
  let press = 0;
  b.frame((dt) => {
    press = Math.max(0, press - dt * 3);
    cap.scale.y = 1 - 0.7 * press;
  });
  return { top: lift(spot, 0.16).at, press: () => void (press = 1) };
}

export function flip(b: Builder, stones: Stone[]) {
  const g = new Vector3();
  const axis = new Vector3();
  const q = new Quaternion();
  b.step(() => {
    const ch = b.character;
    const p = ch.body.position;
    if (!stones.some((s) => s.on && p.distanceTo(s.center) < s.field.range)) return;
    const len = b.world.gravityAt(p, g).length();
    if (len < 0.5 || ch.up.dot(g) < len * 0.985) return;
    q.setFromAxisAngle(axis.crossVectors(ch.up, ch.forward).normalize(), 0.15);
    ch.up.applyQuaternion(q);
    ch.forward.applyQuaternion(q);
  });
}
