import { describe, expect, it } from "vitest";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { buildStation } from "../../src/worlds/station/world";
import { buildVault } from "../../src/worlds/vault/engine";
import { forget } from "./kit/capture";
import { pressAll, type Pressed } from "./kit/locks";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll, openMoon } from "./places/moon";

const kind = (id: string) => id.replace(/[-:]\d+$/, "").replace(/^prop-.*/, "prop");

const OPEN = {
  moon: (keys: boolean) => openMoon(keys ? 0 : 1),
  vault: () => realmProbe(headlessRealm({ builds: { vault: buildVault }, first: "vault" })),
  galaxy: () => realmProbe(headlessRealm({ builds: { galaxy: buildGalaxy }, first: "galaxy" })),
  station: () => realmProbe(headlessRealm({ builds: { station: buildStation }, first: "station" })),
} as const;

function pass(place: keyof typeof OPEN, keys: boolean) {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  if (keys && place !== "moon") grantAll();
  const p = OPEN[place](keys);
  (window as unknown as { __station?: { skipIntro(): void } }).__station?.skipIntro();
  const seen = new Set<string>();
  const out = pressAll(p, (t) => !seen.has(kind(t.id)) && !!seen.add(kind(t.id)));
  p.dispose();
  return out;
}

const SILENT_LOCKS: Record<string, string[]> = { moon: [], vault: [], galaxy: [], station: [] };

describe("locked things answer when you have no key", () => {
  for (const place of Object.keys(OPEN) as (keyof typeof OPEN)[])
    it(`every ${place} interactable that needs a key does something you can see or hear without it`, () => {
      const without = new Map(pass(place, false).map((r) => [r.id, r]));
      const withKeys = pass(place, true);
      const row = (w: Pressed) => {
        const n = without.get(w.id);
        return { id: w.id, keys: w.enabled ? w.changes.length : "off", none: !n ? "absent" : n.enabled ? n.changes.length : "off", what: n?.changes.slice(0, 4).join(" ") };
      };
      const rows = withKeys.map(row);
      console.log(place, "locks", JSON.stringify(rows));
      const silent = withKeys.filter((w) => w.enabled && w.changes.length > 0 && without.get(w.id)?.enabled && without.get(w.id)!.changes.length === 0).map((w) => w.id);
      expect(silent).toEqual(SILENT_LOCKS[place]);
    });
});
