import * as THREE from "three";
import type { World } from "../../../engine/physics3d";
import type { Interact } from "../../../engine/interact";
import { createJug, type Jug } from "../../../engine/props/jug";

const STACK = 0.537;
const SHORT_REACH = 1;
const SHORT_COOLDOWN = 6;
const FALL = -8;
const HIT_HEIGHT = 0.52;
const HIT = new THREE.CylinderGeometry(0.14, 0.14, HIT_HEIGHT, 10);
const HIT_MATERIAL = new THREE.MeshBasicMaterial();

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

export function placeJugs(o: { physics: World; scene: THREE.Scene; interact: Interact; walking: () => boolean; tower: THREE.Vector3; stool: THREE.Vector3; appliances: Appliance[] }) {
  const spots: Spot[] = [
    { id: "jug-tower-0", at: o.tower.clone(), fill: 1, capped: true },
    { id: "jug-tower-1", at: o.tower.clone().setY(STACK), fill: 0.5, capped: true },
    { id: "jug-tower-2", at: o.tower.clone().setY(STACK * 2), fill: 0.8, capped: false },
    { id: "jug-stool", at: o.stool.clone(), fill: 0.7, capped: false },
  ];
  const placed: Placed[] = [];
  const shorted = new Map<string, number>();
  let time = 0;

  const place = (spot: Spot) => {
    const jug = createJug(o.physics, o.scene, { position: spot.at, fill: spot.fill, capped: spot.capped, name: spot.id });
    jug.object.traverse((node) => (node.raycast = () => undefined));
    const hit = new THREE.Mesh(HIT, HIT_MATERIAL);
    hit.position.y = HIT_HEIGHT / 2;
    hit.visible = false;
    jug.object.children[0].add(hit);
    const off = o.interact.register({ id: spot.id, object: hit, label: "Water jug", enabled: o.walking });
    placed.push({ spot, jug, off });
  };
  spots.forEach(place);

  const remove = (p: Placed) => {
    p.off();
    p.jug.dispose();
    placed.splice(placed.indexOf(p), 1);
  };

  return {
    update(dt: number) {
      time += dt;
      for (const p of [...placed]) {
        if (p.jug.body.position.y < FALL) {
          remove(p);
          place(p.spot);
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
