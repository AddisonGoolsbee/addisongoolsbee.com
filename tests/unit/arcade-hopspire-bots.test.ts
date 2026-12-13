import { describe, expect, it } from "vitest";
import { LEVELS, table } from "../playtest/hopspire/levels";

const RUNS = Number(process.env.HOPSPIRE_BOT_RUNS ?? 200);
const show = (t: ReturnType<typeof table>) => {
  const { out, ...rest } = t;
  console.log(JSON.stringify(rest));
};

describe("hopspire bots, 8 minutes of climbing each", () => {
  it("random input gets nowhere much", () => {
    const t = table(LEVELS[0], RUNS);
    show(t);
    expect(t.peak.p90).toBeLessThan(25);
    expect(t.summited).toBe(0);
  }, 120_000);

  it("a competent climber gets most of the way up and sometimes summits", () => {
    const t = table(LEVELS[1], RUNS);
    show(t);
    expect(t.peak.median).toBeGreaterThan(100);
    expect(t.peak.p10).toBeGreaterThan(38);
  }, 120_000);

  it("a near perfect climber summits but not in a straight line", () => {
    const t = table(LEVELS[2], RUNS);
    show(t);
    expect(t.summited).toBeGreaterThan(RUNS * 0.6);
    expect(t.falls).toBeGreaterThan(0);
  }, 120_000);
});
