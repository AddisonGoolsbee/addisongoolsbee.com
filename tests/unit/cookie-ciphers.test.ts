// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { AFFINE, ARISTOCRAT_KEY, BACON, affine, aristocrat, baconian, rot13, toBinary, toHex, vigenere } from "../../src/secrets/spots/ciphers";
import { secrets } from "../../src/utils/secrets";
import { hear } from "../../src/secrets/speak";
import { sha256 } from "../../src/utils/cryptography";
import { pocket } from "../../src/pocket";
import { wordUnlock } from "../../src/secrets/words";
import { decode } from "../support/cookieDecode";

const PLAIN = "the quick brown fox jumps over a lazy dog";

describe("cookie ciphers", () => {
  it("the aristocrat key maps no letter to itself and uses every letter once", () => {
    expect(new Set(ARISTOCRAT_KEY).size).toBe(26);
    for (let i = 0; i < 26; i++) expect(ARISTOCRAT_KEY[i]).not.toBe(String.fromCharCode(97 + i));
  });

  it("each one decodes back", () => {
    expect(decode.aristocrat(aristocrat(PLAIN))).toBe(PLAIN);
    expect(decode.affine(affine(PLAIN), AFFINE.a, AFFINE.b)).toBe(PLAIN);
    expect(decode.vigenere(vigenere(PLAIN, "dunk tank"), "dunk tank")).toBe(PLAIN);
    expect(decode.baconian(baconian(PLAIN))).toBe(PLAIN);
    expect(decode.hex(toHex(PLAIN))).toBe(PLAIN);
    expect(decode.binary(toBinary(PLAIN))).toBe(PLAIN);
    expect(decode.rot13(rot13(PLAIN))).toBe(PLAIN);
  });

  it("looks like a cipher, not the word", () => {
    for (const out of [aristocrat(PLAIN), affine(PLAIN), vigenere(PLAIN, "key")]) expect(out.toLowerCase()).not.toContain("quick");
    expect(baconian("ab")).toBe(`${BACON[0].repeat(5)} ${BACON[0].repeat(4)}${BACON[1]}`);
  });
});

describe("a chained word", () => {
  it("is not heard until the word before it is", async () => {
    const word = "chained test word";
    secrets.push({ hash: await sha256(word.replace(/\s+/g, "")), id: "chained-test", after: "chained-before", onUnlock: () => {} });
    expect(await hear(word)).toBeNull();
    pocket.unlock(wordUnlock("chained-before"));
    expect((await hear(word))?.secret.id).toBe("chained-test");
    secrets.pop();
  });

  it("every cookie after the first waits for the one before", () => {
    const cookies = secrets.filter((s) => s.id.startsWith("cookie-"));
    expect(cookies.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `cookie-${n}`));
    cookies.forEach((s, i) => expect(s.after).toBe(i ? `cookie-${i}` : undefined));
  });
});
