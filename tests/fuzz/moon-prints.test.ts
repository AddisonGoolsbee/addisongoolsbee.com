// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3, type Mesh } from "three";
import type { TriMesh } from "../../src/engine/physics3d";
import { forget } from "./kit/capture";
import { DT, rng } from "./kit/driver";
import { openMoon } from "./places/moon";

const hook = () => (window as unknown as { __moon: { prints(): Mesh[]; surface(): TriMesh } }).__moon;

describe("moon footprints", () => {
  it("sit on the ground everywhere you walk: every corner of every print is on the surface, at any slope", () => {
    localStorage.clear();
    sessionStorage.clear();
    forget();
    const p = openMoon(1);
    const r = rng(7);
    for (let seg = 0; seg < 40; seg++) {
      p.key("KeyW", true);
      p.key("ShiftLeft", seg % 3 === 0);
      const turn = (r() - 0.5) * 600;
      for (let i = 0; i < 60; i++) {
        p.look(turn / 60, 0);
        p.tick(DT, false);
      }
    }
    p.key("KeyW", false);
    const ground = hook().surface();
    const worst = { off: 0, at: "" };
    let checked = 0;
    const [walk, trail] = hook().prints();
    for (const mesh of [walk, trail]) {
      const pos = mesh.geometry.getAttribute("position");
      const index = mesh.geometry.getIndex()!;
      const used = new Set<number>();
      for (let i = 0; i < mesh.geometry.drawRange.count; i++) used.add(index.getX(i));
      for (const i of used) {
        const v = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
        const out = v.clone().normalize();
        const hit = ground.raycast(v.clone().addScaledVector(out, 0.5), out.clone().negate(), 1);
        const off = hit ? Math.abs(hit.distance - 0.5) : Infinity;
        checked++;
        if (off > worst.off) {
          worst.off = off;
          worst.at = v.toArray().map((n) => n.toFixed(2)).join(" ");
        }
      }
    }
    console.log("PRINTS", { walked: p.status!().walked, prints: p.status!().prints, checked, worst });
    p.dispose();
    expect(Number(p.status!().prints)).toBeGreaterThan(100);
    expect(checked).toBeGreaterThan(5000);
    expect(worst.off).toBeLessThan(0.012);
  });
});
