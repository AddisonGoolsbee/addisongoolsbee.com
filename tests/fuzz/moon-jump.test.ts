// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { LONGEST_FRAME } from "../../src/worlds/moon/physics";
import { forget } from "./kit/capture";
import { openMoon } from "./places/moon";

const airtime = (dt: number) => {
  localStorage.clear();
  sessionStorage.clear();
  forget();
  const p = openMoon(1);
  const s = () => p.status!();
  for (let t = 0; t < 1.5 || s().grounded !== "true"; t += 1 / 60) p.tick(1 / 60, false);
  p.key("Space", true);
  let t = 0;
  let left = false;
  for (; t < 6; t += dt) {
    p.tick(dt, false);
    if (t > 0.1) p.key("Space", false);
    if (s().grounded !== "true") left = true;
    else if (left) break;
  }
  p.dispose();
  return t;
};

describe("moon jump", () => {
  it("lasts the same in seconds whether frames come at 60, 20, 8 or 4 a second", () => {
    const smooth = airtime(1 / 60);
    const times = [1 / 20, 1 / 8, LONGEST_FRAME].map(airtime);
    console.log("JUMP airtime", smooth.toFixed(2), times.map((t) => t.toFixed(2)));
    expect(smooth).toBeGreaterThan(0.8);
    for (const t of times) expect(Math.abs(t - smooth)).toBeLessThan(0.3);
  });
});
