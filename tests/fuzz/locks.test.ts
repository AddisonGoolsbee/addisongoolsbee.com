import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { walker } from "./kit/nav";
import { insideRealm } from "./places/realm-bounds";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { buildStation } from "../../src/worlds/station/world";
import { buildVault } from "../../src/worlds/vault/engine";
import { forget } from "./kit/capture";
import { SEEDS } from "./kit/driver";
import { pressAll, type Pressed } from "./kit/locks";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll, openMoon } from "./places/moon";
import { nearVault } from "./places/vault-things";

const kind = (id: string) => id.replace(/[-:]\d+$/, "").replace(/^prop-.*/, "prop");

const OPEN = {
  moon: (keys: boolean) => openMoon(keys ? 0 : 1),
  vault: () => realmProbe(headlessRealm({ builds: { vault: buildVault }, first: "vault" })),
  galaxy: () => realmProbe(headlessRealm({ builds: { galaxy: buildGalaxy }, first: "galaxy" })),
  station: () => realmProbe(headlessRealm({ builds: { station: buildStation }, first: "station" })),
} as const;

function pass(place: keyof typeof OPEN, keys: boolean, only?: string[]) {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  if (keys && place !== "moon") grantAll();
  const p = OPEN[place](keys);
  (window as unknown as { __station?: { skipIntro(): void } }).__station?.skipIntro();
  const seen = new Set<string>();
  const pick = (t: { id: string }) => (only ? only.includes(t.id) : !/^line-/.test(t.id)) && !seen.has(kind(t.id)) && !!seen.add(kind(t.id));
  const out = pressAll(p, pick, { force: place === "station", drop: place === "vault" ? "KeyE" : "KeyQ", near: place === "vault" ? nearVault(p) : undefined });
  p.dispose();
  return out;
}

const LOCKED: Record<string, string[]> = { moon: ["wheel", "stage-door"], vault: ["/arcade"], galaxy: [], station: ["pod-handle"] };
// L1 (bugs-fuzz.md): pushing the vault's arcade cabinet screen without the freight key does nothing at all.
const SILENT_LOCKS: Record<string, string[]> = { moon: [], vault: ["/arcade"], galaxy: [], station: [] };

describe("locked things answer when you have no key", () => {
  for (const place of ["moon", "vault", "station"] as const)
    it(`${place}: each declared lock, used with no key, does something you can see or hear`, () => {
      const rows = pass(place, false, LOCKED[place]);
      console.log(place, "declared locks", JSON.stringify(rows.map((r) => ({ id: r.id, enabled: r.enabled, what: r.changes.slice(0, 4).join(" ") }))));
      expect(rows.map((r) => r.id).sort()).toEqual([...LOCKED[place]].sort());
      expect(rows.filter((r) => !r.enabled || !r.changes.length).map((r) => r.id)).toEqual(SILENT_LOCKS[place]);
    });

  for (const place of Object.keys(OPEN) as (keyof typeof OPEN)[])
    (SEEDS ? it : it.skip)(`${place}: every interactable that behaves differently with keys does something you can see or hear without them`, () => {
      const without = new Map(pass(place, false).map((r) => [kind(r.id), r]));
      const withKeys = pass(place, true);
      const row = (w: Pressed) => {
        const n = without.get(kind(w.id));
        return { id: w.id, keys: w.enabled ? w.changes.length : "off", none: !n ? "absent" : n.enabled ? n.changes.length : "off", what: n?.changes.slice(0, 4).join(" ") };
      };
      const rows = withKeys.map(row);
      console.log(place, "locks", JSON.stringify(rows));
      const locked = (w: Pressed) => LOCKED[place].includes(w.id) || (w.enabled && w.changes.length > 0);
      const quiet = (w: Pressed) => {
        const n = without.get(kind(w.id));
        return !!n?.enabled && n.changes.length === 0;
      };
      const silent = [...withKeys.filter((w) => locked(w) && quiet(w)).map((w) => w.id), ...LOCKED[place].filter((id) => !without.has(kind(id)) || !without.get(kind(id))!.enabled).map((id) => `${id} (not usable without a key)`)];
      expect(silent).toEqual(SILENT_LOCKS[place]);
    });
});

describe("the vault freight lift without its key", () => {
  it("walking into the arcade cabinet with no keys does not carry you to the arcade", () => {
    localStorage.clear();
    sessionStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forget();
    const p = OPEN.vault();
    const cab = p.targets!().find((t) => t.id === "/arcade")!;
    const w = walker({ id: "vault", open: () => p, inside: insideRealm }, p);
    nearVault(p)(cab);
    w.wait(0.3);
    const at = cab.object.getWorldPosition(new Vector3());
    w.wait(8, () => p.realm.handoffs.length > 0, () => (w.face(at, false), ["KeyW"]));
    const left = p.realm.handoffs.map((h) => h.route);
    console.log("freight without key", { left, violation: w.violation, frames: w.frame });
    p.dispose();
    expect(left).toEqual([]);
  });
});
