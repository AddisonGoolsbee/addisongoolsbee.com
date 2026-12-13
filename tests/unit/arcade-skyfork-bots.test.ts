import { describe, expect, it } from "vitest";
import { rng } from "../../src/worlds/arcade/games/skyfork/sim";
import { play, runBot, spread, type BotSkill, type Run } from "./arcade-skyfork-bots";

const cache: Record<string, Run[]> = {};
const runs = (name: string, n = 200) =>
  (cache[name] ??= Array.from({ length: n }, (_, i) => {
    if (name === "random" || name === "competent" || name === "perfect") {
      const p = play(name as BotSkill, rng(1 + i * 7919), i);
      return { seconds: p.time, score: p.score, storms: p.storms, stuns: p.stuns, played: p.played, changes: p.changes };
    }
    return runBot(name, i + 1);
  }));

describe("skyfork bots", () => {
  it("random loses fast, competent lasts a few storms, perfect is still pushed", () => {
    const row = (name: string) => ({ seconds: spread(runs(name), "seconds"), storms: spread(runs(name), "storms"), score: spread(runs(name), "score"), stuns: spread(runs(name), "stuns") });
    for (const name of ["random", "competent", "perfect"]) console.log(name, JSON.stringify(row(name)));
    for (const name of ["competent", "perfect"]) console.log(name, "storms", JSON.stringify(spread(runs(name), "storms")), "stuns", JSON.stringify(spread(runs(name), "stuns")), "storm length s", Math.round(runs(name).reduce((a, r) => a + r.seconds / r.played, 0) / 200));
    expect(spread(runs("random"), "seconds").median).toBeLessThan(45);
    expect(spread(runs("random"), "seconds").p90).toBeLessThan(80);
    expect(spread(runs("competent"), "storms").median).toBeGreaterThanOrEqual(3);
    expect(spread(runs("competent"), "storms").median).toBeLessThanOrEqual(10);
    expect(spread(runs("competent"), "seconds").median).toBeGreaterThan(120);
    expect(spread(runs("perfect"), "storms").median).toBeGreaterThanOrEqual(spread(runs("competent"), "storms").median * 1.5);
    expect(spread(runs("perfect"), "seconds").median).toBeGreaterThan(spread(runs("competent"), "seconds").median * 1.4);
    expect(spread(runs("perfect"), "stuns").median).toBeGreaterThanOrEqual(5);
    expect(spread(runs("perfect"), "score").median).toBeGreaterThan(spread(runs("competent"), "score").median * 1.5);
  });

  it("standing still, hugging a wall or spamming dash lose to the rival", () => {
    for (const name of ["idle", "wall hugger", "dash spammer"]) {
      const r = runs(name, 60);
      console.log(name, JSON.stringify({ storms: spread(r, "storms"), score: spread(r, "score"), seconds: spread(r, "seconds") }));
      expect(spread(r, "storms").p90, name).toBeLessThanOrEqual(name === "dash spammer" ? 2 : 1);
    }
  });

  it("something new happens at least every 30 seconds", () => {
    for (const run of runs("competent").slice(0, 60)) {
      const marks = [0, ...run.changes];
      for (let i = 1; i < marks.length; i++) expect(marks[i] - marks[i - 1]).toBeLessThan(30);
    }
  });
});
