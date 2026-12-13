import { expect, it } from "vitest";
import { LEVELS, table } from "../playtest/hopspire/levels";

const RUNS = Number(process.env.HOPSPIRE_BOT_RUNS ?? 200);

it("hopspire random bot, five minutes a run: random input gets nowhere much", () => {
  const t = table(LEVELS[0], RUNS);
  console.log(JSON.stringify({ ...t, out: t.out.length }));
  expect(t.peak.p90).toBeLessThan(15);
  expect(t.summited).toBe(0);
}, 60_000);
