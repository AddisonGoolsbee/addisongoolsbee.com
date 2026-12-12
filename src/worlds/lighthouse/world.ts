import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  Quaternion,
  TorusGeometry,
  Vector3,
  type Object3D,
} from "three";
import { box, convex, uniform, type Body } from "../../engine/physics3d";
import type { Handoff } from "../../engine/handoff";
import { createRig } from "../../engine/rig";
import { createSynth } from "../../engine/rig/synth";
import { faceted, moonlight, toon, withOutline } from "../../engine/style";
import { createJug, setJugMuted, type Jug } from "../../engine/props/jug";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { FAR, FAR_PLACE } from "../../pocket/farPlaces";
import { createBeam, type Light } from "./beam";
import { at, buildIsland, DEG, FLOOR_FROM, mesh, SPAWN, TOWER } from "./build";
import { mountHidden } from "./hidden";
import { ANSWER, BRIDGE, buildAnswer, buildBridge, buildFilm, buildLastRock, buildSea, LAST_ROCK } from "./deep";
import { LENS } from "./routes";
import { buildSky } from "./sky";
import { createWays } from "./ways";

export interface LighthouseStatus {
  shutter: number;
  lampYaw: number;
  lampPitch: number;
  light: Light | "dark";
  solid: number;
  door: number;
  area: string;
  film: number;
  riding: string;
  via: string;
  train: number;
}

export interface LighthouseOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus(s: LighthouseStatus): void;
  arrival: Handoff | null;
  onFade(on: boolean, color?: string): void;
  onHome(): void;
  onTravel(route: string, h: Handoff, snapshot: boolean): void;
}

const TABLE_Y = TOWER.floor + 0.95;
const LENS_UP = 0.45;
const PITCH: [number, number] = [-34 * DEG, 8 * DEG];
const RING_R = 0.72;
const CUP = 0.8;
const CUP_R = 0.165;
const CUP_H = 0.24;
const LEVER_A = 150 * DEG;
const LEVER_TRAVEL = 0.36;
const DOORWAY = at(Math.PI, TOWER.outer + 0.15, 0);

export function createLighthouse(o: LighthouseOptions) {
  const rig = createRig({
    root: o.root,
    canvas: o.canvas,
    gravity: [uniform(new Vector3(0, -9.8, 0))],
    feet: SPAWN,
    yaw: 0,
    pitch: 0.12,
    far: 3200,
    reduced: o.reduced,
    carry: carryPocket,
  });
  const { scene, world, character, interact, look, grabber } = rig;
  const synth = createSynth(rig.audio, 0.45);
  moonlight(scene, { sun: 1.35, sky: 1.0 });
  scene.add(buildSky());
  const island = buildIsland(world);
  scene.add(island.group);
  const beam = createBeam();
  const bridge = buildBridge(world, beam);
  const last = buildLastRock(world);
  const sea = buildSea(beam);
  const answer = buildAnswer();
  const film = buildFilm();
  scene.add(bridge.group, last.group, sea.group, answer.group, film.screen);

  const turntable = new Group();
  turntable.position.set(0, TABLE_Y, 0);
  scene.add(turntable);
  const brass = toon("gold-deep");
  const ring = withOutline(new Mesh(faceted(new TorusGeometry(RING_R, 0.07, 6, 18)), toon("gold")));
  ring.rotation.x = Math.PI / 2;
  const spokes = new Group();
  for (let i = 0; i < 4; i++) {
    const s = mesh(new BoxGeometry(RING_R * 2, 0.05, 0.07), brass, false);
    s.rotation.y = (i * Math.PI) / 4;
    spokes.add(s);
  }
  for (let i = 0; i < 8; i++) {
    const peg = mesh(new CylinderGeometry(0.035, 0.035, 0.22, 5), toon("gold"), false);
    peg.position.set(Math.sin((i * Math.PI) / 4) * RING_R, 0.1, Math.cos((i * Math.PI) / 4) * RING_R);
    spokes.add(peg);
  }
  const ringGrip = new Group();
  ringGrip.add(ring, spokes);
  turntable.add(ringGrip);

  const tilt = new Group();
  tilt.position.y = LENS_UP;
  turntable.add(tilt);
  const cage = new Group();
  for (const y of [-0.44, 0.44]) {
    const plate = mesh(new CylinderGeometry(0.5, 0.5, 0.07, 8), toon("ink"));
    plate.position.y = y;
    cage.add(plate);
  }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const post = mesh(new BoxGeometry(0.05, 0.88, 0.05), brass, false);
    post.position.set(Math.sin(a) * 0.46, 0, Math.cos(a) * 0.46);
    cage.add(post);
  }
  const dish = mesh(new CylinderGeometry(0.46, 0.46, 0.08, 8), toon("paper-dim"));
  dish.rotation.x = Math.PI / 2;
  dish.position.z = -0.36;
  cage.add(dish);
  const lensMat = new MeshBasicMaterial({ color: "#5a4a20" });
  const lens = new Mesh(faceted(new IcosahedronGeometry(0.33, 1)).scale(1, 1.15, 0.8), lensMat);
  cage.add(lens);
  const shutterMat = toon("dusk");
  const shutters = [-1, 1].map((side) => {
    const pivot = new Group();
    const s = mesh(new BoxGeometry(0.36, 0.84, 0.04), shutterMat);
    s.position.set(0, 0, 0.44);
    pivot.add(s);
    cage.add(pivot);
    return { pivot, side };
  });
  tilt.add(cage);
  tilt.add(beam.cone);

  const wheel = new Group();
  const wheelRim = withOutline(new Mesh(faceted(new TorusGeometry(0.2, 0.035, 5, 12)), toon("berry")));
  wheelRim.rotation.y = Math.PI / 2;
  wheel.add(wheelRim);
  for (let i = 0; i < 3; i++) {
    const s = mesh(new BoxGeometry(0.03, 0.4, 0.03), toon("berry"), false);
    s.rotation.x = (i * Math.PI) / 3;
    wheel.add(s);
  }
  wheel.position.set(0.62, LENS_UP, 0);
  turntable.add(wheel);
  const axle = mesh(new CylinderGeometry(0.03, 0.03, 0.14, 5), brass, false);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0.55, LENS_UP, 0);
  turntable.add(axle);

  const shelf = mesh(new BoxGeometry(0.56, 0.06, 0.5), toon("#9a6c45"));
  shelf.position.set(0, 0.06, CUP);
  const collar = withOutline(new Mesh(faceted(new TorusGeometry(CUP_R, 0.025, 4, 12)), toon("gold")));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.09 + CUP_H, CUP);
  turntable.add(shelf, collar);
  const cupPosts = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    const post = mesh(new BoxGeometry(0.035, CUP_H, 0.035), brass, false);
    post.position.set(Math.sin(a) * CUP_R, 0.09 + CUP_H / 2, CUP + Math.cos(a) * CUP_R);
    turntable.add(post);
    return post.position.clone();
  });

  const lamp = new PointLight("#ffe2a8", 0, 9, 1.2);
  lamp.position.set(0, TABLE_Y + LENS_UP, 0);
  scene.add(lamp);

  const lever = new Group();
  lever.position.copy(at(LEVER_A, 0.5, TABLE_Y - 0.25));
  lever.rotation.y = LEVER_A;
  const slot = mesh(new BoxGeometry(0.1, LEVER_TRAVEL + 0.18, 0.04), toon("ink"), false);
  slot.position.y = -LEVER_TRAVEL / 2;
  const knob = new Group();
  const knobHead = mesh(new IcosahedronGeometry(0.075, 0), toon("berry"));
  knobHead.position.z = 0.09;
  const knobStem = mesh(new BoxGeometry(0.03, 0.03, 0.1), brass, false);
  knobStem.position.z = 0.04;
  knob.add(knobHead, knobStem);
  lever.add(slot, knob);
  scene.add(lever);

  const housingBody = world.add({ shape: box(0.98, 0.95, 0.98), kind: "kinematic", position: new Vector3(0, TABLE_Y + LENS_UP, 0) });
  const shelfBody = world.add({ shape: box(0.56, 0.06, 0.5), kind: "kinematic", position: new Vector3(0, TABLE_Y + 0.06, CUP), friction: 1 });
  const postBodies = cupPosts.map((p) => world.add({ shape: box(0.035, CUP_H, 0.035), kind: "kinematic", position: p.clone().add(turntable.position) }));
  const wheelBody = world.add({ shape: box(0.12, 0.44, 0.44), kind: "kinematic", position: new Vector3(0.62, TABLE_Y + LENS_UP, 0) });
  world.add({ shape: box(0.14, LEVER_TRAVEL + 0.2, 0.12), kind: "static", position: at(LEVER_A, 0.52, TABLE_Y - 0.25 - LEVER_TRAVEL / 2) });

  const doorBody = world.add({ shape: box(1.0, 2.05, 0.08), kind: "kinematic", position: island.backDoor.leaf.getWorldPosition(new Vector3()) });
  for (const b of [housingBody, shelfBody, wheelBody, doorBody, ...postBodies]) world.keepAwake(b);

  const state = {
    yaw: 32 * DEG,
    physYaw: 32 * DEG,
    physVel: 0,
    spin: 0,
    pitch: -3 * DEG,
    lever: 0,
    open: false,
    opening: 0,
    door: 0,
    leaving: false,
    gripRing: false,
    answerAim: 0,
    answering: -1,
    blinkCool: 0,
    light: "white" as Light,
  };

  const qYaw = new Quaternion();
  const Y = new Vector3(0, 1, 0);
  const localOf = (x: number, y: number, z: number, out: Vector3) => out.set(x, y, z).applyQuaternion(qYaw).add(turntable.position);
  const tmpP = new Vector3();
  const tmpQ = new Quaternion();
  const offDrive = world.onStep((h) => {
    const want = Math.max(-1.6, Math.min(1.6, (state.yaw - state.physYaw) * 10));
    state.physVel += Math.max(-3.5 * h, Math.min(3.5 * h, want - state.physVel));
    state.physYaw += state.physVel * h;
    qYaw.setFromAxisAngle(Y, state.physYaw);
    housingBody.drive(localOf(0, LENS_UP, 0, tmpP), qYaw, h);
    shelfBody.drive(localOf(0, 0.06, CUP, tmpP), qYaw, h);
    postBodies.forEach((b, i) => b.drive(localOf(cupPosts[i].x, cupPosts[i].y, cupPosts[i].z, tmpP), qYaw, h));
    wheelBody.drive(localOf(0.62, LENS_UP, 0, tmpP), qYaw, h);
    island.backDoor.leaf.getWorldPosition(tmpP);
    island.backDoor.leaf.getWorldQuaternion(tmpQ);
    doorBody.drive(tmpP, tmpQ, h);
  });
  rig.own(offDrive);

  const wheelAxis = new Vector3(1, 0, 0);
  const wheelCenter = new Vector3();
  const offs: (() => void)[] = [];
  let lastGripT = 0;
  offs.push(
    interact.register({
      id: "lamp-ring",
      object: ringGrip,
      grip: {
        motion: { kind: "turn", axis: Y, center: new Vector3(0, TABLE_Y, 0) },
        start: () => {
          state.gripRing = true;
          state.spin = 0;
          lastGripT = performance.now();
        },
        move: (a) => {
          const now = performance.now();
          const dt = Math.max(0.016, (now - lastGripT) / 1000);
          lastGripT = now;
          state.yaw += a;
          state.spin = state.spin * 0.6 + Math.max(-2.2, Math.min(2.2, a / dt)) * 0.4;
          return a;
        },
        end: () => {
          state.gripRing = false;
          if (performance.now() - lastGripT > 120) state.spin = 0;
        },
      },
    }),
    interact.register({
      id: "lamp-wheel",
      object: wheel,
      grip: {
        motion: { kind: "turn", axis: wheelAxis, center: wheelCenter },
        start: () => {
          state.spin = 0;
        },
        move: (a) => {
          const before = state.pitch;
          state.pitch = Math.max(PITCH[0], Math.min(PITCH[1], state.pitch - a * 0.3));
          const took = (before - state.pitch) / 0.3;
          wheel.rotation.x += took;
          if (Math.abs(took) > 0.01) synth.tone(900 + Math.random() * 200, { dur: 0.04, type: "square", gain: 0.03 });
          return took;
        },
      },
    }),
    interact.register({
      id: "shutter-lever",
      object: knob,
      grip: {
        motion: { kind: "slide", axis: new Vector3(0, -1, 0) },
        move: (m) => {
          const before = state.lever;
          state.lever = Math.max(0, Math.min(LEVER_TRAVEL, state.lever + m));
          if (!state.open && state.lever > LEVER_TRAVEL * 0.85) setOpen(true);
          if (state.open && state.lever < LEVER_TRAVEL * 0.2) setOpen(false);
          return state.lever - before;
        },
      },
    }),
    interact.register({
      id: "back-door",
      object: island.backDoor.leaf,
      grip: {
        motion: { kind: "turn", axis: Y, center: island.backDoor.hinge.position },
        move: (a) => {
          if (state.leaving) return 0;
          const next = Math.max(-1.35, Math.min(0, state.door + a));
          const took = next - state.door;
          state.door = next;
          island.backDoor.hinge.rotation.y = Math.PI + next;
          if (took < -0.02 && Math.random() < 0.3) synth.tone(180 + Math.random() * 60, { dur: 0.12, type: "triangle", gain: 0.03, to: 140 });
          return took;
        },
      },
    }),
    interact.register({
      id: "edge-pebble",
      object: last.pebble,
      label: "Pebble",
      enabled: () => last.pebble.visible,
      act: () => {
        if (pocket.give(FAR.edge)) synth.tone(1320, { dur: 0.5, gain: 0.08 });
      },
    }),
  );

  const setOpen = (open: boolean) => {
    if (state.open === open) return;
    state.open = open;
    synth.noise({ dur: 0.18, freq: open ? 900 : 600, gain: 0.12, q: 2 });
    synth.tone(open ? 110 : 90, { dur: 0.25, type: "triangle", gain: 0.12 });
    if (open) synth.tone(660, { dur: 1.4, gain: 0.035, attack: 0.2, at: 0.1 });
  };

  const leaveHome = () => {
    state.leaving = true;
    o.onFade(true);
    synth.tone(392, { dur: 0.9, gain: 0.05, attack: 0.05 });
    synth.tone(523, { dur: 0.9, gain: 0.04, attack: 0.05, at: 0.12 });
    window.setTimeout(() => o.onHome(), 650);
  };

  interface Loose {
    body: Body;
    object: Object3D;
    home: Vector3;
    q: Quaternion;
    jug?: Jug;
    fill?: number;
  }
  const loose: Loose[] = [];
  const addJug = (name: string, position: Vector3, fill: number, capped: boolean, q?: Quaternion) => {
    const jug = createJug(world, scene, { position, fill, capped, name, quaternion: q });
    loose.push({ body: jug.body, object: jug.object, home: position.clone(), q: q?.clone() ?? new Quaternion(), jug, fill });
    offs.push(interact.register({ id: name, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => void rig.grab(jug.body, jug.object) }));
  };
  addJug("jug-door-0", new Vector3(1.35, 0, 3.45), 1, true);
  addJug("jug-door-1", new Vector3(1.75, 0, 3.05), 1, true);
  addJug("jug-door-2", new Vector3(1.55, 0.537, 3.25), 0.7, true);
  addJug("jug-lamp", at(205 * DEG, 1.7, TOWER.floor + 0.14), 0, false, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0.4).normalize(), Math.PI / 2));

  const addBox = (name: string, label: string, size: [number, number, number], position: Vector3, tint: string, mass: number) => {
    const object = withOutline(new Mesh(faceted(new BoxGeometry(...size)), toon(tint)));
    scene.add(object);
    const body = world.add({ shape: box(...size), position, mass, friction: 0.7, name });
    world.bind(body, object);
    loose.push({ body, object, home: position.clone(), q: new Quaternion() });
    offs.push(interact.register({ id: name, label, object, enabled: () => !body.held, act: () => void rig.grab(body, object) }));
  };
  addBox("crate-0", "Crate", [0.55, 0.45, 0.55], new Vector3(-1.4, 0.23, 4.2), "#a87a4e", 7);
  addBox("crate-1", "Crate", [0.45, 0.4, 0.45], new Vector3(-1.2, 0.68, 4.25), "#c7955f", 5);
  const can = new Group();
  const canBody = mesh(new CylinderGeometry(0.1, 0.12, 0.26, 7), toon("berry"));
  const spout = mesh(new CylinderGeometry(0.015, 0.03, 0.2, 5), toon("gold-deep"), false);
  spout.position.set(0, 0.17, 0.05);
  spout.rotation.x = 0.6;
  can.add(canBody, spout);
  scene.add(can);
  const canPts: Vector3[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    canPts.push(new Vector3(Math.sin(a) * 0.12, -0.13, Math.cos(a) * 0.12), new Vector3(Math.sin(a) * 0.1, 0.13, Math.cos(a) * 0.1));
  }
  const canShape = convex(canPts);
  const canAt = at(FLOOR_FROM + 30 * DEG, 1.9, TOWER.floor + 0.14);
  const oilCan = world.add({ shape: canShape.shape, position: canAt, mass: 1.2, name: "oil-can" });
  world.bind(oilCan, can);
  loose.push({ body: oilCan, object: can, home: canAt.clone(), q: new Quaternion() });
  offs.push(interact.register({ id: "oil-can", label: "Oil can", object: can, enabled: () => !oilCan.held, act: () => void rig.grab(oilCan, can) }));

  rig.own(mountHidden({ scene, world, character, interact, grabber }));
  for (let i = 0; i < 120; i++) world.fixedStep();
  for (const l of loose) {
    l.home.copy(l.body.position);
    l.q.copy(l.body.quaternion);
  }
  world.sync();

  const ways = createWays({
    rig,
    synth,
    arrival: o.arrival,
    reduced: o.reduced,
    fade: o.onFade,
    travel: o.onTravel,
    lamp: {
      on: () => state.opening > 0.55,
      from: LENS,
      dir: (out) => out.set(Math.sin(state.physYaw) * Math.cos(state.pitch), Math.sin(state.pitch), Math.cos(state.physYaw) * Math.cos(state.pitch)),
      point(yaw, pitch) {
        state.yaw = state.physYaw = yaw;
        state.physVel = 0;
        state.pitch = pitch;
        state.lever = LEVER_TRAVEL;
        state.open = true;
        state.opening = 1;
      },
    },
  });
  rig.use({ after: () => ways.after() });

  const onUseLamp = pocket.onUse("lamplight", (ctx) => {
    if (ctx.place !== FAR_PLACE.lamp) return;
    synth.tone(523, { dur: 1.6, gain: 0.06, attack: 0.3 });
    synth.tone(784, { dur: 1.8, gain: 0.04, attack: 0.4, at: 0.2 });
  });
  const onUseReel = pocket.onUse(FAR.reel, (ctx) => {
    if (ctx.place !== FAR_PLACE.lamp) return;
    for (let i = 0; i < 10; i++) synth.noise({ dur: 0.05, freq: 3000, gain: 0.05, at: i * 0.09 });
  });
  offs.push(onUseLamp, onUseReel);

  const hum = synth.drone(70, "noise", 4);
  const edge = synth.drone(240, "sine");
  const song = synth.drone(58, "triangle");
  rig.own(() => {
    hum.stop();
    edge.stop();
    song.stop();
  });

  const lensPos = new Vector3();
  const dir = new Vector3();
  const near = new Vector3();
  let t = 0;
  let stoneCount = 0;
  let songLevel = 0;
  const jugInBeam = () =>
    loose.some((l) => l.jug && l.jug.fill >= 0.35 && l.body.position.distanceTo(lensPos) < 2.2 && beam.angleTo(l.body.position) < 24 * DEG);

  rig.use({
    step(dt) {
      t += dt;
      if (!state.gripRing && state.spin !== 0) {
        state.yaw += state.spin * dt;
        state.spin *= Math.exp(-0.45 * dt);
        if (Math.abs(state.spin) < 0.01) state.spin = 0;
      }
      if (character.feet.y < -45) {
        grabber.release();
        character.teleport(SPAWN, Y);
        look.set(0, 0.12);
        o.onFade(true);
        window.setTimeout(() => o.onFade(false), 350);
      }
      for (const l of loose) {
        if (l.body.position.y > -60) continue;
        l.body.teleport(l.home, l.q);
        if (l.jug) l.jug.fill = l.fill!;
      }
    },
    frame(dt) {
      turntable.rotation.y = state.physYaw - state.physVel * world.fixed * (1 - world.alpha);
      tilt.rotation.x = -state.pitch;
      state.opening += ((state.open ? 1 : 0) - state.opening) * Math.min(1, dt * (o.reduced ? 30 : 4));
      for (const s of shutters) s.pivot.rotation.y = s.side * (0.4 + state.opening * 1.95);
      knob.position.y = -state.lever;
      island.backDoor.hinge.rotation.y = Math.PI + state.door;
      tilt.updateMatrixWorld(true);
      lens.getWorldPosition(lensPos);
      dir.set(0, 0, 1).transformDirection(tilt.matrixWorld);
      wheel.getWorldPosition(wheelCenter);
      wheelAxis.set(Math.cos(state.physYaw), 0, -Math.sin(state.physYaw));

      const on = state.opening > 0.55;
      const seaLit = on && jugInBeam();
      const gold = pocket.found(FAR.gold);
      state.light = seaLit ? "sea" : gold ? "gold" : "white";
      beam.set(lensPos, dir, state.light);
      beam.opacity.value = state.opening * 0.95;
      lensMat.color.set(state.opening > 0.05 ? (state.light === "gold" ? "#ffcf3f" : state.light === "sea" ? "#a8f0dd" : "#fff5dc") : "#7a6328");
      lamp.intensity = 0.9 + state.opening * 4.5;

      bridge.update(on && !seaLit);
      if (bridge.solidCount() > stoneCount) synth.tone(520 + bridge.solidCount() * 70, { dur: 0.6, gain: 0.03, attack: 0.02 });
      stoneCount = bridge.solidCount();
      seaLayer(seaLit, dt);
      answerLayer(on && state.light === "gold", dt);
      const showing = on && pocket.found(FAR.cinema) && !seaLit;
      film.update(showing, t, lensPos, dir);

      last.pebble.visible = !pocket.has(FAR.edge) && !pocket.has(FAR.edgeTicket);
      last.glint.visible = last.pebble.visible;
      last.glint.rotation.y += dt * 2;
      (last.glint.material as MeshBasicMaterial).opacity = 0.4 + 0.4 * Math.sin(t * 2.3);

      character.eye(1, near);
      if (!state.leaving && state.door < -0.8 && character.feet.distanceTo(DOORWAY) < 0.8) leaveHome();
      pocket.at(FAR_PLACE.lamp, near.distanceTo(lensPos) < 2.6);
      hum.set(Math.min(0.12, Math.abs(state.spin) * 0.08 + (state.gripRing ? 0.03 : 0)), 60 + Math.abs(state.spin) * 40);
      edge.set(0.012 + state.opening * 0.01, state.light === "sea" ? 180 : state.light === "gold" ? 262 : 240);

      ways.frame(dt);

      const radius = Math.hypot(near.x, near.z);
      const area =
        near.y > TOWER.floor + 0.5 ? "lamp" : near.distanceTo(LAST_ROCK) < 6 ? "last-rock" : radius < 9.8 ? "isle" : Math.abs(near.x) < 1.2 && near.z > 9 ? "jetty" : Math.abs(Math.atan2(near.x, near.z) - BRIDGE.bearing) < 0.3 ? "bridge" : "void";
      o.onStatus({
        shutter: state.open ? 1 : 0,
        lampYaw: Math.round(state.physYaw * 1000) / 1000,
        lampPitch: Math.round(state.pitch * 1000) / 1000,
        light: on ? state.light : "dark",
        solid: stoneCount,
        door: Math.round(state.door * 100) / 100,
        area,
        film: showing ? 1 : 0,
        riding: ways.riding,
        via: ways.via,
        train: ways.train ? Math.round(ways.train.z * 100) / 100 : 0,
      });
    },
  });

  const seaLayer = (on: boolean, dt: number) => {
    sea.update(on, t, dt, o.reduced);
    state.blinkCool = Math.max(0, state.blinkCool - dt);
    const lit = on && beam.angleTo(sea.eye) < 5 * DEG;
    if (lit && state.blinkCool === 0) {
      state.blinkCool = 6;
      sea.blink();
      pocket.unlock(FAR.leviathan);
      synth.tone(62, { dur: 4, type: "triangle", gain: 0.16, attack: 0.8, to: 48 });
      synth.tone(93, { dur: 3.2, type: "sine", gain: 0.08, attack: 1, at: 0.6, to: 70 });
    }
    songLevel += ((on ? 0.05 : 0) - songLevel) * Math.min(1, dt * 2);
    song.set(songLevel, 55 + Math.sin(t * 0.3) * 6);
  };

  const answerLayer = (gold: boolean, dt: number) => {
    const aimed = gold && beam.angleTo(ANSWER) < 4 * DEG;
    state.answerAim = aimed ? state.answerAim + dt : 0;
    if (state.answering < 0 && state.answerAim > 1.2) {
      state.answering = 0;
      synth.tone(196, { dur: 2.4, type: "triangle", gain: 0.05, attack: 0.6, at: 0.4 });
    }
    if (state.answering >= 0) {
      state.answering += dt;
      const k = state.answering;
      const pulse = k < 4.2 ? Math.max(0, Math.sin((k / 4.2) * Math.PI * 3)) : 0;
      answer.set(pulse);
      if (k > 4.4) {
        state.answering = -1;
        state.answerAim = -6;
        if (gold) pocket.unlock(FAR.answer);
      }
    } else answer.set(gold ? 0.04 : 0);
  };

  rig.start();
  o.root.dataset.ready = "1";

  const probe = {
    ...rig.probe,
    lampAim(yawDeg: number, pitchDeg: number) {
      state.yaw = yawDeg * DEG;
      state.pitch = pitchDeg * DEG;
      state.spin = 0;
    },
    shutter(open: boolean) {
      state.lever = open ? LEVER_TRAVEL : 0;
      setOpen(open);
    },
    bridge: () => ({ bearing: BRIDGE.bearing / DEG, centers: bridge.centers.map((c) => c.toArray()) }),
    lastRock: () => LAST_ROCK.toArray(),
    lens: () => lensPos.toArray(),
    ring: () => new Vector3(Math.sin(state.yaw + 0.9) * RING_R, TABLE_Y, Math.cos(state.yaw + 0.9) * RING_R).toArray(),
    knob: () => knobHead.getWorldPosition(new Vector3()).toArray(),
    door: () => island.backDoor.leaf.getWorldPosition(new Vector3()).toArray(),
    pebble: () => last.pebble.position.toArray(),
    jug: (name: string) => {
      const l = loose.find((x) => x.body.name === name);
      return l?.jug ? { at: l.body.position.toArray(), fill: l.jug.fill, held: l.body.held } : null;
    },
    putJug(name: string, x: number, y: number, z: number) {
      const l = loose.find((j) => j.body.name === name);
      l?.body.teleport(new Vector3(x, y, z));
    },
    shelf: () => shelf.getWorldPosition(new Vector3()).toArray(),
    eye: () => sea.eye.toArray(),
    eyeAngle: () => beam.angleTo(sea.eye) / DEG,
    answer: () => ANSWER.toArray(),
    floorFrom: FLOOR_FROM / DEG,
    ways: () => ({ riding: ways.riding, via: ways.via, train: ways.train }),
    cab: ways.cab,
    throttle: ways.throttle,
  };

  return {
    probe,
    setMuted(m: boolean) {
      synth.setMuted(m);
      setJugMuted(m);
    },
    dispose() {
      offs.forEach((off) => off());
      ways.dispose();
      loose.forEach((l) => l.jug?.dispose());
      synth.dispose();
      rig.dispose();
    },
  };
}

export type Lighthouse = ReturnType<typeof createLighthouse>;
