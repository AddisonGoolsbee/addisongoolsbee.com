import { describe, expect, it } from "vitest";
import { rng } from "../../src/worlds/arcade/games/skyfork/sim";
import { play, runBot, spread, winRate, type BotSkill, type Run } from "./arcade-skyfork-bots";

const cache: Record<string, Run[]> = {};
const runs = (name: string, n = 200) =>
  (cache[name] ??= Array.from({ length: n }, (_, i) => {
    if (name === "random" || name === "competent" || name === "perfect") {
      const p = play(name as BotSkill, rng(1 + i * 7919), i);
      return { seconds: p.time, score: p.score, storms: p.storms, stuns: p.stuns, played: p.played, changes: p.changes, wins: p.wins, first: p.first };
    }
    return runBot(name, i + 1);
  }));

describe("skyfork bots", () => {
  it("random loses fast, competent lasts a few storms, perfect is still pushed", () => {
    const row = (name: string) => ({ seconds: spread(runs(name), "seconds"), storms: spread(runs(name), "storms"), score: spread(runs(name), "score"), stuns: spread(runs(name), "stuns"), win: Math.round(winRate(runs(name)) * 100) });
    for (const name of ["random", "novice", "competent", "perfect"]) console.log(name, JSON.stringify(row(name)));
    expect(spread(runs("random"), "seconds").median).toBeLessThan(75);
    expect(spread(runs("random"), "storms").median).toBe(1);
    expect(spread(runs("competent"), "storms").median).toBeGreaterThanOrEqual(3);
    expect(spread(runs("competent"), "storms").median).toBeLessThanOrEqual(8);
    expect(spread(runs("competent"), "seconds").median).toBeGreaterThan(120);
    expect(spread(runs("perfect"), "storms").median).toBeGreaterThan(spread(runs("competent"), "storms").median);
    expect(spread(runs("perfect"), "seconds").median).toBeGreaterThan(spread(runs("competent"), "seconds").median * 1.3);
    expect(spread(runs("perfect"), "stuns").median).toBeGreaterThanOrEqual(4);
  });

  it("a competent player beats the rival about half the time, and a new player loses the first storm narrowly", () => {
    const competent = winRate(runs("competent"));
    const novice = runs("novice");
    const lost = novice.filter((r) => r.first[1] > r.first[0]);
    const margins = lost.map((r) => r.first[1] - r.first[0]).sort((a, b) => a - b);
    console.log("competent win", Math.round(competent * 100), "novice first storm lost", lost.length, "of", novice.length, "margin median", margins[margins.length >> 1], "p90", margins[Math.floor(margins.length * 0.9)]);
    expect(competent).toBeGreaterThan(0.4);
    expect(competent).toBeLessThan(0.6);
    expect(winRate(runs("perfect"))).toBeGreaterThan(competent);
    expect(lost.length / novice.length).toBeGreaterThan(0.6);
    expect(lost.length / novice.length).toBeLessThan(0.9);
    expect(margins[margins.length >> 1]).toBeLessThanOrEqual(5);
  });

  it("standing still, hugging a wall or spamming dash lose to the rival", () => {
    for (const name of ["idle", "wall hugger", "dash spammer", "jump spammer"]) {
      const r = runs(name, 60);
      console.log(name, JSON.stringify({ storms: spread(r, "storms"), score: spread(r, "score"), seconds: spread(r, "seconds") }));
      expect(spread(r, "storms").p90, name).toBeLessThanOrEqual(name.endsWith("spammer") ? 2 : 1);
    }
  });

  it("something new happens at least every 30 seconds", () => {
    for (const run of runs("competent").slice(0, 60)) {
      const marks = [0, ...run.changes];
      for (let i = 1; i < marks.length; i++) expect(marks[i] - marks[i - 1]).toBeLessThan(30);
    }
  });
});
