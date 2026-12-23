import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3, type Material, type Object3D } from "three";
import { box, type Body, type World } from "../../engine/physics3d";
import { faceted, toon, withOutline } from "../../engine/style";
import { FLOOR, frame } from "./rock";

export const TANK_MAX = 3;
export const LEVER_MAX = 0.7;
const LEVER_REST = -0.45;
export const PIVOT = new Vector3(-0.3, 1.0, 0);
export const TIP_MAX = 1.95;
export const CRADLE_R = 0.18;
const CRADLE_H = 0.32;
const SEAT = 0.25;

interface Part {
  body: Body;
  at: Vector3;
}

export interface Car {
  name: string;
  s: number;
  length: number;
  group: Group;
  parts: Part[];
  position: Vector3;
  q: Quaternion;
}

const Z = new Vector3(0, 0, 1);

export function carPose(theta: number, s: number, position: Vector3, q: Quaternion) {
  const c = theta - s / FLOOR;
  const up = new Vector3(Math.cos(c), 0, Math.sin(c));
  position.copy(up).multiplyScalar(FLOOR);
  return frame(up, new Vector3(-Math.sin(c), 0, Math.cos(c)), q);
}

export type CarPose = (at: number, s: number, position: Vector3, q: Quaternion) => void;

export function buildTrain(world: World, scene: Object3D, theta: number, pose: CarPose = carPose) {
  const bodies = new Set<Body>();
  const cars: Car[] = [];
  const car = (name: string, s: number, length: number) => {
    const c: Car = { name, s, length, group: new Group(), parts: [], position: new Vector3(), q: new Quaternion() };
    pose(theta, s, c.position, c.q);
    c.group.position.copy(c.position);
    c.group.quaternion.copy(c.q);
    scene.add(c.group);
    cars.push(c);
    return c;
  };
  const add = (c: Car, size: [number, number, number], x: number, y: number, z: number, material: Material | null, solid = true) => {
    const at = new Vector3(x, y, z);
    let mesh: Mesh | null = null;
    if (material) {
      mesh = withOutline(new Mesh(faceted(new BoxGeometry(...size)), material));
      mesh.position.copy(at);
      c.group.add(mesh);
    }
    if (solid) {
      const body = world.add({ shape: box(...size), kind: "kinematic", position: at.clone().applyQuaternion(c.q).add(c.position), quaternion: c.q.clone(), friction: 1 });
      world.keepAwake(body);
      bodies.add(body);
      c.parts.push({ body, at });
    }
    return mesh;
  };
  const wheels = (c: Car) => {
    for (const x of [-0.42, 0.42])
      for (const z of [-c.length / 2 + 0.4, c.length / 2 - 0.4]) {
        const w = new Mesh(faceted(new CylinderGeometry(0.22, 0.22, 0.1, 8)), toon("ink"));
        w.rotation.z = Math.PI / 2;
        w.position.set(x, -0.18, z);
        c.group.add(w);
      }
  };

  const red = toon("berry");
  const dark = toon("dusk");
  const brass = toon("gold");
  const wood = toon("#a87a4e");

  const loco = car("loco", 0, 3);
  add(loco, [1.1, 0.2, 3], 0, 0, 0, red);
  const boiler = withOutline(new Mesh(faceted(new CylinderGeometry(0.42, 0.42, 1.7, 10)), dark));
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 0.52, 0.6);
  loco.group.add(boiler);
  add(loco, [0.84, 0.84, 1.7], 0, 0.52, 0.6, null);
  for (const z of [0.05, 0.75]) {
    const band = new Mesh(new TorusGeometry(0.43, 0.03, 4, 12), brass);
    band.position.set(0, 0.52, z);
    loco.group.add(band);
  }
  const stack = withOutline(new Mesh(faceted(new CylinderGeometry(0.16, 0.11, 0.5, 8)), dark));
  stack.position.set(0, 1.12, 1.15);
  loco.group.add(stack);
  add(loco, [0.3, 0.5, 0.3], 0, 1.12, 1.15, null);
  const lamp = new Mesh(new IcosahedronGeometry(0.13, 1), new MeshBasicMaterial({ color: "#fff5dc" }));
  lamp.position.set(0, 0.62, 1.48);
  loco.group.add(lamp);
  add(loco, [1.1, 0.95, 0.08], 0, 0.57, -0.3, red);
  for (const x of [-0.43, 0.43]) add(loco, [0.24, 0.95, 0.08], x, 1.52, -0.3, red);
  add(loco, [1.1, 0.12, 0.08], 0, 1.94, -0.3, red);
  add(loco, [0.08, 1.95, 1.2], 0.51, 1.07, -0.9, red);
  add(loco, [1.2, 0.08, 1.4], 0, 2.08, -0.9, dark);
  add(loco, [0.08, 1.95, 0.08], -0.51, 1.07, -1.46, brass);
  add(loco, [0.94, 1.5, 0.08], 0.04, 0.85, -1.42, red);
  add(loco, [0.22, 0.85, 0.36], 0.3, 0.52, -0.62, wood);
  const slot = new Mesh(new BoxGeometry(0.05, 0.03, 0.3), toon("ink"));
  slot.position.set(0.3, 0.96, -0.62);
  loco.group.add(slot);
  const knob = new Group();
  knob.position.set(0.3, 0.96, -0.62);
  const knobHead = withOutline(new Mesh(faceted(new IcosahedronGeometry(0.06, 0)), toon("gold")));
  knobHead.position.y = 0.34;
  const knobStem = new Mesh(new CylinderGeometry(0.018, 0.018, 0.34, 5), toon("ink"));
  knobStem.position.y = 0.17;
  knob.add(knobHead, knobStem);
  loco.group.add(knob);
  wheels(loco);

  const tender = car("tender", 2.65, 1.9);
  add(tender, [1.1, 0.2, 1.9], 0, 0, 0, dark);
  for (const x of [-0.51, 0.51]) add(tender, [0.08, 0.6, 1.9], x, 0.4, 0, red);
  for (const z of [-0.91, 0.91]) add(tender, [1.1, 0.6, 0.08], 0, 0.4, z, red);
  const water = new Mesh(new BoxGeometry(0.94, 0.02, 1.74), new MeshBasicMaterial({ color: "#5fd6e8", transparent: true, opacity: 0.85 }));
  water.visible = false;
  tender.group.add(water);
  const glass = new Mesh(new CylinderGeometry(0.05, 0.05, 0.62, 8), new MeshBasicMaterial({ color: "#e8edff", transparent: true, opacity: 0.25, depthWrite: false }));
  glass.position.set(-0.6, 0.42, 0.55);
  const column = new Mesh(new CylinderGeometry(0.035, 0.035, 1, 8), new MeshBasicMaterial({ color: "#5fd6e8" }));
  column.position.set(-0.6, 0.12, 0.55);
  column.scale.y = 0.001;
  tender.group.add(glass, column);
  for (const y of [0.1, 0.74]) {
    const cap = new Mesh(new CylinderGeometry(0.07, 0.07, 0.04, 8), brass);
    cap.position.set(-0.6, y, 0.55);
    tender.group.add(cap);
  }
  wheels(tender);

  const cradle = new Group();
  cradle.position.copy(PIVOT);
  tender.group.add(cradle);
  const cradleParts: { body: Body; at: Vector3 }[] = [];
  const cradlePart = (size: [number, number, number], x: number, y: number, z: number, material: Material) => {
    const m = withOutline(new Mesh(faceted(new BoxGeometry(...size)), material));
    m.position.set(x, y, z);
    cradle.add(m);
    const body = world.add({ shape: box(...size), kind: "kinematic", position: new Vector3(x, y, z).add(PIVOT).applyQuaternion(tender.q).add(tender.position), quaternion: tender.q.clone(), friction: 1 });
    world.keepAwake(body);
    bodies.add(body);
    cradleParts.push({ body, at: new Vector3(x, y, z) });
  };
  cradlePart([0.38, 0.04, 0.38], 0, -SEAT - 0.02, 0, brass);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    cradlePart([0.04, CRADLE_H, 0.04], Math.sin(a) * CRADLE_R, -SEAT + CRADLE_H / 2, Math.cos(a) * CRADLE_R, brass);
  }
  const ring = new Mesh(new TorusGeometry(CRADLE_R, 0.02, 4, 12), brass);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -SEAT + CRADLE_H;
  cradle.add(ring);
  cradlePart([0.3, 0.05, 0.05], -0.36, 0, 0, dark);
  const handle = withOutline(new Mesh(faceted(new IcosahedronGeometry(0.07, 0)), toon("berry")));
  handle.position.set(-0.5, 0, 0);
  cradle.add(handle);
  const axle = new Mesh(new CylinderGeometry(0.03, 0.03, 0.1, 6), toon("ink"));
  axle.rotation.x = Math.PI / 2;
  axle.position.z = CRADLE_R + 0.05;
  cradle.add(axle);
  const bracket = withOutline(new Mesh(faceted(new BoxGeometry(0.06, 0.42, 0.06)), dark));
  bracket.position.set(PIVOT.x, 0.85, CRADLE_R + 0.1);
  tender.group.add(bracket);

  const coach = car("coach", 5.2, 2.8);
  add(coach, [1.1, 0.2, 2.8], 0, 0, 0, toon("moonlit"));
  for (const z of [-0.95, 0.95]) add(coach, [1.0, 0.4, 0.4], 0, 0.3, z, wood);
  add(coach, [1.2, 0.08, 2.9], 0, 2.0, 0, dark);
  for (const x of [-0.51, 0.51]) for (const z of [-1.36, 1.36]) add(coach, [0.08, 1.9, 0.08], x, 1.05, z, brass);
  add(coach, [0.06, 0.5, 2.8], 0.52, 0.35, 0, red);
  wheels(coach);

  return {
    cars,
    loco,
    tender,
    coach,
    bodies,
    knob,
    knobHead,
    cradle,
    handle,
    water,
    column,
    lamp,
    stackTop: new Vector3(0, 1.4, 1.15),
    // driving is capped at the world's top speed, so a jump further than one step has to be placed
    place(theta: number, offset: Vector3) {
      const q = new Quaternion();
      for (const c of cars) {
        pose(theta, c.s, c.position, c.q);
        c.position.add(offset);
        for (const part of c.parts) part.body.teleport(part.at.clone().applyQuaternion(c.q).add(c.position), q.copy(c.q));
      }
      for (const part of cradleParts) part.body.teleport(part.at.clone().add(PIVOT).applyQuaternion(tender.q).add(tender.position), q.copy(tender.q));
    },
    drive(theta: number, alpha: number, h: number, offset?: Vector3) {
      const p = new Vector3();
      const q = new Quaternion();
      const tip = new Quaternion().setFromAxisAngle(Z, -alpha);
      for (const c of cars) {
        pose(theta, c.s, c.position, c.q);
        if (offset) c.position.add(offset);
        for (const part of c.parts) part.body.drive(p.copy(part.at).applyQuaternion(c.q).add(c.position), c.q, h);
      }
      q.copy(tender.q).multiply(tip);
      for (const part of cradleParts) part.body.drive(p.copy(part.at).applyQuaternion(tip).add(PIVOT).applyQuaternion(tender.q).add(tender.position), q, h);
    },
    show(theta: number, alpha: number, lever: number, offset?: Vector3) {
      knob.rotation.x = LEVER_REST + lever;
      for (const c of cars) {
        pose(theta, c.s, c.group.position, c.group.quaternion);
        if (offset) c.group.position.add(offset);
      }
      cradle.quaternion.setFromAxisAngle(Z, -alpha);
    },
  };
}

export type Train = ReturnType<typeof buildTrain>;
