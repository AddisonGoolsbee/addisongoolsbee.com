import { expect, it } from "vitest";
import { q, report, runs } from "./tidewarden-bot-runs";

it("tidewarden: a random player loses fast", () => {
  const r = runs("random");
  report("random", r);
  expect(q(r.map((x) => x.time), 0.5)).toBeLessThan(60);
  expect(r.every((x) => x.over)).toBe(true);
}, 60_000);
