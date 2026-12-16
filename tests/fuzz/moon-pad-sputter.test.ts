// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildMoon } from "../../src/worlds/moon/engine";
import { PAD, RADIUS, SPAWN } from "../../src/worlds/moon/terrain";
import { headingTowards, normalize, scale, surfacePoint } from "../../src/worlds/moon/vec";
import { forget } from "./kit/capture";
import { headlessRealm, realmProbe } from "./kit/realm";

const onPad = () => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  const pad = normalize(PAD);
  const at = surfacePoint(pad, headingTowards(pad, SPAWN), 0.3 / RADIUS);
  sessionStorage.setItem("moon:here", JSON.stringify([...scale(at, RADIUS), ...headingTowards(at, SPAWN), 0, 0]));
  return realmProbe(headlessRealm({ builds: { moon: buildMoon }, first: "moon" }));
};

type Press = "press" | "tap" | "hold";

const jumpOnPad = (dt: number, press: Press = "press") => {
  const p = onPad();
  const s = () => p.status();
  const n = (k: string) => Number(s()[k]);
  for (let t = 0; t < 4 && !(s().mode === "play" && s().armed === "1"); t += dt) p.tick(dt, true);
  for (let t = 0; t < 1.5; t += dt) p.tick(dt, true);
  const before = n("sputters");
  const jumps = n("jumps");
  p.key("Space", true);
  if (press === "tap") p.key("Space", false);
  for (let t = 0; t < 2 && n("jumps") === jumps; t += dt) p.tick(dt, true);
  if (press === "press") p.key("Space", false);
  let air = 0;
  for (let t = 0; t < 6; t += dt) {
    p.tick(dt, true);
    if (s().grounded !== "true") air += dt;
    if (air > 0 && s().grounded === "true" && t > 1) break;
  }
  if (press === "hold") {
    for (let t = 0; t < 1; t += dt) p.tick(dt, true);
    p.key("Space", false);
  }
  const out = `${press} at ${dt.toFixed(3)} s: ${n("jumps") - jumps} jump, ${n("sputters") - before} sputters, ${air > 1 ? "aloft over 1 s" : "short hop"}`;
  p.dispose();
  return out;
};

describe("moon launch pad without its piece", () => {
  it("sputters once as you jump off it and once as you land back on it, at any frame step and however the press comes", () => {
    const runs = (["press", "tap", "hold"] as const).flatMap((press) => [1 / 60, 1 / 30, 1 / 20, 1 / 12, 1 / 8, 1 / 5].map((dt) => jumpOnPad(dt, press)));
    expect(runs).toEqual(runs.map((r) => r.replace(/: .*/, ": 1 jump, 2 sputters, aloft over 1 s")));
  });
});
