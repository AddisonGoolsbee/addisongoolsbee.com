import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { buildVault } from "../../src/worlds/vault/engine";
import { forget } from "./kit/capture";
import { failed, tour } from "./kit/reach";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";
import { VAULT_THINGS } from "./places/vault-things";

const fresh = () => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  grantAll();
};

const nearVault = (p: { state(): { feet: Vector3 } | null }) => (at: Vector3) => {
  const feet = p.state()!.feet;
  const flat = new Vector3(feet.x - at.x, 0, feet.z - at.z);
  if (flat.length() < 3) return;
  flat.setLength(1.6);
  (window as unknown as { __vault: { teleport(x: number, z: number, yaw: number): void } }).__vault.teleport(at.x + flat.x, at.z + flat.z, Math.atan2(flat.x, flat.z));
};

describe("vault reach", () => {
  it("every declared vault interactable is reachable and does what it says", () => {
    fresh();
    const p = realmProbe(headlessRealm({ builds: { vault: buildVault }, first: "vault" }));
    const spec = { id: "vault", open: () => p, inside: insideRealm };
    const r = tour(spec, p, VAULT_THINGS, () => true, { sprint: false, near: nearVault(p) });
    console.log("vault reach", r.frames, "frames", JSON.stringify(r.violation), "failed", JSON.stringify(failed(r.results)), "gated", JSON.stringify(r.gated), "ids", JSON.stringify(r.results.map((x) => x.id)));
    p.dispose();
    expect(r.undeclared).toEqual([]);
    expect(r.violation).toBeNull();
    expect(failed(r.results)).toEqual([]);
  });
});
