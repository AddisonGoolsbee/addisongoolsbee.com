import { expect, it } from "vitest";
import { clock } from "../../src/worlds/arcade/games/tiltglobe/hud";

it("shows a run time and the best saved from it as the same tenth", () => {
  for (const raw of [45.79999999999, 45.7666, 45.75, 59.95, 0.0999999, 125.04999]) {
    const saved = Math.round(raw * 1000) / 1000;
    expect(clock(Number(String(saved))), String(raw)).toBe(clock(saved));
    expect(clock(raw), String(raw)).toBe(clock(saved));
  }
  expect(clock(45.79999999999)).toBe("0:45.8");
  expect(clock(59.95)).toBe("0:59.9");
});
