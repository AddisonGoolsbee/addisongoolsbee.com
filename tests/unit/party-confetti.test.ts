import { describe, expect, it } from "vitest";
import { BURST_MS, move, spawn, type Burst, type Fetti } from "../../src/features/party/confetti";

const burst: Burst = { shapes: [{ kind: "square" }], colors: ["#ffffff"] };

function live(fps: number, seconds: number) {
  let fettis: Fetti[] = [];
  const frame = 1000 / fps;
  let peak = 0;
  let nextBurst = 0;
  for (let t = 0; t < seconds * 1000; t += frame) {
    while (nextBurst <= t) {
      spawn(fettis, burst, 1280, 800, false);
      nextBurst += BURST_MS;
    }
    fettis = fettis.filter((f) => move(f, frame));
    peak = Math.max(peak, fettis.length);
  }
  return peak;
}

describe("party confetti", () => {
  it("keeps the same number of pieces in the air at any frame rate", () => {
    const smooth = live(60, 30);
    expect(smooth).toBeLessThanOrEqual(900);
    for (const fps of [30, 12, 5, 1]) expect(live(fps, 30), `${fps} fps`).toBeLessThanOrEqual(smooth + 100);
  });

  it("falls the same distance per second at 60 and 6 fps", () => {
    const fall = (fps: number) => {
      const f: Fetti[] = [];
      spawn(f, burst, 1280, 800, false);
      Object.assign(f[0], { velocity: 30, angle: -Math.PI / 2 });
      const y0 = f[0].y;
      for (let t = 0; t < 2000; t += 1000 / fps) move(f[0], 1000 / fps);
      return f[0].y - y0;
    };
    const a = fall(60);
    expect(Math.abs(fall(6) - a)).toBeLessThan(Math.abs(a) * 0.25);
  });
});
