import { describe, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { STORE_KEY } from "../../src/pocket/store";
import { forgetEverything } from "../../src/secrets/forget";
import { forgetKeys } from "../../src/secrets/keys";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { buildMoon } from "../../src/worlds/moon/engine";
import { buildStation } from "../../src/worlds/station/world";
import { buildVault } from "../../src/worlds/vault/engine";
import { forget, storageLog, watchStorage } from "./kit/capture";
import { DT, program } from "./kit/driver";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll } from "./places/moon";

const g = globalThis as Record<string, unknown>;
g.indexedDB ??= { deleteDatabase: () => ({}) };
g.caches ??= { delete: () => Promise.resolve(true) };

const FINDS = ["moon-dust", "feather", "watch"];
const BUILDS = { moon: buildMoon, vault: buildVault, galaxy: buildGalaxy, station: buildStation } as const;

const visit = (id: keyof typeof BUILDS, seed: number) => {
  forget();
  const p = realmProbe(headlessRealm({ builds: { [id]: BUILDS[id] }, first: id }));
  for (const seg of program(seed, 90)) {
    for (const k of seg.keys) p.key(k, true);
    for (let i = 0; i < seg.n; i++) {
      p.look(seg.dx / seg.n, seg.dy / seg.n);
      p.tick(DT, false);
    }
    for (const k of seg.keys) p.key(k, false);
  }
  p.dispose();
};

describe("pocket across places", () => {
  it("keeps every find through visits to each realm place, reloads, key loss and storage events", () => {
    localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    for (const id of FINDS) pocket.give(id);
    grantAll();
    watchStorage(true);
    let had = new Set(FINDS);
    const lost = () => [...had].filter((x) => !pocket.found(x));
    for (const [i, id] of (["moon", "vault", "moon", "galaxy", "station"] as const).entries()) {
      visit(id, 700 + i);
      pocket.reload(localStorage.getItem(STORE_KEY));
      window.dispatchEvent(new StorageEvent("storage", { key: STORE_KEY }));
      expect(lost(), id).toEqual([]);
      had = new Set(pocket.discovered());
    }
    forgetKeys();
    sessionStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(lost()).toEqual([]);
    expect(storageLog).toEqual([]);
    watchStorage(false);
  });

  it("empties only through the full wipe", () => {
    for (const id of FINDS) pocket.give(id);
    forgetEverything();
    expect(pocket.count()).toBe(0);
    expect(localStorage.getItem(STORE_KEY)).toBe(null);
  });
});
