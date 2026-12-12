import * as THREE from "three";
import type { Body, World } from "../../../engine/physics3d";
import type { Interact } from "../../../engine/interact";
import { createJug, type Jug } from "../../../engine/props/jug";

const SHORT_REACH = 1;
const SHORT_COOLDOWN = 6;
const FALL = -8;
const CLEAR = 0.6;

export interface Appliance {
  id: string;
  at: THREE.Vector3;
  short(): void;
}

interface Spot {
  id: string;
  at: THREE.Vector3;
  fill: number;
  capped: boolean;
}

interface Placed {
  spot: Spot;
  jug: Jug;
  off: () => void;
}

export function placeJugs(o: { physics: World; scene: THREE.Scene; interact: Interact; walking: () => boolean; grab: (body: Body, object: THREE.Object3D) => void; row: THREE.Vector3[]; stool: THREE.Vector3; appliances: Appliance[] }) {
  const spots: Spot[] = [
    ...o.row.map((at, k) => ({ id: `jug-row-${k}`, at, fill: [1, 0.8, 0.5][k], capped: k !== 1 })),
    { id: "jug-stool", at: o.stool.clone(), fill: 0.7, capped: false },
  ];
  const placed: Placed[] = [];
  const shorted = new Map<string, number>();
  let time = 0;

  const place = (spot: Spot) => {
    const jug = createJug(o.physics, o.scene, { position: spot.at, fill: spot.fill, capped: spot.capped, name: spot.id });
    const off = o.interact.register({ id: spot.id, object: jug.object, label: "Water jug", enabled: () => o.walking() && !jug.body.held, act: () => o.grab(jug.body, jug.object) });
    placed.push({ spot, jug, off });
  };
  spots.forEach(place);
  const clear = (spot: Spot) => placed.every((p) => p.jug.body.position.distanceTo(spot.at) > CLEAR);
  const waiting = new Set<Spot>();

  const remove = (p: Placed) => {
    p.off();
    p.jug.dispose();
    placed.splice(placed.indexOf(p), 1);
  };

  return {
    update(dt: number) {
      time += dt;
      for (const spot of [...waiting])
        if (clear(spot)) {
          waiting.delete(spot);
          place(spot);
        }
      for (const p of [...placed]) {
        if (p.jug.body.position.y < FALL) {
          remove(p);
          waiting.add(p.spot);
          continue;
        }
        if (!p.jug.spilling) continue;
        const at = p.jug.body.position;
        for (const a of o.appliances) {
          if (Math.hypot(at.x - a.at.x, at.z - a.at.z) > SHORT_REACH || at.y > a.at.y + 1.5) continue;
          const last = shorted.get(a.id);
          if (last !== undefined && time - last < SHORT_COOLDOWN) continue;
          shorted.set(a.id, time);
          a.short();
        }
      }
    },
    part: (id: string) => placed.find((p) => p.spot.id === id)?.jug.object,
    probe: () => placed.map((p) => ({ id: p.spot.id, fill: p.jug.fill, tipped: p.jug.tipped, spilling: p.jug.spilling, at: p.jug.body.position.toArray() })),
    dispose() {
      for (const p of [...placed]) remove(p);
    },
  };
}
