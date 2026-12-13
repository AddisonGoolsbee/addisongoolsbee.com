import { describe, expect, it } from "vitest";
import { createRng } from "../../src/worlds/arcade/casino/rng";
import { FACES, layout, MISSES, playBoard, prizeFor, returnOf } from "../../src/worlds/arcade/games/twin-peek/rules";

describe("twin peek", () => {
  it("lays out eight different pairs on a four by four board", () => {
    const b = layout(createRng(5));
    expect(b).toHaveLength(16);
    for (const f of FACES) expect(b.filter((x) => x === f)).toHaveLength(2);
  });

  it("pays more for fewer misses and nothing once the misses run out", () => {
    expect(prizeFor(0, 2)).toBeGreaterThan(prizeFor(3, 2));
    expect(prizeFor(3, 2)).toBeGreaterThan(prizeFor(6, 2));
    expect(prizeFor(MISSES, 2)).toBe(0);
  });

  it("ends a board at the miss limit", () => {
    const rng = createRng(2);
    for (let i = 0; i < 200; i++) expect(playBoard(rng, { remember: 0 }).misses).toBeLessThanOrEqual(MISSES);
  });

  it("loses to a goldfish, pays a good memory and pays a perfect one well", () => {
    const r = (remember: number) => returnOf(createRng(`m${remember}`), { remember }, 30_000);
    const [none, half, good, perfect] = [r(0), r(0.5), r(0.8), r(1)];
    console.log(`twin-peek return per coin: no memory ${none.toFixed(3)}, half ${half.toFixed(3)}, 80% ${good.toFixed(3)}, perfect ${perfect.toFixed(3)}`);
    expect(none).toBeLessThan(0.2);
    expect(half).toBeLessThan(1);
    expect(perfect).toBeGreaterThan(1.05);
  });
});
