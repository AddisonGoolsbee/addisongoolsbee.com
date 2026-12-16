// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildVault } from "../../src/worlds/vault/engine";
import { forget } from "./kit/capture";
import { SEEDS } from "./kit/driver";
import { failed, tour } from "./kit/reach";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";
import { nearVault, VAULT_THINGS } from "./places/vault-things";

const fresh = () => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  grantAll();
};

const SAMPLE = new Set(["dial", "wheel", "plaque", "chart", "hammer", "stone", "capsule", "lever", "switch-0", "/v0_1", "crate-low", "jug-prints"]);

describe("vault reach", () => {
  it("every declared vault interactable (a sample of them by default) is reachable from the antechamber and does what it says", () => {
    fresh();
    const p = realmProbe(headlessRealm({ builds: { vault: buildVault }, first: "vault" }));
    const spec = { id: "vault", open: () => p, inside: insideRealm };
    const r = tour(spec, p, VAULT_THINGS, (id) => SEEDS > 0 || SAMPLE.has(id), { sprint: false, near: nearVault(p), click: true, drag: true, settle: 4, walk: 20 });
    console.log("vault reach", r.frames, "frames", JSON.stringify(r.violation), "failed", JSON.stringify(failed(r.results)), "gated", JSON.stringify(r.gated), "ids", JSON.stringify(r.results.map((x) => x.id)));
    p.dispose();
    expect(r.undeclared).toEqual([]);
    expect(r.violation).toBeNull();
    expect(failed(r.results)).toEqual([]);
  });
});
