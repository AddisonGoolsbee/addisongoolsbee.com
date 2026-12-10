import { describe, expect, it } from "vitest";
import { faceOnPlate, FACES, visit, type Tour } from "../../src/worlds/station/gravity";
import { CUBE_CENTER } from "../../src/worlds/station/layout";

const at = (dx: number, dy: number, dz: number) => [CUBE_CENTER[0] + dx, CUBE_CENTER[1] + dy, CUBE_CENTER[2] + dz] as [number, number, number];

describe("the orientation room", () => {
  it("knows which plate a thrown thing lands on", () => {
    expect(faceOnPlate(at(0, -3.9, 0.2), CUBE_CENTER, 4, 1)).toBe("-y");
    expect(faceOnPlate(at(3.8, 0.4, -0.3), CUBE_CENTER, 4, 1)).toBe("+x");
    expect(faceOnPlate(at(0, 0, 3.9), CUBE_CENTER, 4, 1)).toBe("+z");
  });

  it("ignores things in the middle of the room or off the plate", () => {
    expect(faceOnPlate(at(0, 0, 0), CUBE_CENTER, 4, 1)).toBeNull();
    expect(faceOnPlate(at(2.5, -3.9, 0), CUBE_CENTER, 4, 1)).toBeNull();
  });

  it("counts the tour once every face has been stood on", () => {
    const t: Tour = { visited: [] };
    const results = FACES.map((f) => visit(t, f));
    expect(results.slice(0, 5).every((r) => !r)).toBe(true);
    expect(results[5]).toBe(true);
    expect(visit(t, "-y")).toBe(false);
  });
});
