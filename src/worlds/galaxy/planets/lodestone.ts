import { Mesh, OctahedronGeometry, Vector3 } from "three";
import { sphere, zone } from "../../../engine/physics3d";
import { color, hash, paint, rock } from "../../../engine/style";
import { orient } from "../kit/art";
import { poleFrame } from "../kit/c-frame";
import { G, beside, facing, lift, mix, on } from "../kit/place";
import { WARPS, warp } from "./warp";
import type { Planet } from "../kit/types";
import { INKWELL, LODESTONE, SPOKE, TICK } from "../layout";
import { darkness } from "./lodestone-lamps";
import { stone, stud, type Stone } from "./lodestone-magnet";

const c = LODESTONE.center;
const r = LODESTONE.radius;
const Y = new Vector3(0, 1, 0);

export const BEAT = { period: 5, on: 3, warn: 0.6 };
export const RUNG = { period: 4, on: 2.4, overlap: 0.4, warn: 0.6 };
export const CALL = { window: 8, warn: 1.6 };

const homeDir = facing(c, INKWELL.center, 0.4);
const onDir = facing(c, TICK.center, 0.4);
const tower = mix([homeDir, -1], [onDir, -1], [Y, 0.9]);
const F = poleFrame(c, r, tower, homeDir);

const A = { radius: 1.3, reach: 1.4, lift: 3.4 };
const RUNGS = { radius: 1.5, reach: 1.4, gap: 3.0, step: 1.1 };

const float = (center: Vector3, radius: number, reach: number) => ({ center, up: center.clone().sub(c).normalize(), radius, reach });

const aCenter = F.point(1.0, 0, A.lift + A.radius);
const r1 = F.point(0.55, 0.9, A.lift + RUNGS.radius);
const rungs = [r1];
for (let i = 1; i < 3; i++) {
  const p = rungs[i - 1];
  const up = p.clone().sub(c).normalize();
  const side = F.ey.clone().applyAxisAngle(up, i * 1.9).projectOnPlane(up).normalize();
  rungs.push(p.clone().addScaledVector(up, RUNGS.radius * 2 + RUNGS.gap).addScaledVector(side, RUNGS.step));
}
const r3 = rungs[2];
const r3Up = r3.clone().sub(c).normalize();
const anvilSide = F.ex.clone().negate().projectOnPlane(r3Up).normalize();
const anvilCenter = r3.clone().addScaledVector(r3Up, RUNGS.radius + 3.5).addScaledVector(anvilSide, 6);

export const LODE = {
  tower,
  frame: F,
  a: float(aCenter, A.radius, A.reach),
  rungs: rungs.map((p) => float(p, RUNGS.radius, RUNGS.reach)),
  anvil: { ...float(anvilCenter, 2.2, 3.2), side: anvilSide },
  stud: on(r3, RUNGS.radius, r3Up),
};

export const rungLit = (i: number, t: number) => {
  const u = ((t % RUNG.period) + RUNG.period) % RUNG.period;
  const start = i % 2 === 0 ? 0 : RUNG.period / 2;
  const k = (((u - start) % RUNG.period) + RUNG.period) % RUNG.period;
  return { on: k < RUNG.on, warn: k > RUNG.on - RUNG.warn && k < RUNG.on };
};

export const lodestone: Planet = {
  id: "lodestone",
  name: "Lodestone",
  region: "inkwell",
  center: c,
  size: r,
  dark: true,
  build(b) {
    b.zone(zone.sphere(c, r, { g: G, range: 28, name: "lodestone" }));
    b.still(sphere(r), c);
    const dark = darkness(b, c, r + 18);
    const g = rock(r, 13.3, 2, 0.04, 1);
    paint(g, "dusk", 0.14, (p) => {
      const vein = Math.sin(p.x * 1.1 + p.y * 0.5) * Math.sin(p.z * 1.3 - p.y * 0.4);
      return vein > 0.72 ? color("gold-deep") : vein < -0.6 ? color("muted") : null;
    });
    const ground = new Mesh(g, dark.lamp("#ffffff", { vertexColors: true, rim: 0.55 }));
    ground.position.copy(c);
    b.add(ground);
    b.target({ id: "lodestone-ground", object: ground });

    b.bloom({ id: "lodestone-home", pad: on(c, r, homeDir), to: "inkwell:lodestone", tint: "portal" });
    b.arrival(b.spot("inkwell", beside(c, r, homeDir, 1.9)));
    b.bloom({ id: "lodestone-on", pad: on(c, r, onDir), to: "tick:lodestone", tint: "crystal" });
    b.bloom({ id: "lodestone-spoke", pad: on(c, r, facing(c, SPOKE.center, 0.4)), to: "spoke:lodestone", tint: "moon" });
    b.spot("tick", beside(c, r, onDir, 1.8));

    const crystal = new OctahedronGeometry(0.22, 0).scale(0.7, 1.6, 0.7);
    const crystalMat = dark.lamp("portal", { glow: 0.06 });
    const below = LODE.rungs.map((s) => s.up);
    for (let i = 0; i < 30; i++) {
      const u = hash(i, 4.4, 1) * 2 - 1;
      const a = hash(2, i, 9) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (d.dot(homeDir) > 0.85 || d.dot(onDir) > 0.85 || d.dot(LODE.a.up) > 0.9 || below.some((x) => d.dot(x) > 0.97)) continue;
      const m = new Mesh(crystal, crystalMat);
      orient(m, on(c, r, d), -0.05, i);
      m.rotation.x += 0.3 * Math.sin(i);
      m.scale.setScalar(0.8 + hash(i, 1, 1) * 1.1);
      b.add(m);
    }

    const pebbleGeo = rock(0.2, 3.3, 0, 0.3, 0.8);
    const pebbleMat = dark.lamp("muted", { glow: 0.05, rim: 0.4 });
    const aFoot = on(c, r, LODE.a.up);
    const pebbles = [-1, 0, 1].map((k) => {
      const d = mix([LODE.a.up, 1], [F.ey, 0.09 * k], [F.ex, 0.07 * (k === 0 ? -1 : 0.6)]);
      const m = new Mesh(pebbleGeo, pebbleMat);
      orient(m, on(c, r, d), 0.2, k);
      b.add(m);
      const body = b.body({ shape: sphere(0.2), position: m.position.clone(), mass: 1.5, friction: 0.9, restitution: 0.1, angularDamping: 0.6, name: "lodestone-pebble", sleeping: true });
      b.world.bind(body, m);
      b.loose(body, m, "Iron pebble");
      return body;
    });

    const a = stone(b, dark, { ...LODE.a, tint: "crystal", seed: 2.1, light: 0, filings: aFoot }, pebbles);
    const tints = ["seafoam", "gold", "seafoam"];
    const rungStones: Stone[] = LODE.rungs.map((s, i) => stone(b, dark, { ...s, tint: tints[i], seed: 3.3 + i * 1.7, light: i === 2 ? null : i + 1, filings: i === 0 ? on(c, r, s.up) : undefined }));
    const anvil = stone(b, dark, { ...LODE.anvil, tint: "berry", seed: 6.2, light: 3 });
    const button = stud(b, dark, LODE.stud, "berry");
    let called = 0;
    b.pound((p) => {
      if (p.distanceTo(button.top) > 0.95) return;
      button.press();
      called = CALL.window;
      b.note("lodestone:call");
    });

    b.step(({ t, h }) => {
      const phase = t % BEAT.period;
      a.set(phase < BEAT.on);
      a.warn = phase > BEAT.on - BEAT.warn && phase < BEAT.on;
      rungStones.forEach((s, i) => {
        const l = rungLit(i, t);
        s.set(l.on);
        s.warn = l.warn;
      });
      called = Math.max(0, called - h);
      anvil.set(called > 0);
      anvil.warn = called > 0 && called < CALL.warn;
    });
    b.reset(() => {
      called = 0;
      anvil.set(false);
    });
    b.status(() => ({ lodestoneA: a.on, lodestoneRungs: rungStones.map((s) => (s.on ? 1 : 0)).join(""), lodestoneAnvil: anvil.on, lodestoneCall: Number(called.toFixed(1)) }));

    warp(b, WARPS.lodestone);
    const top = (s: { center: Vector3; radius: number; up: Vector3 }) => on(s.center, s.radius, s.up);
    const [s1, s2] = LODE.rungs;
    b.glint(top(LODE.a));
    b.glint(on(s2.center, s2.radius, s2.up.clone().negate()));
    b.glint({ at: r3.clone().lerp(anvilCenter, 0.5).addScaledVector(r3Up, 0.4), up: r3Up.clone() });
    b.glint(on(anvilCenter, LODE.anvil.radius, LODE.anvil.up.clone().negate()));
    b.glint(on(c, r, F.axis.clone().negate()));
    b.beacon("lodestone", "Lodestone", lift(on(anvilCenter, LODE.anvil.radius, mix([LODE.anvil.up, 1], [anvilSide, 0.6])), -0.02));
    b.checkpoint(on(c, r, mix([s1.up, 1], [LODE.a.up, 1.2])));
  },
};
