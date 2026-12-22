// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { FIND } from "../../src/worlds/moon/finds/defs";
import { climbToRoof, fresh, toLoft } from "./places/moon-stage";

describe("moon price tag from spawn", () => {
  it("jumping onto the catwalk railing, up onto the room front and roof, and walking to the price tag by its id reaches and takes it", () => {
    const s = fresh("all-but-backstage");
    const loft = toLoft(s);
    const tag = s.target("price-tag");
    const tagAt = () => s.w.point(tag);
    const { ok: climbed, route } = climbToRoof(s);
    const reached = climbed && s.w.walkTo(tagAt(), 1.4, 60);
    const took = reached && s.w.use(tag) && s.w.wait(1, () => pocket.has(FIND.tag));
    console.log("price tag", { ...loft, route, reached, took, feet: s.p.state()!.feet.toArray().map((n) => n.toFixed(2)), tag: tagAt().toArray().map((n) => n.toFixed(2)), violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([loft.walked, loft.used, loft.up, reached, took]).toEqual([true, true, true, true, true]);
  });
});
