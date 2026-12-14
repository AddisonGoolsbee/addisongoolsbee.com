import { expect, it } from "vitest";
import { arena } from "../../src/worlds/arcade/games/tidewarden/sim";
import { q, report, runs } from "./tidewarden-bot-runs";

it("tidewarden: a competent player lasts two to six minutes", () => {
  const r = runs("competent");
  report("competent", r);
  const median = q(r.map((x) => x.time), 0.5);
  expect(median).toBeGreaterThan(120);
  expect(median).toBeLessThan(360);
}, 60_000);

it.each([
  ["a phone", 390, 844],
  ["an ultrawide", 2560, 1080],
])("tidewarden: on %s the arena fills the screen and a competent player still lasts two to six minutes", (_, cw, ch) => {
  const size = arena(cw, ch);
  expect(Math.abs(size.w / size.h - cw / ch)).toBeLessThan(0.02);
  const r = runs("competent", size);
  report("competent", r);
  const median = q(r.map((x) => x.time), 0.5);
  expect(median).toBeGreaterThan(120);
  expect(median).toBeLessThan(360);
}, 60_000);
