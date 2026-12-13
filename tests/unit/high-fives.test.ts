import { beforeEach, describe, expect, it, vi } from "vitest";

const said: string[] = [];
vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: (text: string) => said.push(text) }));
vi.mock("../../src/secrets/look", () => ({ showMoves: () => {} }));

const { pocket } = await import("../../src/pocket");
const { COOKED, countHighFive, HIGH_FIVES_STORE, myHighFives, readHighFives } = await import("../../src/secrets/spots/highfives");

const pressTo = (from: number, to: number) => {
  localStorage.setItem(HIGH_FIVES_STORE, String(from));
  for (let n = from; n < to; n++) countHighFive();
};

describe("high five milestones", () => {
  beforeEach(() => {
    localStorage.clear();
    pocket.reload(null);
    said.length = 0;
  });

  it("says only where the next thing is at a hundred, and something stranger at one fifty", () => {
    pressTo(98, 101);
    expect(said).toEqual(["Next thing at 250."]);
    pressTo(149, 150);
    expect(said).toEqual(["Next thing at 250.", "If only there were a better way..."]);
    expect(said.join(" ")).not.toMatch(/collapse|press|click|hold|type/i);
  });

  it("keeps the promise at two fifty", () => {
    pressTo(249, 250);
    expect(pocket.found("high-five-250")).toBe(true);
  });

  it("keeps a lifetime count of your own high fives", () => {
    expect(readHighFives()).toBe(0);
    countHighFive();
    countHighFive();
    expect(myHighFives()).toBe(2);
    expect(localStorage.getItem(HIGH_FIVES_STORE)).toBe("2");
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
    localStorage.setItem(HIGH_FIVES_STORE, "1599");
    countHighFive();
    expect(pocket.found(COOKED)).toBe(false);
    expect(pocket.found("high-five-1600")).toBe(true);
  });

  it("finds the cooked books on the next press after an edit made while the page was open", () => {
    countHighFive();
    localStorage.setItem(HIGH_FIVES_STORE, "179000");
    expect(countHighFive()).toBe(179001);
    expect(pocket.found(COOKED)).toBe(true);
    expect(myHighFives()).toBe(179001);
  });
});
