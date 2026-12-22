// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3, type Object3D } from "three";
import { SLOSH, onHandle, sloshAt } from "../../src/worlds/galaxy/planets/ewer";
import { run, setup, stand, tick, type S } from "./galaxy-c-kit";

const named = (s: S, name: string) => {
  let out: Object3D | undefined;
  s.scene.traverse((o) => {
    if (o.name === name) out = o;
  });
  return out!;
};

type Case = { t: number; side: number; turn: number; hold: number; sprint: boolean };
type Result = Case & { phase: number; off: number; landed: number; died: number; warned: number; dark: boolean; land?: Vector3; dead?: Vector3; speed?: number };

function jump(s: S, c: Case, warn: Object3D): Result {
  stand(s, "ewer", onHandle(c.t, c.side * 0.7), 0.25);
  const up = s.character.up.clone();
  const out = onHandle(c.t, c.side * 8).at.clone().sub(s.character.feet).projectOnPlane(up).normalize().applyAxisAngle(up, (c.turn * Math.PI) / 180);
  const ch = s.character;
  ch.yaw = Math.atan2(ch.forward.clone().cross(out).dot(up), ch.forward.dot(out));
  const r: Result = { ...c, phase: s.runtime.t, off: -1, landed: -1, died: -1, warned: -1, dark: true };
  const t0 = s.runtime.t;
  const eye = new Vector3();
  for (let i = 0; i < 60 * 5; i++) {
    const t = s.runtime.t - t0;
    tick(s, { z: 1, run: c.sprint, jump: t < c.hold });
    eye.copy(ch.feet).addScaledVector(ch.up, 2.5).addScaledVector(ch.forward, -4);
    s.runtime.frame(1 / 60, eye);
    const air = !ch.grounded;
    if (air && r.off < 0) r.off = t;
    if (r.off >= 0 && !air && r.landed < 0) {
      r.landed = t;
      r.land = ch.feet.clone();
      r.speed = ch.body.velocity.clone().projectOnPlane(ch.up).length();
    }
    if (air && warn.visible) {
      r.dark = false;
      if (r.warned < 0) r.warned = t;
    }
    if (s.runtime.dying) {
      r.died = t;
      r.dead = ch.feet.clone();
      break;
    }
    if (r.landed >= 0 && t > r.landed + 0.6) break;
  }
  run(s, 0.4);
  return r;
}

describe("Ewer shelf jumps", () => {
  it("warns every jump off the shelf that lands in the sea: ripples show in the air before the landing, whatever the spot, heading, hold or tide", () => {
    const s = setup();
    const warn = named(s, "ewer-tide-warn");
    const all: Result[] = [];
    for (const pause of [0.37, 0.61])
      for (const t of [0.38, 0.41, 0.44, 0.47])
        for (const side of [-1, 1])
          for (const turn of [-40, -20, 0, 20, 40])
            for (const hold of [0.1, 0.25, 0.4])
              for (const sprint of [false, true]) {
                run(s, pause);
                all.push(jump(s, { t, side, turn, hold, sprint }, warn));
              }
    const wet = all.filter((r) => r.died >= 0 && (r.landed < 0 || r.died - r.landed < 0.5));
    const dark = wet.filter((r) => r.dark && r.died > 0.05);
    console.log(`DRY sweep ${all.length} jumps, ${wet.length} straight into the sea, ${dark.length} with no warning in the air`);
    for (const r of dark) {
      const w = sloshAt(r.phase + r.landed, false);
      const d = sloshAt(r.phase + r.died, false);
      console.log(`DARK t ${r.t} side ${r.side} turn ${r.turn} hold ${r.hold} sprint ${r.sprint} phase ${(r.phase % SLOSH.period).toFixed(2)} landed ${r.landed.toFixed(2)} died ${r.died.toFixed(2)} speed ${r.speed?.toFixed(2)} depth at landing ${r.land ? (w.radius - SLOSH.sunk - r.land.distanceTo(w.center)).toFixed(2) : "-"} at death ${r.dead ? (d.radius - SLOSH.sunk - r.dead.distanceTo(d.center)).toFixed(2) : "-"} slid ${r.dead && r.land ? r.dead.distanceTo(r.land).toFixed(2) : "-"}`);
    }
    expect(wet.length, "jumps that land straight in the sea").toBeGreaterThan(all.length / 4);
    expect(dark.map((r) => `t ${r.t} side ${r.side} turn ${r.turn} hold ${r.hold}${r.sprint ? " sprint" : ""}`), "jumps into the sea with no ripples in the air").toEqual([]);
  });
});
