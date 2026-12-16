import * as THREE from "three";
import { TriMesh, World, box, capsule, convex, convexGeometry, sphere, zone, type Body, type Zone } from "../../engine/physics3d";
import { createJug, type Jug } from "../../engine/props/jug";
import { addHatchShaftColliders } from "../../engine/props/hatchShaft";
import { MOONLET, knockMoonlet, stepMoonlet, type Moonlet } from "./moonlet";
import { GRAVITY, HATCH, RADIUS, surfaceRadius } from "./terrain";
import { normalize, scale } from "./vec";
import { SLAB, type MoonView } from "./world";
import { COLLAR, COLLAR_SEGMENTS } from "./scene/props";

export const PLAYER = { speed: 5, sprint: 1.5, plant: true };
export const LID_HEIGHT = 0.3;
const MOON_RANGE = 2400;
export const LONGEST_FRAME = 0.25;

const Y = new THREE.Vector3(0, 1, 0);
const v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

export interface Loose {
  body: Body;
  object: THREE.Object3D;
  kind: "rock" | "jug";
  index: number;
  tower: number;
  jug?: Jug;
}

const STACK = 0.537;
const FILLS = [0.9, 0.55, 0.3];
const OPEN_TOWER = 5;

export const moonZones = (): Zone[] => [zone.sphere(new THREE.Vector3(), RADIUS, { g: GRAVITY, range: MOON_RANGE - RADIUS, name: "moon" })];

const lip = COLLAR.slice(0, 4);
const COLLAR_RINGS: [number, number][][] = [
  [...lip, [lip[3][0], -1.4], [lip[0][0], -1.4]],
  [[1.45, -0.06], [2.3, -0.06], [2.3, -1.4], [1.45, -1.4]],
];

// Neighbouring segments overlap a hair, so a ray lying in the plane between two of them still lands on one.
const SEAM_OVERLAP = 1e-4;

export function addCollar(world: World, collar: THREE.Object3D) {
  const turn = collar.getWorldQuaternion(new THREE.Quaternion());
  for (const ring of COLLAR_RINGS)
    for (let i = 0; i < COLLAR_SEGMENTS; i++) {
      const points: THREE.Vector3[] = [];
      for (const phi of [(i / COLLAR_SEGMENTS) * Math.PI * 2 - SEAM_OVERLAP, ((i + 1) / COLLAR_SEGMENTS) * Math.PI * 2 + SEAM_OVERLAP]) for (const [r, y] of ring) points.push(new THREE.Vector3(Math.sin(phi) * r, y, Math.cos(phi) * r));
      const hull = convex(points);
      world.add({ kind: "static", friction: 0.9, restitution: 0.1, grabbable: false, shape: hull.shape, position: hull.center.applyMatrix4(collar.matrixWorld), quaternion: turn });
    }
}

export function* buildMoonPhysics(view: MoonView, moonlet: Moonlet) {
  const zones = moonZones();
  const world = new World({ gravity: zones });
  const still = { kind: "static" as const, friction: 0.9, restitution: 0.1, grabbable: false };

  const ground = view.surface;
  world.addMesh(ground);
  yield;
  view.scene.updateMatrixWorld(true);
  addCollar(world, view.hatch.collar);
  yield;
  addHatchShaftColliders(world, view.hatch.shaft);
  for (const mesh of [view.pad.base]) world.addMesh(TriMesh.fromGeometry(mesh.geometry, mesh.matrixWorld, { cell: 1, friction: 0.9, restitution: 0.1 }));

  yield;
  for (const { mesh } of view.boulders) {
    const hull = convexGeometry(mesh.geometry, 48);
    world.add({ ...still, shape: hull.shape, position: hull.center.clone().applyQuaternion(mesh.quaternion).add(mesh.position), quaternion: mesh.quaternion });
  }
  const signUp = v(normalize(view.signBase));
  world.add({ ...still, shape: capsule(0.12, 1.3), position: v(view.signBase).addScaledVector(signUp, 0.65), quaternion: new THREE.Quaternion().setFromUnitVectors(Y, signUp) });

  const hatchUp = v(normalize(HATCH));
  const lidAt = v(scale(normalize(HATCH), surfaceRadius(normalize(HATCH)))).addScaledVector(hatchUp, 0.44 - LID_HEIGHT / 2);
  const wheelAt = lidAt.clone().addScaledVector(hatchUp, LID_HEIGHT / 2 + 0.2);
  const lidHull = convexGeometry(new THREE.CylinderGeometry(1.02, 1.02, LID_HEIGHT, 24), 48);
  const wheelHull = convexGeometry(new THREE.CylinderGeometry(0.53, 0.53, 0.4, 16), 32);
  let lid: Body[] = [];
  const setLid = (closed: boolean) => {
    if (closed && !lid.length)
      lid = [
        world.add({ ...still, shape: lidHull.shape, position: lidHull.center.clone().applyQuaternion(view.hatch.group.quaternion).add(lidAt), quaternion: view.hatch.group.quaternion }),
        world.add({ ...still, shape: wheelHull.shape, position: wheelHull.center.clone().applyQuaternion(view.hatch.group.quaternion).add(wheelAt), quaternion: view.hatch.group.quaternion }),
      ];
    else if (!closed && lid.length) {
      for (const b of lid) world.remove(b);
      lid = [];
    }
  };
  yield;
  const podHull = convexGeometry(view.pod.hull, 32);
  let podBody: Body | null = null;
  const placePod = (pod: THREE.Object3D) => {
    if (podBody) world.remove(podBody);
    podBody = world.add({ ...still, shape: podHull.shape, position: podHull.center.clone().applyQuaternion(pod.quaternion).add(pod.position), quaternion: pod.quaternion.clone() });
  };
  const card = view.sky.card;
  const cardTurn = card.getWorldQuaternion(new THREE.Quaternion());
  for (const solid of view.loft.solids) world.add({ ...still, shape: box(solid.size.x, solid.size.y, solid.size.z), position: solid.center.clone().applyMatrix4(card.matrixWorld), quaternion: cardTurn });
  const slab = convex(view.stage.slab);
  world.add({ ...still, shape: slab.shape, position: slab.center.applyMatrix4(card.matrixWorld), quaternion: cardTurn, name: "sign" });
  const [lo, hi] = view.loft.region;
  const region = new THREE.Box3();
  for (const x of [lo.x, hi.x]) for (const y of [lo.y, hi.y]) for (const z of [lo.z, hi.z]) region.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(card.matrixWorld));
  zones.push(zone.plane(view.loft.up.clone().applyQuaternion(cardTurn).multiplyScalar(-GRAVITY), region.expandByScalar(1), { priority: 1, name: "loft" }));
  const footUp = view.foot.group.position.clone().normalize();
  world.add({ ...still, shape: capsule(0.1, 1.3), position: view.foot.group.position.clone().addScaledVector(footUp, 0.65), quaternion: new THREE.Quaternion().setFromUnitVectors(Y, footUp) });

  const mast = view.hatch.mast.getWorldPosition(new THREE.Vector3());
  const mastUp = mast.clone().normalize();
  world.add({ ...still, shape: capsule(0.08, 1.8), position: mast.clone().addScaledVector(mastUp, 0.95), quaternion: new THREE.Quaternion().setFromUnitVectors(Y, mastUp) });

  const moonletBody = world.add({ shape: sphere(MOONLET.radius), kind: "kinematic", position: v(moonlet.center), friction: 0.9, restitution: 0.2, grabbable: false, name: "moonlet" });
  world.onStep((h) => {
    const delta = stepMoonlet(moonlet, h);
    moonletBody.velocity.set(delta[0] / h, delta[1] / h, delta[2] / h);
  });
  world.onImpact((imp) => {
    const other = imp.a === moonletBody ? imp.b : imp.b === moonletBody ? imp.a : null;
    if (!other?.dynamic || other.mass > 30) return;
    const push = other.velocity.clone().multiplyScalar(Math.min(1, other.mass / 60) * 0.4);
    knockMoonlet(moonlet, [push.x, push.y, push.z]);
  });

  const loose: Loose[] = [];
  const bind = (mesh: THREE.Mesh, kind: Loose["kind"], index: number, tower: number, mass: number, friction: number, restitution: number) => {
    const hull = convexGeometry(mesh.geometry, 40);
    const position = hull.center.clone().applyQuaternion(mesh.quaternion).add(mesh.position);
    const body = world.add({ shape: hull.shape, position, quaternion: mesh.quaternion, mass, friction, restitution, angularDamping: 0.3, sleeping: true, name: kind });
    world.bind(body, mesh, hull.center.clone().negate());
    loose.push({ body, object: mesh, kind, index, tower });
  };
  yield;
  view.rocks.forEach((r, i) => bind(r.mesh, "rock", i, -1, 1.5 + r.radius * 6, 0.8, 0.25));
  yield;

  const turn = new THREE.Quaternion();
  view.towers.forEach((t, i) => {
    world.add({ ...still, shape: box(SLAB.width, SLAB.height, SLAB.width), position: t.slab.position, quaternion: t.quaternion });
    for (let k = 0; k < t.count; k++) {
      const quaternion = turn.setFromAxisAngle(t.up, k * 0.7 + i).clone().multiply(t.quaternion);
      const top = k === t.count - 1;
      const jug = createJug(world, view.scene, { position: t.base.clone().addScaledVector(t.up, k * STACK + 0.002), quaternion, fill: FILLS[k], capped: !(top && i === OPEN_TOWER), name: "jug", sleeping: true });
      loose.push({ body: jug.body, object: jug.object, kind: "jug", index: k, tower: i, jug });
    }
  });

  const keep = keepJugs(world, loose.flatMap((l) => (l.jug ? [{ jug: l.jug, fill: FILLS[l.index] }] : [])));
  const dispose = () => {
    for (const l of loose) l.jug?.dispose();
  };

  return { world, ground, moonletBody, loose, setLid, placePod, keep, dispose };
}

export function keepJugs(world: World, jugs: { jug: Jug; fill: number }[]) {
  const home = jugs.map(({ jug, fill }) => ({ jug, fill, at: jug.body.position.clone(), turn: jug.body.quaternion.clone(), lost: 0 }));
  return (dt: number) => {
    for (const h of home) {
      const b = h.jug.body;
      const far = !b.held && (b.position.length() > 240 || !world.zoneAt(b.position));
      h.lost = far ? h.lost + dt : 0;
      if (h.lost < 5) continue;
      b.teleport(h.at, h.turn);
      h.jug.fill = h.fill;
      h.lost = 0;
    }
  };
}
