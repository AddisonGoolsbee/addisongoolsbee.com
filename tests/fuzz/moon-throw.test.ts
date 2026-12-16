// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { FIND } from "../../src/worlds/moon/finds/defs";
import { FAR_THROW } from "../../src/worlds/moon/finds/door";
import { centre } from "./kit/nav";
import { fresh } from "./places/moon-stage";

describe("throwing a rock", () => {
  it("a good throw from the landing goes far enough for Over the Horizon, a lazy one does not", () => {
    const s = fresh("none");
    const results: { pitch: number; run: boolean; m: number }[] = [];
    for (const [pitch, run] of [[0.15, false], [0.35, false], [0.55, false], [0.75, false], [0.55, true], [1.0, false]] as const) {
      const rock = s.p.targets!().filter((t) => /^rock-\d+$/.test(t.id)).sort((a, b) => centre(a.object).distanceTo(s.p.state()!.feet) - centre(b.object).distanceTo(s.p.state()!.feet))[0];
      s.w.walkTo(centre(rock.object), 1, 20);
      s.w.use(rock);
      s.w.wait(0.4);
      if (s.p.status!().held !== "rock") continue;
      s.p.aim!(s.p.view!().yaw, pitch);
      if (run) s.w.wait(1, () => false, () => ["KeyW"]);
      const before = s.p.status!().thrown;
      s.p.mouse!("down");
      s.w.tick(true);
      s.p.mouse!("up");
      s.w.wait(9, () => s.p.status!().thrown !== before);
      results.push({ pitch, run, m: Number(s.p.status!().thrown) });
    }
    const found = pocket.found(FIND.throw);
    console.log("THROW", JSON.stringify(results), { found, need: FAR_THROW });
    s.p.dispose();
    expect(results.length).toBeGreaterThanOrEqual(5);
    const best = Math.max(...results.map((r) => r.m));
    expect(best).toBeGreaterThanOrEqual(FAR_THROW + 2);
    expect(results.find((r) => r.pitch === 0.15)!.m).toBeLessThan(FAR_THROW);
    expect(found).toBe(true);
  });
});
