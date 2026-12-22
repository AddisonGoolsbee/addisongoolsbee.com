// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { gravityAt } from "../../src/engine/physics3d";
import { GAIT } from "../../src/worlds/moon/gait";
import { MOONLET, orbitCenter } from "../../src/worlds/moon/moonlet";
import { moonZones, PLAYER } from "../../src/worlds/moon/physics";
import { surfaceRadius } from "../../src/worlds/moon/terrain";

const fields = moonZones();

function comesBack(from: Vector3, velocity: Vector3, limit = 15) {
  const p = from.clone();
  const v = velocity.clone();
  const g = new Vector3();
  const h = 1 / 120;
  const start = from.length();
  for (let t = 0; t < limit; t += h) {
    v.addScaledVector(gravityAt(fields, p, g), h);
    p.addScaledVector(v, h);
    if (t > 0.5 && p.length() < start) return true;
  }
  return false;
}

const dirs = Array.from({ length: 4000 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 4000;
  const r = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

describe("moon gravity", () => {
  const run = PLAYER.speed * PLAYER.sprint;

  it("brings a sprinting jump back down from the highest ground, whichever way you run", () => {
    const top = dirs.reduce((best, d) => (surfaceRadius([d.x, d.y, d.z]) > surfaceRadius([best.x, best.y, best.z]) ? d : best));
    const feet = top.clone().multiplyScalar(surfaceRadius([top.x, top.y, top.z]));
    const side = new Vector3(0, 1, 0).cross(top).normalize();
    for (let k = 0; k < 8; k++) {
      const along = side.clone().applyAxisAngle(top, (k / 8) * Math.PI * 2);
      expect(comesBack(feet, top.clone().multiplyScalar(GAIT.jump).addScaledVector(along, run))).toBe(true);
    }
  });

  it("brings a jump off the top of the moonlet back down, carried along its orbit", () => {
    const w = (Math.PI * 2) / MOONLET.period;
    for (let i = 0; i < 24; i++) {
      const phase = (i / 24) * Math.PI * 2;
      const c = new Vector3(...orbitCenter(phase));
      const orbit = new Vector3(...orbitCenter(phase + 1e-4)).sub(c).multiplyScalar(w / 1e-4);
      const up = c.clone().normalize();
      const feet = c.clone().addScaledVector(up, MOONLET.radius);
      const velocity = orbit.clone().addScaledVector(up, GAIT.jump);
      expect(comesBack(feet, velocity)).toBe(true);
    }
  });

  it("pulls back anything however fast it left, as hard high up as on the ground", () => {
    for (const speed of [20, 40, 80]) {
      for (const d of [dirs[0], dirs[1333], dirs[2666]]) {
        const feet = d.clone().multiplyScalar(surfaceRadius([d.x, d.y, d.z]));
        expect(comesBack(feet, d.clone().multiplyScalar(speed), 300)).toBe(true);
      }
    }
    for (const height of [140, 600, 2000]) {
      const out = new Vector3(0, 1, 0).multiplyScalar(height);
      expect(gravityAt(fields, out).dot(out.clone().normalize())).toBeCloseTo(-gravityAt(fields, new Vector3(0, 1, 0).multiplyScalar(30)).length(), 6);
    }
  });
});
