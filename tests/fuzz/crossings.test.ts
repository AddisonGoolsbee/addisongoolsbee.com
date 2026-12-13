import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { buildMoon } from "../../src/worlds/moon/engine";
import { buildStation } from "../../src/worlds/station/world";
import { buildVault } from "../../src/worlds/vault/engine";
import { HATCH, PAD, RADIUS, surfaceRadius } from "../../src/worlds/moon/terrain";
import { SHAFT } from "../../src/worlds/vault/layout";
import { forget } from "./kit/capture";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { walker } from "./kit/nav";
import { headlessRealm, realmProbe } from "./kit/realm";
import { FLOAT_AWAY, grantAll, insideMoon, moon } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";
import type { Handoff } from "../../src/engine/handoff";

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

  (SEEDS ? it : it.skip)("holds every invariant under random input at the open hatch", () => {
    const { failures, tolerated } = fuzz(shaft, seedList(301, SEEDS || 1), FLOAT_AWAY);
    console.log("shaft fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(shaft, f))).toEqual([]);
  });
});

const padUp = new Vector3(...PAD).normalize();
const pad = padUp.clone().multiplyScalar(surfaceRadius([padUp.x, padUp.y, padUp.z]));

describe("crossing: moon launch pad to the galaxy", () => {
  it("jumping on the pad launches you into the galaxy and you land on Wick", () => {
    localStorage.clear();
    sessionStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forget();
    grantAll();
    const side = new Vector3(0, 0, 1).projectOnPlane(padUp).normalize();
    const start = padUp.clone().multiplyScalar(RADIUS).addScaledVector(side, 4).normalize().multiplyScalar(RADIUS);
    const fwd = pad.clone().sub(start).projectOnPlane(start.clone().normalize()).normalize();
    sessionStorage.setItem("moon:here", JSON.stringify([...start.toArray(), ...fwd.toArray(), 0, 0]));
    const p = realmProbe(headlessRealm({ builds: { moon: buildMoon, galaxy: buildGalaxy }, first: "moon" }));
    const spec: PlaceSpec = { id: "pad", open: () => p, inside: insideRealm };
    const w = walker(spec, p);
    w.wait(0.3);
    const onPad = w.walkTo(pad, 0.4, 10);
    w.wait(0.5);
    const armed = p.status!().armed === "1";
    p.key("Space", true);
    w.tick();
    w.tick();
    p.key("Space", false);
    const crossed = w.wait(12, () => p.realm.current === "galaxy");
    const landed = w.wait(20, () => p.realm.current === "galaxy" && p.status!().mode !== "arrive" && Math.abs(p.state()!.body.velocity.length()) < 0.2);
    console.log("pad", { onPad, armed, crossed, landed, crossings: p.realm.crossings.map((c) => `${c.from}>${c.to}:${c.h.phase ?? ""}`), feet: p.state()?.feet.toArray().map((n) => n.toFixed(1)), violation: w.violation, frames: w.frame });
    p.dispose();
    expect(w.violation).toBeNull();
    expect([onPad, armed, crossed, landed]).toEqual([true, true, true, true]);
  });
});

describe("crossing: station pod down to the moon", () => {
  it("pulling the pod handle launches the pod, and it lands you on the moon by its pad", () => {
    localStorage.clear();
    sessionStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forget();
    grantAll();
    const s = realmProbe(headlessRealm({ builds: { station: buildStation }, first: "station" }));
    (window as unknown as { __station: { skipIntro(): void } }).__station.skipIntro();
    const sw = walker({ id: "station", open: () => s, inside: insideRealm }, s);
    sw.wait(0.5);
    const handle = s.targets!().find((t) => t.id === "pod-handle");
    handle?.act?.();
    const launched = sw.wait(20, () => s.realm.handoffs.length > 0);
    const leave = s.realm.handoffs[0] as { route: string; h: Handoff } | undefined;
    s.dispose();
    expect(handle?.id).toBe("pod-handle");
    expect([launched, leave?.route, leave?.h.edge]).toEqual([true, "/moon", "pod"]);
    forget();
    const m = realmProbe(headlessRealm({ builds: { moon: buildMoon }, first: "moon", cold: { handoff: leave!.h } }));
    const mw = walker(moon, m);
    const riding = m.status!().mode === "pod";
    const landed = mw.wait(20, () => m.status!().mode === "play");
    mw.wait(2);
    const feet = m.state()!.feet.clone();
    console.log("pod", { launched, riding, landed, feet: feet.toArray().map((n) => n.toFixed(1)), r: feet.length().toFixed(2), violation: mw.violation, frames: sw.frame + mw.frame });
    m.dispose();
    expect(sw.violation).toBeNull();
    expect(mw.violation).toBeNull();
    expect([riding, landed, insideMoon(feet)]).toEqual([true, true, true]);
  });
});
