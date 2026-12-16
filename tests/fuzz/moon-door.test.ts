// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { FIND } from "../../src/worlds/moon/finds/defs";
import { cardLocal, fresh, hook, inRoom, toLoft, v } from "./places/moon-stage";
import { holdKey } from "./kit/keys";

const realTime = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe("moon stage door from spawn", () => {
  it("the stage door rattles and stays shut without the Brass Key and with it only in the pocket; with it in hand the door opens, and only then can you take the Top Billing star", async () => {
    const s = fresh("all-but-backstage");
    const loft = toLoft(s);
    const door = s.target("stage-door");
    const star = s.target("top-billing");
    const reached = s.w.walkTo(v(hook().finds().leaf), 1.4, 30);
    const before = hook().finds().rattles;
    const knocked = s.w.use(door);
    s.w.wait(1.5);
    const locked = hook().finds();
    const throughShut = s.w.hover(star, 2);
    const sneaked = s.w.wait(3, () => inRoom(s), () => (s.w.face(v(hook().finds().star), false), ["KeyW"]));
    const sneak = { sneaked, open: hook().finds().open, at: cardLocal(s, s.p.state()!.feet), star: cardLocal(s, v(hook().finds().star)), leaf: cardLocal(s, v(hook().finds().leaf)) };
    pocket.give(FIND.key);
    const carried = s.w.use(door);
    s.w.wait(1);
    const stillShut = !hook().finds().open;
    const held = holdKey("moon-loft");
    const keyed = s.w.use(door);
    await realTime(1200);
    const opened = s.w.wait(4, () => hook().finds().open);
    const inside = s.w.wait(10, () => inRoom(s) && s.p.state()!.feet.distanceTo(v(hook().finds().star)) < 2, () => (s.w.face(v(hook().finds().star), false), ["KeyW"]));
    const took = s.w.use(star) && s.w.wait(1, () => pocket.has(FIND.star));
    const feet = s.p.state()!.feet;
    console.log("stage door", { ride: loft, reached, knocked, rattles: [before, locked.rattles], shut: !locked.open, throughShut, sneak, carried, stillShut, held, keyed, opened, inside, took, toStar: feet.distanceTo(v(hook().finds().star)).toFixed(2), toLeaf: feet.distanceTo(v(hook().finds().leaf)).toFixed(2), found: pocket.discovered().filter((x) => x.startsWith("moon-")), violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([loft.walked, loft.used, loft.up, reached, knocked]).toEqual([true, true, true, true, true]);
    expect([locked.rattles > before, locked.open, throughShut, sneaked]).toEqual([true, false, false, false]);
    expect([carried, stillShut, held]).toEqual([true, true, true]);
    expect([keyed, opened, inside, took, pocket.found(FIND.door)]).toEqual([true, true, true, true, true]);
  });
});
