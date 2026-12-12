import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEar } from "../../src/secrets/ear";
import type { Heard } from "../../src/secrets/speak";

const WORDS: Record<string, { chain?: true }> = { cat: {}, ah: { chain: true }, ahh: { chain: true }, ahhh: { chain: true }, dog: {} };
const hear = async (raw: string): Promise<Heard | null> => (raw in WORDS ? ({ word: raw, secret: { hash: raw, id: raw, chain: WORDS[raw].chain, onUnlock() {} } } as Heard) : null);

let fired: string[];
let ear: ReturnType<typeof createEar>;
const typeAll = async (s: string) => {
  for (const c of s) await ear.type(c);
};

beforeEach(() => {
  vi.useFakeTimers();
  fired = [];
  ear = createEar({ hear, fire: (h) => fired.push(h.word), wait: 500 });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("ear", () => {
  it("fires a plain word on the key that completes it", async () => {
    await typeAll("cat");
    expect(fired).toEqual(["cat"]);
  });

  it("waits on a chain word and fires only the longest one typed", async () => {
    await typeAll("ahhh");
    expect(fired).toEqual([]);
    vi.advanceTimersByTime(500);
    expect(fired).toEqual(["ahhh"]);
  });

  it("fires the pending chain word as soon as the next key breaks the chain", async () => {
    await typeAll("ahhx");
    expect(fired).toEqual(["ahh"]);
  });

  it("keeps the buffer after a word, so Backspace and the last letter say it again", async () => {
    await typeAll("cat");
    await ear.back();
    await ear.type("t");
    await ear.back();
    await ear.type("t");
    expect(fired).toEqual(["cat", "cat", "cat"]);
    expect(ear.text()).toBe("cat");
  });

  it("re checks on Backspace, so deleting down a chain fires each shorter word", async () => {
    await typeAll("ahhh");
    vi.advanceTimersByTime(500);
    await ear.back();
    vi.advanceTimersByTime(500);
    await ear.back();
    vi.advanceTimersByTime(500);
    expect(fired).toEqual(["ahhh", "ahh", "ah"]);
  });

  it("hears a second word typed straight after the first", async () => {
    await typeAll("catdog");
    expect(fired).toEqual(["cat", "dog"]);
  });

  it("forgets everything on reset", async () => {
    await typeAll("ca");
    ear.reset();
    await typeAll("t");
    expect(fired).toEqual([]);
  });
});
