// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { forget } from "./kit/capture";
import { SEEDS, rng } from "./kit/driver";
import { failed, tour } from "./kit/reach";
import { awayFromMoonlet, moon, nearMoon, openMoon } from "./places/moon";
import { MOON_THINGS } from "./places/moon-things";

const deep = SEEDS > 0;

const sample = (seed: number) => {
  const r = rng(seed);
  const rocks = new Set<number>();
  while (rocks.size < 1) rocks.add(Math.floor(r() * 22));
  const jugs = new Set<number>();
  while (jugs.size < 1) jugs.add(22 + Math.floor(r() * 14));
  return (id: string) => {
    const n = Number(id.split("-")[1]);
    return (id.startsWith("rock-") && (deep || rocks.has(n))) || (id.startsWith("jug-") && (deep || jugs.has(n)));
  };
};

describe("moon reach, loose things", () => {
  it("rocks and jugs can each be walked up to and picked up", () => {
    localStorage.clear();
    sessionStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forget();
    const p = openMoon(0);
    const seed = Number(process.env.FUZZ_BASE ?? 5);
    const r = tour(moon, p, MOON_THINGS, sample(seed), { hop: awayFromMoonlet(p), sprint: false, near: deep ? undefined : nearMoon(p) });
    console.log("moon loose seed", seed, r.frames, "frames", JSON.stringify(r.results));
    p.dispose();
    expect(r.violation).toBeNull();
    expect(r.results.length).toBeGreaterThanOrEqual(deep ? 36 : 2);
    expect(failed(r.results)).toEqual([]);
  });
});
