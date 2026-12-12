import { describe, expect, it } from "vitest";
import { HANDMADE } from "../../src/worlds/arcade/games/caromite/arenas";
import { botInput, createBot } from "../../src/worlds/arcade/games/caromite/bot";
import { step } from "../../src/worlds/arcade/games/caromite/sim";
import { createWorld, STEP } from "../../src/worlds/arcade/games/caromite/world";

const LIMIT = 60 * 90;

function attempt(level: number, seed: number) {
  const w = createWorld(level, seed);
  const bot = createBot();
  let steps = 0;
  while (!w.over && steps < LIMIT) {
    step(w, botInput(w, bot, STEP), STEP);
    w.events.length = 0;
    steps++;
  }
  return { cleared: w.over === "clear", seconds: steps / 60, kills: w.kills };
}

function campaign(levels: number, seed: number, lives = 3) {
  const log: string[] = [];
  let left = lives;
  for (let level = 0; level < levels; level++) {
    for (let tries = 0; ; tries++) {
      const r = attempt(level, seed * 1000 + level * 31 + tries);
      if (r.cleared) {
        log.push(`${level + 1}:${tries}`);
        break;
      }
      if (--left <= 0) return { reached: level, log };
    }
    if ((level + 1) % 5 === 0) left = Math.min(6, left + 1);
  }
  return { reached: levels, log };
}

describe("caromite playtest bot", () => {
  it("clears each of the first ten arenas on every seed within the three lives a run starts with", () => {
    for (let level = 0; level < 10; level++)
      for (let seed = 1; seed <= 5; seed++) {
        let cleared = false;
        for (let tries = 0; tries < 3 && !cleared; tries++) cleared = attempt(level, seed * 97 + tries).cleared;
        expect(cleared, `arena ${level + 1}, seed ${seed}`).toBe(true);
      }
  });

  it("plays the first ten arenas back to back as one run on its starting lives", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const run = campaign(10, seed);
      expect(run.reached, run.log.join(" ")).toBe(10);
    }
  });

  it("finds a way through every hand made arena and the first endless ones", () => {
    for (let level = 10; level < HANDMADE + 5; level++) {
      let cleared = false;
      for (let seed = 1; seed <= 16 && !cleared; seed++) cleared = attempt(level, seed).cleared;
      expect(cleared, `arena ${level + 1}`).toBe(true);
    }
  });

  it("gets harder: the bot wins the opening arenas far more often than the last hand made ones", () => {
    const rate = (from: number, to: number) => {
      let wins = 0;
      let n = 0;
      for (let level = from; level < to; level++)
        for (let seed = 1; seed <= 6; seed++, n++) wins += attempt(level, 500 + seed).cleared ? 1 : 0;
      return wins / n;
    };
    expect(rate(0, 5)).toBeGreaterThan(rate(15, 20) + 0.25);
  });
});
