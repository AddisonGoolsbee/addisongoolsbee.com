// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { attempt, fits, keyItem, KEY_ITEMS, LOCKS, lockItem, lockOpen, release, syncKeys } from "../../src/pocket/locks";
import { forgetKeys, grant } from "../../src/secrets/keys";
import { chain } from "../../src/pocket/chain";
import { FIND, MOON_DEFS } from "../../src/worlds/moon/finds/defs";
import { buildModel } from "../../src/pocket/ui/models";

pocket.register(MOON_DEFS);
pocket.register(chain);

beforeEach(() => {
  forgetKeys();
  pocket.reset();
  localStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
});

describe("locks and the keys you carry", () => {
  it("gives a key you can hold when a word grants a place key that has a lock, and only then", () => {
    expect(pocket.has(keyItem("vault"))).toBe(false);
    grant("vault");
    syncKeys();
    expect(pocket.has(keyItem("vault"))).toBe(true);
    grant("lab");
    syncKeys();
    expect(pocket.items().filter((id) => id.startsWith("key:"))).toEqual([keyItem("vault")]);
  });

  it("never opens a lock by itself: carrying the key is not enough, it has to be in your hand", () => {
    grant("galaxy");
    syncKeys();
    expect(pocket.has(keyItem("galaxy"))).toBe(true);
    expect(lockOpen("moon-pad")).toBe(false);
    expect(attempt("moon-pad")).toBe("empty");
    expect(lockOpen("moon-pad")).toBe(false);
  });

  it("refuses the wrong thing in hand and opens for the right one", () => {
    grant("galaxy", "vault");
    syncKeys();
    pocket.hold(keyItem("vault"));
    expect(fits("moon-pad")).toBe(false);
    expect(attempt("moon-pad")).toBe("wrong");
    expect(lockOpen("moon-pad")).toBe(false);
    pocket.hold(keyItem("galaxy"));
    expect(fits("moon-pad")).toBe(true);
    expect(attempt("moon-pad")).toBe("open");
    expect(lockOpen("moon-pad")).toBe(true);
    expect(attempt("moon-pad")).toBe("done");
  });

  it("keeps a key while any of its locks is shut and takes it once they are all open", () => {
    grant("vault");
    syncKeys();
    pocket.hold(keyItem("vault"));
    expect(attempt("moon-hatch")).toBe("open");
    expect(pocket.has(keyItem("vault"))).toBe(true);
    pocket.hold(keyItem("vault"));
    expect(attempt("arcade-freight")).toBe("open");
    expect(pocket.has(keyItem("vault"))).toBe(false);
    expect(pocket.found(keyItem("vault"))).toBe(true);
  });

  it("spends the Brass Key at the loft door and records the Stage Door find", () => {
    pocket.give(FIND.key);
    pocket.hold(FIND.key);
    expect(lockItem("moon-loft")).toBe(FIND.key);
    expect(attempt("moon-loft")).toBe("open");
    expect(pocket.found(FIND.door)).toBe(true);
    expect(pocket.has(FIND.key)).toBe(false);
    expect(lockOpen("moon-loft")).toBe(true);
  });

  it("lets the Spare Key open any one padlock, once", () => {
    pocket.give("spare-key");
    pocket.hold("spare-key");
    expect(fits("moon-pad")).toBe(true);
    expect(attempt("moon-pad")).toBe("open");
    expect(pocket.has("spare-key")).toBe(false);
    expect(lockOpen("moon-hatch")).toBe(false);
  });

  it("opens from the far side without a key, as when you climb up through the hatch", () => {
    release("moon-hatch");
    expect(lockOpen("moon-hatch")).toBe(true);
  });

  it("survives a reload and forgets on a wipe", () => {
    grant("arcade");
    syncKeys();
    pocket.hold(keyItem("arcade"));
    attempt("vault-freight");
    const saved = localStorage.getItem("locks");
    localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(lockOpen("vault-freight")).toBe(false);
    localStorage.setItem("locks", saved!);
    window.dispatchEvent(new StorageEvent("storage", { key: "locks" }));
    expect(lockOpen("vault-freight")).toBe(true);
  });

  it("gives every key a model and a socket shape, and every lock its own item", () => {
    for (const d of KEY_ITEMS) expect(() => buildModel(d.model), d.id).not.toThrow();
    for (const l of LOCKS) expect(pocket.usable(lockItem(l.id)), l.id).toBe(true);
    expect(new Set(LOCKS.map((l) => l.id)).size).toBe(LOCKS.length);
  });

  it("tells keepsakes from things you can use", () => {
    expect(pocket.usable("lint")).toBe(true);
    expect(pocket.usable("token")).toBe(true);
    expect(pocket.usable(FIND.star)).toBe(false);
    expect(pocket.usable(FIND.tag)).toBe(false);
  });
});
