import { expect, it } from "vitest";
import { decryptWithPassword, sha256 } from "../../src/utils/cryptography";
import { SEALED } from "../../src/secrets/sealed";
import { secretHashes } from "../support/secretHashes";

it("every sealed place opens under its own key and holds a real word", async () => {
  expect(Object.keys(SEALED).length).toBeGreaterThan(0);
  for (const [place, blob] of Object.entries(SEALED)) {
    const word = await decryptWithPassword(blob, `addisongoolsbee-place:${place}`);
    expect(secretHashes, place).toContain(await sha256(word));
  }
}, 30_000);
