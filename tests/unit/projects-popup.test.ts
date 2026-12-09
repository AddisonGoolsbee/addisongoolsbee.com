import { describe, expect, it } from "vitest";
import { place } from "../../src/worlds/projects/Popup";

const inside = (spot: { x: number; y: number }, w: number, h: number, vw: number, vh: number) =>
  spot.x >= 8 && spot.y >= 8 && spot.x + w <= vw - 8 && spot.y + h <= vh - 8;
const clear = (spot: { x: number; y: number }, w: number, h: number, box: number[]) =>
  spot.x + w <= box[0] || spot.x >= box[2] || spot.y + h <= box[1] || spot.y >= box[3];

describe("popup placement", () => {
  it("sits above the thing it describes when there is room", () => {
    const spot = place([500, 400, 520, 420], 200, 80, 1440, 900);
    expect(spot.side).toBe("above");
    expect(spot.y + 80).toBeLessThanOrEqual(400);
    expect(spot.x).toBe(410);
  });

  it("flips below near the top edge and stays inside the viewport", () => {
    const box = [20, 20, 110, 60];
    const spot = place(box as [number, number, number, number], 220, 60, 1440, 900);
    expect(spot.side).toBe("below");
    expect(inside(spot, 220, 60, 1440, 900)).toBe(true);
    expect(clear(spot, 220, 60, box)).toBe(true);
  });

  it("goes beside a tall target on a short screen", () => {
    const box = [40, 100, 140, 760];
    const spot = place(box as [number, number, number, number], 200, 120, 390, 844);
    expect(spot.side).toBe("right");
    expect(inside(spot, 200, 120, 390, 844)).toBe(true);
    expect(clear(spot, 200, 120, box)).toBe(true);
  });

  it("prefers the right side when asked and it fits", () => {
    expect(place([20, 300, 340, 350], 200, 60, 1440, 900, true).side).toBe("right");
    expect(place([1200, 300, 1430, 350], 200, 60, 1440, 900, true).side).toBe("above");
  });

  it("clamps sideways so a popup at the edge is never clipped", () => {
    const spot = place([1425, 500, 1440, 515], 260, 90, 1440, 900);
    expect(inside(spot, 260, 90, 1440, 900)).toBe(true);
  });
});
