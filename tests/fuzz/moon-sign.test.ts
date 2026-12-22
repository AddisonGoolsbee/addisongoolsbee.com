// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { FIND } from "../../src/worlds/moon/finds/defs";
import { ROOM } from "../../src/worlds/moon/finds/stage";
import { LOFT } from "../../src/worlds/moon/scene/loft";
import { RADIUS } from "../../src/worlds/moon/terrain";
import { climbToRoof, fresh, stageFrame, toLoft, v } from "./places/moon-stage";

type Sign = { corners: number[][]; lit: number };
const finds = () => (window as unknown as { __moon: { finds(): Sign } }).__moon.finds();

const climb = (s: ReturnType<typeof fresh>) => climbToRoof(s).ok && s.w.walkTo(stageFrame(s)(-0.5, -LOFT.room - ROOM.wall - 2, 0.2), 0.7, 20);

describe("the back of the howdy sign", () => {
  it("is walked from the loft to all four corner bulbs, which light by touch and give Marquee", () => {
    const s = fresh("none");
    const loft = toLoft(s);
    const up = climb(s);
    const route: string[] = [];
    for (const corner of finds().corners) {
      const ok = s.w.walkTo(v(corner), 0.9, 90);
      route.push(`${ok} lit ${finds().lit} at ${s.p.status!().place}`);
    }
    const marquee = pocket.found(FIND.marquee);
    const lit = finds().lit;
    console.log("SIGN corners", { ...loft, up, route, marquee, violation: s.w.violation, frames: s.w.frame, seconds: (s.w.frame / 60).toFixed(0) });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([loft.up, up, lit, marquee]).toEqual([true, true, 4, true]);
  });

  it("has edges: walking off the side lands you back on the moon, on your feet, with no invisible wall", () => {
    const s = fresh("none");
    toLoft(s);
    climb(s);
    const [, , c] = finds().corners;
    const corner = v(c);
    const beyond = corner.clone().add(corner.clone().sub(s.p.state()!.feet).setLength(30));
    s.w.walkTo(corner, 1.5, 90);
    const left = s.w.wait(10, () => s.p.status!().place !== "loft", () => ["KeyW", "ShiftLeft"]);
    s.w.face(beyond, false);
    const landed = s.w.wait(20, () => s.p.status!().grounded === "true" && s.p.state()!.feet.length() < RADIUS + 10);
    const after = s.w.wait(2);
    console.log("SIGN fall", { left, landed, after, feet: s.p.state()!.feet.toArray().map((n) => n.toFixed(1)), violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([left, landed]).toEqual([true, true]);
  });
});
