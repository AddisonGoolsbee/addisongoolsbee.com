// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/handlers", () => ({
  sandwich: vi.fn(),
  reset: vi.fn(),
  cremebrulee: vi.fn(),
  eggshell: vi.fn(),
  pancake: vi.fn(),
  kumquat: vi.fn(),
  gnocchi: vi.fn(),
  waffle: vi.fn(),
  cheesecake0: vi.fn(),
  cheesecake1: vi.fn(),
  cheesecake2: vi.fn(),
  cheesecake3: vi.fn(),
  cheesecake4: vi.fn(),
  giveHint: vi.fn(),
}));

import { candidates, dvorak, hear, normalize, t9 } from "../../src/secrets/speak";

const QWERTY = "qwertyuiop[]asdfghjkl;'zxcvbnm,./";
const DVORAK = "',.pyfgcrl/=aoeuidhtns-;qjkxbmwvz";
const typedOnDvorak = (word: string) => [...word].map((c) => QWERTY[DVORAK.indexOf(c)]).join("");

describe("t9", () => {
  it("reads multi-tap groups", () => {
    expect(t9("44 444")).toBe("hi");
    expect(t9("4444")).toBeNull();
    expect(t9("2 22 222")).toBe("abc");
    expect(t9("7777 9999")).toBe("sz");
  });

  it("ignores anything that is not keypad digits", () => {
    expect(t9("hello")).toBeNull();
    expect(t9("123")).toBeNull();
    expect(t9("")).toBeNull();
  });
});

describe("dvorak", () => {
  it("maps QWERTY keys to the letters a Dvorak layout prints", () => {
    expect(dvorak(typedOnDvorak("hello"))).toBe("hello");
    expect(dvorak("123")).toBe("123");
  });
});

describe("candidates", () => {
  it("tries the plain text, then T9, then Dvorak", () => {
    expect(normalize(" A b ")).toBe("ab");
    expect(candidates("44 444")).toEqual(["44444", "hi"]);
    expect(candidates(typedOnDvorak("hi"))).toEqual([typedOnDvorak("hi"), "hi"]);
  });
});

describe("hear", () => {
  it("hears a word typed plain, on a keypad or on Dvorak", async () => {
    expect((await hear("tidy"))?.secret.id).toBe("normalize");
    expect((await hear("8 444 3 999"))?.secret.id).toBe("normalize");
    expect((await hear(typedOnDvorak("tidy")))?.secret.id).toBe("normalize");
    expect(await hear("tidyy")).toBeNull();
    expect(await hear("normalize")).toBeNull();
  });
});
