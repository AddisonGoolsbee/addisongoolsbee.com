import { expect, it } from "vitest";
import { q, report, runs } from "./tidewarden-bot-runs";

it("tidewarden: a near perfect player outlasts the competent one and still gets hit", () => {
  const r = runs("perfect");
  report("perfect", r);
  expect(q(r.map((x) => x.time), 0.5)).toBeGreaterThan(300);
  expect(q(r.map((x) => x.hits), 0.5)).toBeGreaterThanOrEqual(4);
  expect(r.filter((x) => x.over).length).toBeGreaterThan(100);
}, 60_000);
