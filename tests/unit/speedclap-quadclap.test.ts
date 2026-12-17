import { describe, expect, it } from "vitest";
import { HIT, angles, touch } from "../../src/features/speedclap/hands";

const FINGERS = ["index", "middle", "ring", "pinky"];
const cycle = Array.from({ length: 240 }, (_, i) => i / 240);

describe("quad clap hands", () => {
  it("meet palm to palm, then fingers to palm, on each swing", () => {
    const [palm1, left, palm2, right] = HIT.map(touch);
    for (const hit of [palm1, left, palm2, right]) expect(hit.d).toBeLessThan(0.5);
    for (const hit of [palm1, palm2]) expect([hit.left, hit.right]).toEqual(["palm", "palm"]);
    expect(FINGERS).toContain(left.left);
    expect(left.right).toBe("palm");
    expect(right.left).toBe("palm");
    expect(FINGERS).toContain(right.right);
  });

  it("never pass through each other and open up between claps", () => {
    for (const t of cycle) expect(touch(t).d).toBeGreaterThanOrEqual(0);
    for (const t of HIT) expect(touch((t + 0.125) % 1).d).toBeGreaterThan(4);
  });

  it("turn each forearm one way and back once a cycle, no bounce", () => {
    for (const side of ["left", "right"] as const) {
      const turns = cycle.filter((t, i) => {
        const d = (u: number) => angles(u + 1 / 480)[side] - angles(u)[side];
        return i > 0 && Math.sign(d(t)) !== Math.sign(d(cycle[i - 1]));
      });
      expect(turns.length).toBe(2);
    }
  });
});
