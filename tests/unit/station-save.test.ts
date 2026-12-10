import { describe, expect, it } from "vitest";
import { decodeProgress } from "../../src/worlds/station/save";

describe("station progress", () => {
  it("starts fresh on nothing or garbage", () => {
    expect(decodeProgress(null)).toEqual({ airlock: false, pried: false, bay: false, on: [], spot: null });
    expect(decodeProgress("{nope")).toEqual({ airlock: false, pried: false, bay: false, on: [], spot: null });
  });

  it("keeps only real loads and real flags", () => {
    expect(decodeProgress(JSON.stringify({ airlock: true, pried: "yes", bay: true, on: ["lights", "warp", "uv"] }))).toEqual({ airlock: true, pried: false, bay: true, on: ["lights", "uv"], spot: null });
  });

  it("keeps a saved spot only when it is whole", () => {
    expect(decodeProgress(JSON.stringify({ spot: { pos: [1, 0, -20], yaw: 0.5 } })).spot).toEqual({ pos: [1, 0, -20], yaw: 0.5 });
    expect(decodeProgress(JSON.stringify({ spot: { pos: [1, "x", -20], yaw: 0.5 } })).spot).toBeNull();
    expect(decodeProgress(JSON.stringify({ spot: { pos: [1, 0, -20] } })).spot).toBeNull();
  });
});
