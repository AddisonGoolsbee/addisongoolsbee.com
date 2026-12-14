import { beforeEach, describe, expect, it, vi } from "vitest";

const said: string[] = [];
const moves: string[] = [];
vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: (text: string) => said.push(text) }));
vi.mock("../../src/secrets/look", () => ({ showMoves: (m: { id: string }[]) => moves.push(...m.map((x) => x.id)) }));

const { pocket } = await import("../../src/pocket");
const { COOKED, countHighFive, EVERY, GAP_MS, GOLDEN_HAND, HIGH_FIVES_STORE, LADDER, myHighFives, nextStep, readHighFives, stepId } = await import("../../src/secrets/spots/highfives");

let clock = 0;
const press = () => countHighFive((clock += 1000));
const pressTo = (from: number, to: number) => {
  localStorage.setItem(HIGH_FIVES_STORE, String(from));
  readHighFives();
  for (let n = from; n < to; n++) press();
};

describe("high five ladder", () => {
  beforeEach(() => {
    localStorage.clear();
    pocket.reload(null);
    said.length = 0;
    moves.length = 0;
  });

  it("always names a next count, past the end of the ladder too", () => {
    expect(LADDER).toEqual([25, 100, 250, 500, 1000, 2000, 5000, 10_000]);
    for (let n = 0; n < 60_000; n += 7) expect(nextStep(n)).toBeGreaterThan(n);
    expect([0, 25, 99, 250, 4999, 10_000, 10_001, 19_999, 20_000].map(nextStep)).toEqual([25, 100, 100, 500, 5000, 20_000, 20_000, 20_000, 30_000]);
  });

  it("at every milestone gives its find and says where the next one is", () => {
    for (const [i, step] of LADDER.entries()) {
      said.length = 0;
      pressTo(step - 1, step);
      expect(pocket.found(stepId(step)), String(step)).toBe(true);
      expect(said.at(-1)).toBe(`Next thing at ${(LADDER[i + 1] ?? 20_000).toLocaleString()}.`);
    }
    expect(moves).toEqual(["hands", "champion"]);
    expect(pocket.has(GOLDEN_HAND)).toBe(true);
    said.length = 0;
    pressTo(29_999, 30_000);
    expect(said).toEqual(["Next thing at 40,000."]);
  });

  it("says something stranger at one fifty that does not name a count", () => {
    pressTo(149, 151);
    expect(said).toEqual(["If only there were a better way..."]);
    expect(said.join(" ")).not.toMatch(/\d|collapse|press|click|hold|type/i);
  });

  it("keeps a lifetime count of your own high fives", () => {
    expect(readHighFives()).toBe(0);
    press();
    press();
    expect(myHighFives()).toBe(2);
    expect(localStorage.getItem(HIGH_FIVES_STORE)).toBe("2");
  });

  it("counts a two finger drum at thirteen a second but not a mash past twenty", () => {
    let t0 = (clock += 10_000);
    for (let t = t0; t < t0 + 1000; t += 77) countHighFive(t);
    expect(myHighFives()).toBe(13);
    t0 = clock += 2_000;
    for (let t = t0; t < t0 + 1000; t += 10) countHighFive(t);
    clock += 1000;
    expect(GAP_MS).toBe(50);
    expect(myHighFives()).toBe(33);
  });

  it("counts twice while the golden hand is held, and still lands on every milestone", () => {
    pressTo(249, 250);
    pocket.hold(GOLDEN_HAND);
    localStorage.setItem(HIGH_FIVES_STORE, "497");
    readHighFives();
    press();
    expect(myHighFives()).toBe(499);
    press();
    expect(myHighFives()).toBe(501);
    expect(pocket.found(stepId(500))).toBe(true);
  });

  it("finds the cooked books when the count is tampered to something silly", () => {
    for (const silly of ["179000", "-5", "banana", "1e30", "12.5"]) {
      pocket.reload(null);
      localStorage.setItem(HIGH_FIVES_STORE, silly);
      readHighFives();
      expect(pocket.found(COOKED), silly).toBe(true);
    }
  });

  it("lets a believable edit through, so the better way still reaches the champion", () => {
    pressTo(999, 1000);
    expect(pocket.found(COOKED)).toBe(false);
    expect(pocket.found(stepId(1000))).toBe(true);
  });

  it("never cooks a count that was really pressed, however big", () => {
    pressTo(EVERY * 10 - 1, EVERY * 10);
    pocket.reload(null);
    expect(readHighFives()).toBe(EVERY * 10);
    expect(pocket.found(COOKED)).toBe(false);
  });

  it("finds the cooked books on the next press after an edit made while the page was open", () => {
    press();
    localStorage.setItem(HIGH_FIVES_STORE, "179000");
    expect(press()).toBe(179001);
    expect(pocket.found(COOKED)).toBe(true);
    expect(myHighFives()).toBe(179001);
  });
});
