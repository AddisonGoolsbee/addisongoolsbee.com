// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { buildMoon } from "../../src/worlds/moon/engine";
import { buildStation } from "../../src/worlds/station/world";
import { forget } from "./kit/capture";
import { walker } from "./kit/nav";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll, insideMoon } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";

describe("crossing: station pod down to the moon", () => {
  it("pulling the pod handle all the way down rides the pod into the moon without a cut, and lands you on the moon by its pad", () => {
    localStorage.clear();
    sessionStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    forget();
    grantAll();
    const s = realmProbe(headlessRealm({ builds: { station: buildStation, moon: buildMoon }, first: "station" }));
    (window as unknown as { __station: { skipIntro(): void } }).__station.skipIntro();
    const sw = walker({ id: "station", open: () => s, inside: insideRealm }, s);
    sw.wait(0.5);
    const handle = s.targets!().find((t) => t.id === "pod-handle");
    handle?.grip?.start?.(handle.object.getWorldPosition(new Vector3()));
    sw.wait(1.5, () => false, () => (handle?.grip?.move(0.02), []));
    handle?.grip?.end?.();
    let riding = false;
    const crossed = sw.wait(30, () => s.realm.current === "moon");
    const landed = sw.wait(20, () => {
      riding ||= s.realm.status("moon").mode === "pod";
      return riding && s.realm.status("moon").mode === "play";
    });
    sw.wait(2);
    const feet = s.state()!.feet.clone();
    const edges = s.realm.crossings.map((c) => `${c.from}>${c.to}:${c.edge}`);
    console.log("pod", { crossed, edges, handoffs: s.realm.handoffs.length, riding, landed, feet: feet.toArray().map((n) => n.toFixed(1)), r: feet.length().toFixed(2), violation: sw.violation, frames: sw.frame });
    s.dispose();
    expect(handle?.id).toBe("pod-handle");
    expect(sw.violation).toBeNull();
    expect([crossed, edges, s.realm.handoffs.length]).toEqual([true, ["station>moon:pod"], 0]);
    expect([riding, landed, insideMoon(feet)]).toEqual([true, true, true]);
  });
});
