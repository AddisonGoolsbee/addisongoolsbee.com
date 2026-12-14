import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GLOBAL_SALT, decryptWithPassword, sha256 } from "../../src/utils/cryptography";
import { encryptWithPassword } from "../support/encrypt";

describe("sha256", () => {
  it("hashes the input with the global salt prefix as lowercase hex", async () => {
    const expected = createHash("sha256").update(`${GLOBAL_SALT}hello`).digest("hex");
    expect(await sha256("hello")).toBe(expected);
    expect(expected).toMatch(/^[0-9a-f]{64}$/);
  });

  it("uses the published salt", () => {
    expect(GLOBAL_SALT).toBe("addisongoolsbee-");
  });

  it("hashes the publicly documented 'normalize' secret to its entry", async () => {
    expect(await sha256("normalize")).toBe("184890a453fc2d4ff58693aaa5242284b4b42c45c8bc9d0b6f1e60ec928b9ad2");
  });
});

describe("decryptWithPassword", () => {
  it("round trips text encrypted in the site's blob format", async () => {
    const blob = await encryptWithPassword("hello, world 🍰", `${GLOBAL_SALT}cake`);
    expect(blob).toMatch(/^[0-9a-f]+$/);
    expect(await decryptWithPassword(blob, `${GLOBAL_SALT}cake`)).toBe("hello, world 🍰");
  });

  it("rejects the wrong password", async () => {
    const blob = await encryptWithPassword("secret payload", "right");
    await expect(decryptWithPassword(blob, "wrong")).rejects.toThrow();
  });

  it("rejects a tampered ciphertext", async () => {
    const blob = await encryptWithPassword("secret payload", "right");
    const last = blob.at(-1) === "0" ? "1" : "0";
    await expect(decryptWithPassword(blob.slice(0, -1) + last, "right")).rejects.toThrow();
  });

  it("rejects a blob too short to hold salt, iv and tag", async () => {
    await expect(decryptWithPassword("00".repeat(43), "x")).rejects.toThrow("Blob too short");
  });

  it("rejects odd-length hex", async () => {
    await expect(decryptWithPassword("abc", "x")).rejects.toThrow("Invalid hex");
  });
});
