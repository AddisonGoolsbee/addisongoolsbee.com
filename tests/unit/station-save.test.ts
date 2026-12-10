import { describe, expect, it } from "vitest";
import { decodeProgress } from "../../src/worlds/station/save";

describe("station progress", () => {
  it("starts fresh on nothing or garbage", () => {
    expect(decodeProgress(null)).toEqual({ airlock: false, pried: false, bay: false, on: [] });
    expect(decodeProgress("{nope")).toEqual({ airlock: false, pried: false, bay: false, on: [] });
  });

  it("keeps only real loads and real flags", () => {
    expect(decodeProgress(JSON.stringify({ airlock: true, pried: "yes", bay: true, on: ["lights", "warp", "uv"] }))).toEqual({ airlock: true, pried: false, bay: true, on: ["lights", "uv"] });
  });
});
