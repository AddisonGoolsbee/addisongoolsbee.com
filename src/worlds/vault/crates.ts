import * as THREE from "three";
import { box, type World } from "../../engine/physics3d";
import { Builder, color, litMaterial } from "./geo";
import { LOOSE_CRATES } from "./layout";

const WOOD = color("#9a6d3c");

function crateMesh(size: number) {
  const b = new Builder();
  const h = size / 2;
  b.box([-h, -h, -h], [h, h, h], WOOD, { jitter: 0.04 });
  const dark = WOOD.clone().multiplyScalar(0.6);
  const t = size * 0.07;
  for (const [x, z] of [
    [-h, -h],
    [h, -h],
    [-h, h],
    [h, h],
  ])
    b.box([x - t, -h, z - t], [x + t, h + 0.005, z + t], dark);
  return new THREE.Mesh(b.geometry(), litMaterial());
}

export function createLooseCrates(world: World, scene: THREE.Scene) {
  return LOOSE_CRATES.map((c) => {
    const mesh = crateMesh(c.size);
    scene.add(mesh);
    const body = world.add({ shape: box(c.size, c.size, c.size), position: new THREE.Vector3(...c.at), mass: c.size * 8, friction: 0.7, name: c.id, sleeping: true });
    world.bind(body, mesh);
    return { id: c.id, mesh, body };
  });
}
