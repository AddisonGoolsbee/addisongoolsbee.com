import { expect, it } from "vitest";
import { decryptWithPassword, sha256 } from "../../src/utils/cryptography";
import { SEALED } from "../../src/secrets/sealed";
import { secretHashes } from "../support/secretHashes";
import { normalize } from "../../src/secrets/spell";

const COPY = new Set(["deep"]);
const NOT_WORDS = (place: string) => place === "qr" || place.startsWith("hint-");

it("every sealed place opens under its own key and holds a real word", async () => {
  expect(Object.keys(SEALED).length).toBeGreaterThan(0);
  for (const [place, blob] of Object.entries(SEALED)) {
    const plain = await decryptWithPassword(blob, `addisongoolsbee-place:${place}`);
    if (NOT_WORDS(place)) {
      expect(plain.length, place).toBeGreaterThan(0);
      continue;
    }
    const word = COPY.has(place) ? (JSON.parse(plain).blurb as string).split(" ").pop()! : plain;
    expect(secretHashes, place).toContain(await sha256(normalize(word)));
  }
}, 30_000);

it("the QR behind the portrait is a square code with finder patterns", async () => {
  const bits = await decryptWithPassword(SEALED.qr, "addisongoolsbee-place:qr");
  const rows = bits.split("\n");
  expect(rows.every((r) => r.length === rows.length)).toBe(true);
  expect(rows[0].slice(0, 7)).toBe("1111111");
  expect(rows[6].slice(0, 7)).toBe("1111111");
});
