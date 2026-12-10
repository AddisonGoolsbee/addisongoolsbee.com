import { describe, expect, it } from "vitest";
import { capacity, createGrid, drawn, flip } from "../../src/worlds/station/power";

describe("the breaker grid", () => {
  it("runs three units on the old reactor and trips past that", () => {
    const g = createGrid();
    expect(flip(g, "lights")).toBe("on");
    expect(flip(g, "gravity")).toBe("on");
    expect(drawn(g)).toBe(3);
    expect(flip(g, "bay")).toBe("trip");
    expect(g.on.bay).toBe(false);
    expect(flip(g, "gravity")).toBe("off");
    expect(flip(g, "bay")).toBe("on");
  });

  it("keeps the DO NOT circuit dead until a fuse is seated", () => {
    const g = createGrid();
    expect(flip(g, "uv")).toBe("dead");
    g.fuse = true;
    expect(flip(g, "uv")).toBe("on");
  });

  it("doubles its capacity with a fresh cell", () => {
    const g = createGrid(true, true);
    expect(capacity(g)).toBe(6);
    for (const l of ["lights", "gravity", "bay", "shutters", "uv"] as const) expect(flip(g, l)).toBe("on");
    expect(drawn(g)).toBe(6);
  });
});
