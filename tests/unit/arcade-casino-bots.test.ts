import { describe, expect, it } from "vitest";
import { createRng, type Rng } from "../../src/worlds/arcade/casino/rng";
import { START } from "../../src/worlds/arcade/casino/wallet";
import { BEST, NAIVE, playHand, RANDOM } from "../../src/worlds/arcade/games/hold-five/rules";
import { playBoard, prizeFor } from "../../src/worlds/arcade/games/twin-peek/rules";
import { spinOnce, speedFor } from "../../src/worlds/arcade/games/reel-snap/rules";
import { PLAYERS, playRound } from "../../src/worlds/arcade/games/higher-lower/rules";

type Skill = "random" | "competent" | "perfect";
type Round = (rng: Rng) => { stake: number; gross: number };
const ROUNDS = 300;
const RUNS = 200;

const sessions: Record<string, { seconds: number; play: Record<Skill, () => Round> }> = {
  "hold-five": {
    seconds: 6,
    play: {
      random: () => (rng) => playHand(rng, RANDOM(rng)),
      competent: () => (rng) => playHand(rng, NAIVE),
      perfect: () => (rng) => playHand(rng, BEST),
    },
  },
  "twin-peek": {
    seconds: 16,
    play: {
      random: () => (rng) => ({ stake: 1, gross: ((r) => (r.cleared ? prizeFor(r.misses, 1) : 0))(playBoard(rng, { remember: 0, peek: 0 })) }),
      competent: () => (rng) => ({ stake: 1, gross: ((r) => (r.cleared ? prizeFor(r.misses, 1) : 0))(playBoard(rng, { remember: 0.8 })) }),
      perfect: () => (rng) => ({ stake: 1, gross: ((r) => (r.cleared ? prizeFor(r.misses, 1) : 0))(playBoard(rng, { remember: 1 })) }),
    },
  },
  "reel-snap": {
    seconds: 4,
    play: Object.fromEntries(
      ([["random", null, 0], ["competent", "moon", 60], ["perfect", "planet", 25]] as const).map(([skill, aim, sigma]) => [
        skill,
        () => {
          let streak = 0;
          return (rng: Rng) => {
            const gross = spinOnce(rng, aim, sigma, speedFor(streak));
            streak = gross ? streak + 1 : 0;
            return { stake: 1, gross };
          };
        },
      ]),
    ) as Record<Skill, () => Round>,
  },
  "higher-lower": {
    seconds: 5,
    play: Object.fromEntries(
      ([["random", "random"], ["competent", "face"], ["perfect", "counter"]] as const).map(([skill, who]) => [
        skill,
        () => {
          const shoe: number[] = [];
          const p = PLAYERS[who](createRng(skill));
          return (rng: Rng) => ({ stake: 1, gross: playRound(rng, shoe, p) });
        },
      ]),
    ) as Record<Skill, () => Round>,
  },
};

const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];

describe("casino bots", () => {
  it("random players go broke fast, competent ones last a while, sharp ones build a pile", () => {
    const rows = ["| game | bot | rounds survived p10 / median / p90 (of 300) | about | peak coins p10 / median / p90 | broke |", "|---|---|---|---|---|---|"];
    for (const [id, game] of Object.entries(sessions)) {
      const medians: Record<string, number> = {};
      for (const skill of ["random", "competent", "perfect"] as Skill[]) {
        const lived: number[] = [];
        const peaks: number[] = [];
        let broke = 0;
        for (let run = 0; run < RUNS; run++) {
          const rng = createRng(`${id}:${skill}:${run}`);
          const round = game.play[skill]();
          let coins = START;
          let peak = coins;
          let n = 0;
          for (; n < ROUNDS && coins > 0; n++) {
            const r = round(rng);
            coins += r.gross - r.stake;
            peak = Math.max(peak, coins);
          }
          if (coins <= 0) broke++;
          lived.push(n);
          peaks.push(peak);
        }
        medians[skill] = q(peaks, 0.5);
        rows.push(`| ${id} | ${skill} | ${q(lived, 0.1)} / ${q(lived, 0.5)} / ${q(lived, 0.9)} | ${Math.round((q(lived, 0.5) * game.seconds) / 60)} min | ${q(peaks, 0.1)} / ${q(peaks, 0.5)} / ${q(peaks, 0.9)} | ${broke}/${RUNS} |`);
      }
      expect(medians.random, id).toBeLessThanOrEqual(START + 2);
      expect(medians.perfect, id).toBeGreaterThan(medians.competent);
    }
    console.log(rows.join("\n"));
  }, 120_000);
});
