import { describe, expect, it } from "vitest";
import { linePay, LINES, score, STRIPS, WEIGHTS, window3 } from "../../src/worlds/arcade/games/reel-snap/rules";

describe("reel snap", () => {
  it("builds three fixed strips from the picture weights", () => {
    const total = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
    for (const s of STRIPS) expect(s).toHaveLength(total);
    expect(STRIPS[0].filter((p) => p === "crystal")).toHaveLength(1);
  });

  it("pays three of a kind by picture and a pair on the first two reels", () => {
    expect(linePay(["crystal", "crystal", "crystal"])).toBe(300);
    expect(linePay(["saucer", "saucer", "saucer"])).toBe(8);
    expect(linePay(["moon", "moon", "comet"])).toBe(1);
    expect(linePay(["moon", "comet", "comet"])).toBe(0);
  });

  it("only scores the lines the bet lit", () => {
    const stops = [0, 0, 0];
    const view = window3(stops);
    const all = score(stops, 5).wins.map((w) => w.line);
    expect(score(stops, 1).wins.every((w) => w.line === 0)).toBe(true);
    for (const line of all) expect(line).toBeLessThan(5);
    expect(view).toHaveLength(3);
    expect(LINES).toHaveLength(5);
  });

  it("returns a little under the stake when you stop the reels blind", () => {
    let back = 0;
    let n = 0;
    const len = STRIPS[0].length;
    for (let a = 0; a < len; a++) for (let b = 0; b < len; b++) for (let c = 0; c < len; c++) {
      back += score([a, b, c], 5).gross;
      n += 5;
    }
    const rtp = back / n;
    expect(rtp).toBeGreaterThan(0.8);
    expect(rtp).toBeLessThan(1);
  });
});
