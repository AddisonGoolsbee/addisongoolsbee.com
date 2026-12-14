import * as THREE from "three";
import type { Body, World } from "../../../engine/physics3d";
import type { Interact } from "../../../engine/interact";
import { createJug, type Jug } from "../../../engine/props/jug";
import type { Lure } from "./layout";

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

export function placeJugs(o: {
  physics: World;
  scene: THREE.Scene;
  interact: Interact;
  walking: () => boolean;
  grab: (body: Body, object: THREE.Object3D) => void;
  row: THREE.Vector3[];
  stool: THREE.Vector3;
  lures: Lure[];
}) {
  const spots: Spot[] = [
    ...o.row.map((at, k) => ({ id: `jug-row-${k}`, at, fill: [1, 0.8, 0.5][k], capped: k !== 1 })),
    { id: "jug-stool", at: o.stool.clone(), fill: 0.7, capped: false },
    ...o.lures.map((l) => ({ ...l, at: new THREE.Vector3(...l.at) })),
  ];
  const placed: Placed[] = spots.map((spot) => {
    const jug = createJug(o.physics, o.scene, { position: spot.at, fill: spot.fill, capped: spot.capped, name: spot.id });
    const off = o.interact.register({ id: spot.id, object: jug.object, label: "Water jug", enabled: () => o.walking() && !jug.body.held, act: () => o.grab(jug.body, jug.object) });
    return { spot, jug, off };
  });
  return {
    part: (id: string) => placed.find((p) => p.spot.id === id)?.jug.object,
    probe: () => placed.map((p) => ({ id: p.spot.id, fill: p.jug.fill, tipped: p.jug.tipped, spilling: p.jug.spilling, at: p.jug.body.position.toArray() })),
    dispose() {
      for (const p of placed) {
        p.off();
        p.jug.dispose();
      }
    },
  };
}
