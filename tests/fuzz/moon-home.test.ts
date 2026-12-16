// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { pocket } from "../../src/pocket";
import { FIND } from "../../src/worlds/moon/finds/defs";
import { RADIUS, SPAWN, surfaceRadius } from "../../src/worlds/moon/terrain";
import { fresh } from "./places/moon-stage";

const moonlet = () => {
  const m = (window as unknown as { __moon: { moonlet(): number[] } }).__moon.moonlet();
  return new Vector3(m[0], m[1], m[2]);
};

describe("leaving and the little moon", () => {
  it("walking back into the ring you landed in and standing there lifts you home", () => {
    const s = fresh("none");
    const spawn = new Vector3(...SPAWN).multiplyScalar(surfaceRadius(SPAWN));
    const out = new Vector3(...SPAWN).multiplyScalar(RADIUS).add(new Vector3(4, 0, 2));
    const away = s.w.walkTo(out, 0.6, 10);
    const armed = s.p.status!().home;
    const back = s.w.walkTo(spawn, 0.4, 10);
    const left = s.w.wait(5, () => s.p.realm.handoffs.length > 0);
    const h = s.p.realm.handoffs[0] as { route: string; h: { edge: string } } | undefined;
    console.log("HOME", { away, armed, back, left, h, violation: s.w.violation });
    s.p.dispose();
    expect([away, armed, back, left, h?.route, h?.h.edge]).toEqual([true, "armed", true, true, "/", "card"]);
  });

  it("clicking the little moon from far off makes it flare and gives Tag, without touching it", () => {
    const s = fresh("none");
    let tagged = false;
    let far = 0;
    let clean = false;
    s.w.wait(80, () => {
      const m = moonlet();
      const d = m.distanceTo(s.p.state()!.feet);
      if (d > 8 && d < 60) {
        s.w.face(m);
        const plants = s.p.status!().plants;
        s.p.mouse!("down");
        s.w.tick(true);
        s.p.mouse!("up");
        if (Number(s.p.status!().tags) > 0) {
          far = d;
          tagged = true;
          clean = s.p.status!().plants === plants;
        }
      }
      return tagged;
    });
    console.log("MOONLET click", { tagged, far: far.toFixed(1), tags: s.p.status!().tags, found: pocket.found(FIND.orbit), clean });
    const found = pocket.found(FIND.orbit);
    s.p.dispose();
    expect([tagged, found, clean]).toEqual([true, true, true]);
    expect(far).toBeGreaterThan(8);
  });

  it("a rock in view glints within a few seconds of landing", () => {
    const s = fresh("none");
    const probe = (window as unknown as { __moon: { glint(): { on: number | null; shown: number } } }).__moon;
    let peak = 0;
    let rock: number | null = null;
    s.w.wait(4, () => {
      const g = probe.glint();
      if (g.shown > peak) [peak, rock] = [g.shown, g.on];
      return false;
    });
    console.log("GLINT", { peak, rock });
    s.p.dispose();
    expect(rock).not.toBeNull();
    expect(peak).toBeGreaterThan(0.8);
  });
});
