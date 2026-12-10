import { describe, expect, it } from "vitest";
import { flipSwitch } from "../../src/worlds/vault/switchboard";

describe("vault switchboard", () => {
  it("lights the ring only when every version comes on oldest first", () => {
    let order: number[] = [];
    for (const v of [0, 1, 2, 3]) {
      const step = flipSwitch(order, v, 5);
      expect(step.result).toBe("on");
      order = step.order;
    }
    expect(flipSwitch(order, 4, 5)).toEqual({ order: [0, 1, 2, 3, 4], result: "ring" });
  });

  it("trips the breaker when the fifth switch closes out of order", () => {
    let order: number[] = [];
    for (const v of [1, 0, 2, 3]) order = flipSwitch(order, v, 5).order;
    expect(flipSwitch(order, 4, 5)).toEqual({ order: [], result: "trip" });
  });

  it("switching one off takes it out of the sequence", () => {
    let order: number[] = [];
    for (const v of [1, 0]) order = flipSwitch(order, v, 5).order;
    const off = flipSwitch(order, 1, 5);
    expect(off).toEqual({ order: [0], result: "off" });
    order = off.order;
    for (const v of [1, 2, 3]) order = flipSwitch(order, v, 5).order;
    expect(flipSwitch(order, 4, 5).result).toBe("ring");
  });
});
