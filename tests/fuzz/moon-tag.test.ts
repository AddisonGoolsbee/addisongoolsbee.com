import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { pocket } from "../../src/pocket";
import { FIND } from "../../src/worlds/moon/finds/defs";
import { ROOM } from "../../src/worlds/moon/finds/stage";
import { LOFT } from "../../src/worlds/moon/scene/loft";
import { fresh, stageFrame, toLoft } from "./places/moon-stage";

const ROOF = LOFT.deck + ROOM.height + ROOM.wall;

describe("moon price tag from spawn", () => {
  it("climbing the crate stacks onto the room roof and walking to the price tag by its id reaches and takes it", () => {
    const s = fresh("all-but-backstage");
    const loft = toLoft(s);
    const tag = s.target("price-tag");
    const tagAt = () => s.w.point(tag);
    const at = stageFrame(s);
    const x = -LOFT.half + 0.05 + ROOM.crate / 2;
    const c = ROOM.crate;
    const steps: [string, Vector3][] = [
      ["one crate", at(x, 0.72 + 2.5 * c, LOFT.deck + c + 0.1)],
      ["two crates", at(x, 0.72 + 1.5 * c, LOFT.deck + 2 * c + 0.1)],
      ["three crates", at(x, 0.72 + 0.5 * c, LOFT.deck + 3 * c + 0.1)],
      ["room roof", at(x, -1, ROOF + 0.1)],
      ["roof back edge", at(x, -LOFT.room - ROOM.wall + 0.2, ROOF + 0.1)],
    ];
    const route: Record<string, [boolean, number]> = {};
    for (const [name, point] of steps) {
      const ok = s.w.walkTo(point, 0.6, 15);
      route[name] = [ok, s.w.frame];
      if (!ok) break;
    }
    const climbed = steps.every(([name]) => route[name]?.[0]);
    const reached = climbed && s.w.walkTo(tagAt(), 1.4, 60);
    const took = reached && s.w.use(tag) && s.w.wait(1, () => pocket.has(FIND.tag));
    console.log("price tag", { ...loft, route, reached, took, feet: s.p.state()!.feet.toArray().map((n) => n.toFixed(2)), tag: tagAt().toArray().map((n) => n.toFixed(2)), violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([loft.walked, loft.used, loft.up, reached, took]).toEqual([true, true, true, true, true]);
  });
});
