import { describe, expect, it } from "vitest";
import { createRng } from "../../src/worlds/arcade/casino/rng";
import { PICTURES } from "../../src/worlds/arcade/casino/glyphs";
import { PAY, payFor, returnOf, segmentAt, SIZE, speedFor, STRIP } from "../../src/worlds/arcade/games/reel-snap/rules";

describe("reel snap", () => {
  it("covers the whole lap with picture bands, rarer pictures narrower and richer", () => {
    expect(STRIP[0].from).toBe(0);
    expect(STRIP[STRIP.length - 1].to).toBeCloseTo(1);
    for (let i = 1; i < STRIP.length; i++) expect(STRIP[i].from).toBeCloseTo(STRIP[i - 1].to);
    expect(segmentAt(1.0001).p).toBe(STRIP[0].p);
    for (const p of PICTURES) for (const q of PICTURES) if (SIZE[p] < SIZE[q]) expect(PAY[p]).toBeGreaterThanOrEqual(PAY[q]);
  });

  it("pays only three of a kind", () => {
    expect(payFor(["moon", "moon", "moon"])).toBe(PAY.moon);
    expect(payFor(["moon", "moon", "comet"])).toBe(0);
  });

  it("spins faster after each win, up to a cap", () => {
    expect(speedFor(1)).toBeGreaterThan(speedFor(0));
    expect(speedFor(50)).toBe(speedFor(20));
  });

  it("random stops lose fast, a steady hand wins, and the best target depends on how steady", () => {
    const random = returnOf(createRng("r"), null, 0, 40_000);
    const best = (sigma: number) => Math.max(...PICTURES.map((p) => returnOf(createRng(`${p}${sigma}`), p, sigma, 20_000)));
    const [sharp, good, fair, shaky] = [best(25), best(40), best(60), best(80)];
    console.log(`reel-snap return per coin: random ${random.toFixed(3)}, timing σ80ms ${shaky.toFixed(3)}, σ60ms ${fair.toFixed(3)}, σ40ms ${good.toFixed(3)}, σ25ms ${sharp.toFixed(3)}`);
    expect(random).toBeLessThan(0.4);
    expect(shaky).toBeLessThan(1);
    expect(sharp).toBeGreaterThan(1);
  });
});
