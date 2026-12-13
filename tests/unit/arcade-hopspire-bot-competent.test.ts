import { expect, it } from "vitest";
import { LEVELS, table } from "../playtest/hopspire/levels";

const RUNS = Number(process.env.HOPSPIRE_BOT_RUNS ?? 200);

it("hopspire competent bot, five minutes a run: climbs a good way but rarely summits", () => {
  const t = table(LEVELS[1], RUNS);
  console.log(JSON.stringify({ ...t, out: t.out.length }));
  expect(t.peak.median).toBeGreaterThan(50);
  expect(t.peak.p10).toBeGreaterThan(30);
  expect(t.summited).toBeLessThan(RUNS * 0.2);
}, 60_000);
