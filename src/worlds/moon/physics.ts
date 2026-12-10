import * as THREE from "three";
import { TriMesh, World, box, capsule, convexGeometry, sphere, type Body } from "../../engine/physics3d";
import { MOONLET, knockMoonlet, stepMoonlet, type Moonlet } from "./moonlet";
import { HATCH, surfaceRadius } from "./terrain";
import { normalize, scale } from "./vec";
import { skyFields } from "./sky/layout";
import { addColliders } from "./sky/shapes";
import type { buildWorld } from "./world";

export const PLAYER = { speed: 5, sprint: 1.5 };
export const LID_HEIGHT = 0.3;

const Y = new THREE.Vector3(0, 1, 0);
const v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

export interface Loose {
  body: Body;
  mesh: THREE.Mesh;
  kind: "rock" | "jug";
  index: number;
  tower: number;
}

export function createMoonPhysics(view: ReturnType<typeof buildWorld>, moonlet: Moonlet) {
  const fields = skyFields();
  const world = new World({ gravity: fields.list });
  const still = { kind: "static" as const, friction: 0.9, restitution: 0.1, grabbable: false };

  const ground = TriMesh.fromGeometry(view.ground.geometry, undefined, { cell: 2.5, friction: 0.9, restitution: 0.15 });
  world.addMesh(ground);
  view.scene.updateMatrixWorld(true);
  for (const mesh of [view.hatch.collar, view.hatch.shaft, view.pad.base]) world.addMesh(TriMesh.fromGeometry(mesh.geometry, mesh.matrixWorld, { cell: 1, friction: 0.9, restitution: 0.1 }));
  addColliders(world);

  for (const b of view.boulders) world.add({ ...still, shape: sphere(b.radius), position: v(b.center) });
  const signUp = v(normalize(view.signBase));
  world.add({ ...still, shape: capsule(0.12, 1.3), position: v(view.signBase).addScaledVector(signUp, 0.65), quaternion: new THREE.Quaternion().setFromUnitVectors(Y, signUp) });

  const hatchUp = v(normalize(HATCH));
  const lidAt = v(scale(normalize(HATCH), surfaceRadius(normalize(HATCH)))).addScaledVector(hatchUp, 0.44 - LID_HEIGHT / 2);
  let lid: Body | null = null;
  const setLid = (closed: boolean) => {
    if (closed && !lid) lid = world.add({ ...still, shape: box(1.9, LID_HEIGHT, 1.9), position: lidAt, quaternion: view.hatch.group.quaternion });
    else if (!closed && lid) {
      world.remove(lid);
      lid = null;
    }
  };

  const moonletBody = world.add({ shape: sphere(MOONLET.radius), kind: "kinematic", position: v(moonlet.center), friction: 0.9, restitution: 0.2, grabbable: false, name: "moonlet" });
  world.onStep((h) => {
    const delta = stepMoonlet(moonlet, h);
    moonletBody.velocity.set(delta[0] / h, delta[1] / h, delta[2] / h);
  });
  world.onImpact((imp) => {
    const other = imp.a === moonletBody ? imp.b : imp.b === moonletBody ? imp.a : null;
    if (!other?.dynamic) return;
    const push = other.velocity.clone().multiplyScalar(Math.min(1, other.mass / 60) * 0.4);
    knockMoonlet(moonlet, [push.x, push.y, push.z]);
  });

  const loose: Loose[] = [];
  const bind = (mesh: THREE.Mesh, kind: Loose["kind"], index: number, tower: number, mass: number, friction: number, restitution: number) => {
    const hull = convexGeometry(mesh.geometry, 40);
    const position = hull.center.clone().applyQuaternion(mesh.quaternion).add(mesh.position);
    const body = world.add({ shape: hull.shape, position, quaternion: mesh.quaternion, mass, friction, restitution, angularDamping: 0.3, sleeping: true, name: kind });
    world.bind(body, mesh, hull.center.clone().negate());
    loose.push({ body, mesh, kind, index, tower });
  };
  view.rocks.forEach((r, i) => bind(r.mesh, "rock", i, -1, 1.5 + r.radius * 6, 0.8, 0.25));
  view.towers.forEach((t, i) => t.jugs.forEach((m, k) => bind(m, "jug", k, i, 9, 0.6, 0.2)));

  return { world, fields, ground, moonletBody, loose, setLid };
}

export type MoonPhysics = ReturnType<typeof createMoonPhysics>;
