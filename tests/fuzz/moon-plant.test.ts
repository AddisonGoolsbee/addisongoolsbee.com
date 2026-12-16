// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import type { Target } from "../../src/engine/interact";
import { surfaceRadius } from "../../src/worlds/moon/terrain";
import { forget } from "./kit/capture";
import { DT, rng } from "./kit/driver";
import { openMoon } from "./places/moon";

type Hook = { stand(p: number[], toward: number[]): void; moonlet(): number[]; loose(kind: "rock", i: number): number[] | undefined };
const hook = () => (window as unknown as { __moon: Hook }).__moon;
const PLANTS = Number(process.env.PLANTS ?? 1000);

describe("planting the moon flag", () => {
  it(`works on every patch of ground you can stand on, by click and by E, ${PLANTS} times`, () => {
    localStorage.clear();
    sessionStorage.clear();
    forget();
    const p = openMoon(1);
    const r = rng(0xf1a6);
    const tick = (n = 1) => {
      for (let i = 0; i < n; i++) p.tick(DT, true);
    };
    const s = () => p.status!();
    const flagTarget = () => p.targets!().find((t) => t.id === "flag") as Target;
    tick(20);
    const tally = { moonlight: 0, planted: 0, moonlet: 0, bounce: 0, fall: 0, hovered: 0, unstandable: 0, silent: 0, byKey: 0, byClick: 0 };
    const refusedOn: Record<string, number> = {};
    const silent: string[] = [];
    let attempts = 0;
    for (let i = 0; attempts < PLANTS && i < PLANTS * 3; i++) {
      const kind = i % 10 === 0 ? "moonlet" : i % 10 === 1 ? "rock" : "ground";
      let feet: Vector3;
      let toward: Vector3;
      if (kind === "moonlet") {
        const [x, y, z, vx, vy, vz] = hook().moonlet();
        const n = Math.hypot(x, y, z);
        feet = new Vector3(x + (x / n) * 1.17 + vx / 30, y + (y / n) * 1.17 + vy / 30, z + (z / n) * 1.17 + vz / 30);
        toward = feet.clone().add(new Vector3(vx, vy, vz).normalize().applyAxisAngle(feet.clone().normalize(), r() * 6.28));
      } else if (kind === "rock") {
        const at = hook().loose("rock", Math.floor(r() * 22));
        if (!at) continue;
        const rock = new Vector3(...at);
        const up = rock.clone().normalize();
        const side = new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).projectOnPlane(up).normalize();
        const dir = rock.clone().addScaledVector(side, 0.6 + r() * 0.6).normalize();
        feet = dir.clone().multiplyScalar(surfaceRadius([dir.x, dir.y, dir.z]) + 0.05);
        toward = rock;
      } else {
        const dir = new Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize();
        feet = dir.clone().multiplyScalar(surfaceRadius([dir.x, dir.y, dir.z]) + 0.05);
        toward = feet.clone().add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).projectOnPlane(dir).normalize());
      }
      hook().stand(feet.toArray(), toward.toArray());
      let grounded = false;
      for (let k = 0; k < 40 && !grounded; k++) {
        tick();
        grounded = s().grounded === "true" && (kind !== "moonlet" || s().riding === "true");
      }
      if (!grounded) {
        tally.unstandable++;
        continue;
      }
      p.aim!(p.view!().yaw, -1.45 + r() * 2.9);
      tick();
      if (p.hovered!()) {
        tally.hovered++;
        continue;
      }
      attempts++;
      const before = { plants: Number(s().plants), refusals: Number(s().refusals), tags: Number(s().tags) };
      const byKey = attempts % 2 === 0;
      if (byKey) {
        p.key("KeyE", true);
        p.key("KeyE", false);
        tally.byKey++;
      } else {
        p.mouse!("down");
        tick();
        p.mouse!("up");
        tally.byClick++;
      }
      tick();
      const flag = s().flag;
      if (Number(s().plants) > before.plants && (flag === "planted" || flag === "moonlet")) {
        tally[flag === "planted" ? "planted" : "moonlet"]++;
        const t = flagTarget();
        t.act?.();
        tick();
      } else if (Number(s().refusals) > before.refusals && (flag === "bounce" || flag === "fall")) {
        tally[flag]++;
        refusedOn[s().refused] = (refusedOn[s().refused] ?? 0) + 1;
        tick(Math.ceil(0.8 / DT));
      } else if (Number(s().tags) > before.tags) {
        tally.moonlight++;
      } else {
        tally.silent++;
        if (silent.length < 10) silent.push(`${kind} ${byKey ? "E" : "click"} at ${s().pos} flag ${flag} grounded ${s().grounded} hover ${s().hover}`);
      }
      expect(s().flag).toBe("held");
    }
    console.log("PLANT FUZZ", JSON.stringify({ attempts, ...tally, refusedOn, silent }));
    p.dispose();
    expect(attempts).toBe(PLANTS);
    expect(silent).toEqual([]);
    expect(refusedOn.ground ?? 0).toBe(0);
    expect(tally.bounce + tally.fall).toBeLessThan(PLANTS * 0.05);
    expect(tally.moonlet).toBeGreaterThan(PLANTS * 0.05);
  });
});
