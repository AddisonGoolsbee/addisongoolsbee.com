import { describe, expect, it } from "vitest";
import { apply, invert, planeToScreen } from "../../src/features/backstage/plane";
import { stageMetrics } from "../../src/features/backstage/spring";

const m = stageMetrics(1280, 800);

describe("plane mapping", () => {
  it("mirrors the room onto the screen before the page turns", () => {
    const h = planeToScreen(m, 0, 0);
    const p = apply(h, 300, 200);
    expect(p.x).toBeCloseTo(980, 6);
    expect(p.y).toBeCloseTo(200, 6);
  });

  it("keeps the centre column on the centre once turned around", () => {
    const p = apply(planeToScreen(m, Math.PI, 110), 640, 500);
    expect(p.x).toBeCloseTo(640, 6);
  });

  it("brings nearer planes closer to the viewer", () => {
    const far = apply(planeToScreen(m, Math.PI, -200), 1000, 400);
    const near = apply(planeToScreen(m, Math.PI, 110), 1000, 400);
    expect(near.x - 640).toBeGreaterThan(far.x - 640);
  });

  it("inverts exactly so a pointer lands where it points", () => {
    const h = planeToScreen(m, Math.PI, 110);
    const back = invert(h);
    for (const [x, y] of [
      [0, 0],
      [321.5, 671],
      [1280, 800],
    ]) {
      const s = apply(h, x, y);
      const p = apply(back, s.x, s.y);
      expect(p.x).toBeCloseTo(x, 6);
      expect(p.y).toBeCloseTo(y, 6);
    }
  });
});
