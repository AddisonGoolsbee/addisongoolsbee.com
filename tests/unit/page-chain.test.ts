import { describe, expect, it } from "vitest";
import { NEXT, numbers, PAGE_STEPS, shifted } from "../../src/secrets/spots/pageChain";

describe("secrets page chain", () => {
  it("counts letters as a = 1 with wide gaps between words", () => {
    expect(numbers("Ab cz")).toBe("1 2   3 26");
  });

  it("moves every letter one too far and wraps z to a", () => {
    expect(shifted("Az y")).toBe("ba z");
  });

  it("says where the next step turned up after every step but the last", () => {
    expect(NEXT.slice(1)).toHaveLength(PAGE_STEPS - 1);
    NEXT.slice(1).forEach((line) => expect(line).toMatch(/\w/));
  });
});
