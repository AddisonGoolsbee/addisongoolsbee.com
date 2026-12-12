import { Group, Vector3 } from "three";
import type { Body } from "../../src/engine/physics3d";
import { createJug } from "../../src/engine/props/jug";
import { OMEGA, R_WATER, rOf, radial, standing } from "../../src/worlds/inside/layout";
import type { InsidePhysics } from "../../src/worlds/inside/physics";
import type { Sim } from "./hidden-harness";

const FULL = 0.55;
const HEAVY_SINK = 2.2;
const LIFT = 3.6;

export function water(s: Sim, p: InsidePhysics, jugAt: { phi: number; z: number; fill: number }) {
  const { world, character, grabber } = s;
  const jug = createJug(world, new Group(), { position: radial(jugAt.phi, R_WATER + 0.01, jugAt.z), quaternion: standing(jugAt.phi), fill: jugAt.fill, capped: true, name: "test-jug" });
  const base = character.o.speed;
  const sunk = new Set<Body>();
  let under = false;
  const heavy = () => grabber.held === jug.body && jug.fill > FULL;
  const sink = (b: Body, on: boolean) => {
    for (const t of p.tiles) world.ignorePair(b, t.body, on);
    if (on) sunk.add(b);
    else sunk.delete(b);
  };
  const setUnder = (on: boolean) => {
    if (on === under) return;
    under = on;
    for (const t of p.tiles) character.setIgnored(t.body, on);
    sink(character.body, on);
    if (on && grabber.held && !sunk.has(grabber.held)) sink(grabber.held, true);
    character.o.speed = on ? base * 0.5 : base;
  };
  const out = new Vector3();
  const buoy = (b: Body, h: number, lift: number, wet: number) => {
    const r = rOf(b.position);
    if (r < 1e-3) return;
    out.set(b.position.x / r, b.position.y / r, 0);
    const vr = b.velocity.dot(out);
    b.velocity.addScaledVector(out, -(OMEGA * OMEGA * r + lift) * h * wet);
    b.velocity.addScaledVector(out, -vr * (1 - Math.exp(-2.4 * h)) * wet);
    b.velocity.multiplyScalar(1 - (1 - Math.exp(-0.8 * h)) * wet);
  };
  world.onStep((h) => {
    if (!under && heavy() && character.grounded && character.ground?.body?.name === "water") setUnder(true);
    if (under) {
      const feet = rOf(character.feet);
      const wet = feet > R_WATER - 0.3 ? 1 : 0;
      buoy(character.body, h, heavy() ? -HEAVY_SINK : LIFT, wet);
      if (!heavy() && character.grounded && !character.launched) character.launch(character.body.velocity.clone().addScaledVector(character.up, 2.2), 0.5);
      if (!heavy() && feet < R_WATER - 0.25) setUnder(false);
    }
    for (const b of sunk) {
      if (b === character.body) continue;
      const r = rOf(b.position);
      const wet = r > R_WATER - b.radius - 0.12 ? 1 : 0;
      if (!b.held) buoy(b, h, jug.fill > FULL ? -1.4 : 3, wet);
      if (!(b.held && under) && r < R_WATER - b.radius - 0.08) sink(b, false);
    }
  });
  return { jug, get under() {
    return under;
  } };
}
