import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { buildMoon } from "../../src/worlds/moon/engine";
import { buildVault } from "../../src/worlds/vault/engine";
import { HATCH, RADIUS, surfaceRadius } from "../../src/worlds/moon/terrain";
import { SHAFT } from "../../src/worlds/vault/layout";
import { forget } from "./kit/capture";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { walker } from "./kit/nav";
import { headlessRealm, realmProbe } from "./kit/realm";
import { FLOAT_AWAY, grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";

const up = new Vector3(...HATCH).normalize();
const hatchBase = up.clone().multiplyScalar(surfaceRadius([up.x, up.y, up.z]));
const side = new Vector3(1, 0, 0).projectOnPlane(up).normalize();

const open = (seed: number) => {
  grantAll();
  const angle = (seed % 8) * (Math.PI / 4);
  const dir = up.clone().multiplyScalar(RADIUS).addScaledVector(side.clone().applyAxisAngle(up, angle), 2.6).normalize();
  const fwd = hatchBase.clone().sub(dir.clone().multiplyScalar(RADIUS)).projectOnPlane(dir).normalize();
  sessionStorage.setItem("moon:here", JSON.stringify([...dir.multiplyScalar(RADIUS).toArray(), ...fwd.toArray(), 0, 1]));
  return realmProbe(headlessRealm({ builds: { moon: buildMoon, vault: buildVault }, first: "moon" }));
};

const shaft: PlaceSpec = { id: "shaft", open, inside: insideRealm, frames: 400 };

const fresh = (seed: number) => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  return open(seed);
};

describe("crossing: moon hatch to the vault and back", () => {
  it("falls down the open hatch into the vault and climbs the rungs back onto the moon", () => {
    const p = fresh(0);
    const w = walker(shaft, p);
    w.wait(0.3);
    const fell = w.wait(8, () => p.realm.current === "vault", () => {
      w.face(hatchBase, false);
      return ["KeyW"];
    });
    const landed = w.wait(10, () => p.state()!.feet.y < 0.3 && Math.abs(p.state()!.body.velocity.y) < 0.05);
    const foot = p.state()!.feet.clone();
    w.walkTo(new Vector3(SHAFT.r - 0.35, 0, 0), 0.15, 6);
    const climbed = w.wait(60, () => p.realm.current === "moon" && p.state()!.feet.length() > RADIUS - 1, () => {
      if (p.realm.current === "vault") w.face(new Vector3(10, p.state()!.feet.y + 1.6, 0), false);
      p.aim!(p.view!().yaw, 1.2);
      return ["KeyW"];
    });
    const out = w.wait(10, () => p.status!().climb === "" && p.status!().mode === "play" && p.state()!.feet.distanceTo(hatchBase) > 1.2, () => ["KeyW"]);
    console.log("shaft", { fell, landed, foot: foot.toArray().map((n) => n.toFixed(2)), climbed, out, crossings: p.realm.crossings.map((c) => `${c.from}>${c.to}:${c.h.phase ?? ""}`), violation: w.violation, frames: w.frame });
    p.dispose();
    expect(w.violation).toBeNull();
    expect([fell, landed, climbed, out]).toEqual([true, true, true, true]);
  });

  it("holds every invariant under random input at the open hatch", () => {
    const { failures, tolerated } = fuzz(shaft, seedList(301, SEEDS || 1), FLOAT_AWAY);
    console.log("shaft fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(shaft, f))).toEqual([]);
  });
});
