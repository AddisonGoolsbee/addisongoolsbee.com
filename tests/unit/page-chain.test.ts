// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { morse, NEXT, numbers, PAGE_STEPS, shifted, tape } from "../../src/secrets/spots/pageChain";

describe("secrets page chain", () => {
  it("counts letters as a = 1 with wide gaps between words", () => {
    expect(numbers("Ab cz")).toBe("1 2   3 26");
  });

  it("blinks with clear gaps between letters and words, and writes what it blinked as dots and dashes", () => {
    const beats = morse("et a");
    expect(beats.slice(0, 8)).toEqual([true, false, false, false, true, true, true, false]);
    expect(tape(beats, beats.length - 1)).toBe("· –   ·–");
    expect(tape(beats, 0)).toBe("");
    expect(tape(beats, 1)).toBe("·");
  });

  it("moves every letter one too far and wraps z to a", () => {
    expect(shifted("Az y")).toBe("ba z");
  });

  it("says where the next step turned up after every step but the last", () => {
    expect(NEXT.slice(1)).toHaveLength(PAGE_STEPS - 1);
    NEXT.slice(1).forEach((line) => expect(line).toMatch(/\w/));
  });
});
