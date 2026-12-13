import { expect, it } from "vitest";
import { LEVELS, table } from "../playtest/hopspire/levels";

const RUNS = Number(process.env.HOPSPIRE_BOT_RUNS ?? 200);

it("hopspire near perfect bot, five minutes a run: summits, still falling on the way", () => {
  const t = table(LEVELS[2], RUNS);
  console.log(JSON.stringify({ ...t, out: t.out.length }));
  expect(t.summited).toBeGreaterThan(RUNS * 0.8);
  expect(t.falls).toBeGreaterThan(0);
}, 60_000);
