// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/cryptography", () => ({
  GLOBAL_SALT: "",
  sha256: async () => "",
  decryptWithPassword: (_: string, secret: string | null) =>
    new Promise<string>((done, fail) => setTimeout(() => (secret === "right" ? done("text") : fail(new Error("wrong key"))), 3)),
}));

import { cremebrulee, sandwich } from "../../src/utils/handlers";
import { clearLooks, look } from "../../src/secrets/look";
import { setCurrentDecoderSecret } from "../../src/utils/state";

const blurred = () => look().filters.includes("blur");

describe("the blurry face word", () => {
  beforeEach(() => {
    clearLooks();
    setCurrentDecoderSecret("right");
  });

  it("toggles even when another word is heard while it first decodes", async () => {
    const run = cremebrulee();
    setCurrentDecoderSecret("something else");
    await run;
    expect(blurred()).toBe(true);
  });

  it("flips the face on and off fifty times when typed slowly", async () => {
    for (let i = 1; i <= 50; i++) {
      await cremebrulee();
      expect(blurred()).toBe(i % 2 === 1);
      expect(look().persona.id).toBe(i % 2 ? "mask" : "default");
    }
  });

  it("lands on the right side after fifty fast toggles with no wait between them", async () => {
    await Promise.all(Array.from({ length: 49 }, () => cremebrulee()));
    expect(blurred()).toBe(true);
    await Promise.all(Array.from({ length: 51 }, () => cremebrulee()));
    expect(blurred()).toBe(false);
    expect(look().persona.id).toBe("default");
  });

  it("turns the blur off even when another face went on top of it", async () => {
    await cremebrulee();
    sandwich();
    expect(look().persona.id).toBe("sandwich");
    await cremebrulee();
    expect(blurred()).toBe(false);
    expect(look().persona.id).toBe("sandwich");
  });
});
