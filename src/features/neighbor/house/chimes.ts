import { Group, Mesh, Vector3 } from "three";
import { hash, toon, withOutline } from "../../../engine/style";
import { assemble, chamferBox, lathe, part, rgb, rod } from "../../../engine/style/shapes";
import { CHIMES } from "./layout";
import { domeHeight } from "./room";
import { mix } from "./tint";

export const NOTES = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093];
const LENGTHS = [0.56, 0.5, 0.45, 0.4, 0.36, 0.32];
const RING = 0.12;

interface Tube {
  pivot: Group;
  ax: number;
  az: number;
  vx: number;
  vz: number;
  omega: number;
}

export function createChimes(o: { onRing(note: number, gain: number): void }) {
  const group = new Group();
  group.position.copy(CHIMES);
  const mat = toon("#ffffff", { vertexColors: true });
  const cordLen = domeHeight(Math.hypot(CHIMES.x, CHIMES.z)) - CHIMES.y;
  const metal = mix("moonlit-lo", "lagoon", 0.25);
  const wood = mix("gold-deep", "ink", 0.3);
  const top = assemble([
    part(rod(0.007, cordLen, 4), mix("dusk", "ink", 0.3), { at: [0, cordLen / 2, 0] }),
    part(lathe([[0, -0.02], [0.15, -0.015], [0.16, 0.0], [0.14, 0.015], [0, 0.02]], 10), wood, { jitter: 0.05 }),
  ]);
  group.add(withOutline(new Mesh(top, mat)));

  const tubes: Tube[] = LENGTHS.map((len, i) => {
    const a = (i / LENGTHS.length) * Math.PI * 2;
    const pivot = new Group();
    pivot.position.set(Math.cos(a) * RING, -0.02, Math.sin(a) * RING);
    const string = 0.08 + 0.04 * (i % 2);
    pivot.add(new Mesh(part(rod(0.003, string, 3), rgb("ink"), { at: [0, -string / 2, 0] }), mat));
    pivot.add(withOutline(new Mesh(part(lathe([[0.012, 0], [0.016, 0.004], [0.016, len - 0.004], [0.012, len]], 7), metal, { at: [0, -string - len, 0], jitter: 0.06, seed: i }), mat)));
    group.add(pivot);
    return { pivot, ax: 0, az: 0, vx: 0, vz: 0, omega: Math.sqrt(9.8 / (string + len * 0.6)) };
  });
  const clapper = new Group();
  clapper.position.y = -0.02;
  clapper.add(new Mesh(part(rod(0.003, 0.36, 3), rgb("ink"), { at: [0, -0.18, 0] }), mat));
  clapper.add(withOutline(new Mesh(part(lathe([[0, -0.012], [0.05, -0.008], [0.055, 0], [0.05, 0.008], [0, 0.012]], 9), wood), mat)));
  clapper.children[1].position.y = -0.36;
  clapper.add(withOutline(new Mesh(part(chamferBox(0.1, 0.16, 0.012, 0.004), mix("paper-dim", "gold-deep", 0.2), { at: [0, -0.5, 0] }), mat)));
  group.add(clapper);
  const clap = { ax: 0, az: 0, vx: 0, vz: 0 };

  let nextBreeze = 4;
  let lastRing = -1;

  const ring = (now: number, i: number, gain: number) => {
    if (now - lastRing < 0.09) return;
    lastRing = now;
    o.onRing(NOTES[i], gain);
  };

  return {
    group,
    pick: group,
    get swing() {
      return Math.max(...tubes.map((t) => Math.hypot(t.ax, t.az)));
    },
    strike(now: number, i: number, gain: number) {
      tubes[i].vx += 0.5 + gain * 4;
      clap.vx += 0.2;
      lastRing = -1;
      ring(now, i, gain);
    },
    kick(now: number, strength: number) {
      tubes.forEach((t, i) => {
        t.vx += (hash(now, i, 1) - 0.5) * 3.2 * strength;
        t.vz += (hash(now, i, 2) - 0.5) * 3.2 * strength;
      });
      clap.vx += (hash(now, 7, 3) - 0.5) * 2 * strength;
      clap.vz += (hash(now, 8, 3) - 0.5) * 2 * strength;
      const first = Math.floor(hash(now, 4, 4) * NOTES.length);
      ring(now, first, 0.05 * strength + 0.02);
    },
    frame(now: number, dt: number, level: number) {
      if (now > nextBreeze) {
        nextBreeze = now + 7 + hash(now, 2, 9) * 8;
        const i = Math.floor(hash(now, 3, 9) * tubes.length);
        tubes[i].vx += 0.22;
        clap.vx += 0.15;
        lastRing = -1;
        ring(now, i, 0.035);
      }
      const h = Math.min(dt, 1 / 30);
      tubes.forEach((t, i) => {
        t.vx += (-t.omega * t.omega * t.ax - 1.1 * t.vx) * h;
        t.vz += (-t.omega * t.omega * t.az - 1.1 * t.vz) * h;
        t.ax += t.vx * h;
        t.az += t.vz * h;
        const dx = t.ax - clap.ax;
        const dz = t.az - clap.az;
        if (level > 0.15 && Math.hypot(dx, dz) > 0.28 && Math.hypot(t.vx, t.vz) > 0.6) ring(now, i, 0.02 + 0.03 * level);
        t.pivot.rotation.set(t.az, 0, -t.ax);
      });
      clap.vx += (-9 * clap.ax - 1.4 * clap.vx + Math.sin(now * 0.7) * 0.03) * h;
      clap.vz += (-9 * clap.az - 1.4 * clap.vz + Math.cos(now * 0.5) * 0.03) * h;
      clap.ax += clap.vx * h;
      clap.az += clap.vz * h;
      clapper.rotation.set(clap.az, 0, -clap.ax);
      group.rotation.y = Math.sin(now * 0.13) * 0.2;
    },
  };
}

export type Chimes = ReturnType<typeof createChimes>;
export const chimeAt = (out = new Vector3()) => out.copy(CHIMES).setY(CHIMES.y - 0.4);
