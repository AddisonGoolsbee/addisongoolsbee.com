import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { buildMoon } from "../../src/worlds/moon/engine";
import { PAD, RADIUS, surfaceRadius } from "../../src/worlds/moon/terrain";
import { forget } from "./kit/capture";
import type { PlaceSpec } from "./kit/driver";
import { walker } from "./kit/nav";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";

const up = new Vector3(...PAD).normalize();
const pad = up.clone().multiplyScalar(surfaceRadius([up.x, up.y, up.z]));

describe("crossing: moon launch pad to the galaxy", () => {
  it("jumping on the pad launches you into the galaxy and you land on Wick", () => {
    localStorage.clear();
    sessionStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forget();
    grantAll();
    const side = new Vector3(0, 0, 1).projectOnPlane(up).normalize();
    const start = up.clone().multiplyScalar(RADIUS).addScaledVector(side, 4).normalize().multiplyScalar(RADIUS);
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
