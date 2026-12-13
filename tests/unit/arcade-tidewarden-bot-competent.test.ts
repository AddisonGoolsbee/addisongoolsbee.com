import { expect, it } from "vitest";
import { q, report, runs } from "./tidewarden-bot-runs";

it("tidewarden: a competent player lasts two to six minutes", () => {
  const r = runs("competent");
  report("competent", r);
  const median = q(r.map((x) => x.time), 0.5);
  expect(median).toBeGreaterThan(120);
  expect(median).toBeLessThan(360);
}, 60_000);
