import { beforeEach, describe, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { wipeEverything } from "../../src/secrets/forget";
import { grant, keys } from "../../src/secrets/keys";
import { look, showMoves } from "../../src/secrets/look";
import { RESET_EVENT } from "../../src/secrets/resetEvent";
import { wordUnlock } from "../../src/secrets/words";
import { reset } from "../../src/utils/handlers";
import { partyModeActive, setPartyModeActive } from "../../src/utils/state";

const g = globalThis as Record<string, unknown>;
g.indexedDB ??= { deleteDatabase: () => ({}) };
g.caches ??= { delete: () => Promise.resolve(true) };

describe("the reset words", () => {
  beforeEach(() => {
    wipeEverything();
    pocket.unlock(wordUnlock("tab"));
    grant("moon");
    localStorage.setItem("moon:save", "kept");
    showMoves([{ channel: "persona", id: "sandwich", data: { name: "Sandwich" } }, { channel: "filter", id: "facets" }]);
    setPartyModeActive(true);
  });

  it("put the page back to normal and keep every find, key and save", () => {
    let heard = 0;
    addEventListener(RESET_EVENT, () => heard++, { once: true });
    reset();
    expect(look().persona.id).toBe("default");
    expect(look().filters).toEqual([]);
    expect(partyModeActive()).toBe(false);
    expect(heard).toBe(1);
    expect(pocket.found(wordUnlock("tab"))).toBe(true);
    expect(keys().has("moon")).toBe(true);
    expect(localStorage.getItem("moon:save")).toBe("kept");
  });

  it("leave the full wipe to wipeEverything", () => {
    wipeEverything();
    expect(pocket.found(wordUnlock("tab"))).toBe(false);
    expect(keys().size).toBe(0);
    expect(localStorage.getItem("moon:save")).toBe(null);
    expect(look().persona.id).toBe("default");
  });
});
