import { AmbientLight, BoxGeometry, DirectionalLight, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { box, planet, type Body } from "../../engine/physics3d";
import { createRig } from "../../engine/rig";
import { createSynth } from "../../engine/rig/synth";
import { faceted, moonlight, toon, withOutline } from "../../engine/style";
import { createJug, JUG, setJugMuted, type Jug } from "../../engine/props/jug";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { FAR, FAR_PLACE } from "../../pocket/farPlaces";
import { GLYPHS, LOOP_CODE } from "../../pocket/farGlyphs";
import { buildAsteroid, buildScatter, buildStations, buildTrack, FLOOR, SPAWN, SPAWN_UP } from "./rock";
import { buildClock, buildExitRails, buildSky, buildSteam, buildSuitcase, buildTurnstile, DIAL_STEP } from "./props";
import { buildTrain, LEVER_MAX, PIVOT, TANK_MAX, TIP_MAX } from "./train";

export interface RinglineStatus {
  tank: number;
  throttle: number;
  speed: number;
  angle: number;
  on: number;
  cab: number;
  tip: number;
  dials: string;
  lid: number;
  area: string;
  turn: number;
  leaving: number;
}

export interface RinglineOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus(s: RinglineStatus): void;
  onFade(on: boolean): void;
  onTravel(path: string): void;
}

const TOP_SPEED = 5;
const ACCEL = 1.1;
const BURN = 0.004;
const TIP_GEAR = 1.6;
const TIP_RATE = 1.2;
const START = 2.65 / FLOOR;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createRingline(o: RinglineOptions) {
  const rig = createRig({
    root: o.root,
    canvas: o.canvas,
    gravity: [planet(new Vector3(), 11, 8, 70, "ringline")],
    feet: SPAWN,
    up: SPAWN_UP,
    forward: new Vector3(0, -0.6, -1).normalize(),
    yaw: 0,
    pitch: -0.12,
    far: 3000,
    reduced: o.reduced,
    carry: carryPocket,
  });
  const { scene, world, character, interact, look, grabber } = rig;
  const synth = createSynth(rig.audio, 0.45);
  moonlight(scene, { sun: 1.6, sky: 1.1 });
  const shine = new DirectionalLight("#b89cff", 1.2);
  shine.position.set(0.33, -0.28, -0.9).multiplyScalar(40);
  scene.add(shine, new AmbientLight("#8a7ab8", 0.7));
  scene.add(buildSky());
  scene.add(buildAsteroid(world), buildScatter(world));
  const track = buildTrack(world);
  scene.add(track);
  const stations = buildStations(world, track);
  const suitcase = buildSuitcase(world, track, stations[1]);
  const turnstile = buildTurnstile(world, track, stations[0]);
  const clock = buildClock(world, track, stations[2]);
  const steam = buildSteam(track);
  const rails = buildExitRails(track);
  const train = buildTrain(world, track, START);
  const trainBodies = train.bodies;

  const state = {
    theta: START,
    prevTheta: START,
    speed: 0,
    dir: 1,
    tank: 0,
    lever: 0,
    tip: 0,
    tipPhys: 0,
    prevTip: 0,
    dials: [1, 5, 2].map((k) => k * DIAL_STEP),
    dialGrip: [false, false, false],
    lid: 0,
    open: false,
    turn: 0,
    leaving: false,
    departing: -1,
    offset: new Vector3(),
    prevOffset: new Vector3(),
    exitDir: new Vector3(),
    on: false,
    lastOn: { phi: 0, theta: 0, t: 0 },
    offAt: null as null | { phi: number; theta: number; t: number },
    puff: 0,
    clack: 0,
  };

  const offs: (() => void)[] = [];
  const cradleAxis = new Vector3();
  const cradleCenter = new Vector3();
  const leverAxis = new Vector3();
  const leverCenter = new Vector3();
  const dialAxis = new Vector3();
  const dialCenters = suitcase.dials.map(() => new Vector3());
  const turnCenter = turnstile.center();

  const glyphAt = (a: number) => GLYPHS[(((Math.round(a / DIAL_STEP) % 6) + 6) % 6)];
  const solved = () => state.dials.every((a, i) => glyphAt(a) === LOOP_CODE[i]);
  const click = (f: number) => synth.tone(f, { dur: 0.03, type: "square", gain: 0.03 });

  offs.push(
    interact.register({
      id: "tip-handle",
      object: train.handle,
      grip: {
        motion: { kind: "turn", axis: cradleAxis, center: cradleCenter },
        move: (a) => {
          const before = state.tip;
          state.tip = Math.max(0, Math.min(TIP_MAX, state.tip - a * TIP_GEAR));
          if (Math.abs(state.tip - before) > 0.02 && Math.random() < 0.4) synth.tone(300 + state.tip * 90, { dur: 0.05, type: "triangle", gain: 0.03 });
          return (before - state.tip) / TIP_GEAR;
        },
      },
    }),
    interact.register({
      id: "throttle",
      object: train.knob,
      grip: {
        motion: { kind: "turn", axis: leverAxis, center: leverCenter },
        move: (m) => {
          const before = state.lever;
          state.lever = Math.max(0, Math.min(LEVER_MAX, state.lever + m));
          if (before < 0.02 && state.lever >= 0.02 && state.tank > 0) whistle();
          return state.lever - before;
        },
      },
    }),
    interact.register({
      id: "turnstile",
      object: turnstile.rotor,
      grip: {
        motion: { kind: "turn", axis: turnstile.up, center: turnCenter },
        move: (a) => {
          if (state.leaving) return 0;
          state.turn += a;
          if (Math.abs(a) > 0.05) click(140);
          if (Math.abs(state.turn) > TAU / 6 + 0.05) leaveHome();
          return a;
        },
      },
    }),
    ...suitcase.dials.map((dial, i) =>
      interact.register({
        id: `dial-${i}`,
        object: dial,
        enabled: () => !state.open,
        grip: {
          motion: { kind: "turn", axis: dialAxis, center: dialCenters[i] },
          start: () => {
            state.dialGrip[i] = true;
          },
          move: (a) => {
            const before = Math.round(state.dials[i] / DIAL_STEP);
            state.dials[i] += a;
            if (Math.round(state.dials[i] / DIAL_STEP) !== before) click(1500 + i * 120);
            return a;
          },
          end: () => {
            state.dialGrip[i] = false;
            state.dials[i] = Math.round(state.dials[i] / DIAL_STEP) * DIAL_STEP;
            if (!state.open && solved()) unlockCase();
          },
        },
      }),
    ),
    interact.register({
      id: "loop-ticket",
      object: suitcase.ticket,
      label: "Ticket",
      enabled: () => state.lid > 0.8 && suitcase.ticket.visible,
      act: () => {
        if (pocket.give(FAR.ticket)) synth.tone(1046, { dur: 0.5, gain: 0.07 });
      },
    }),
  );

  const unlockCase = () => {
    state.open = true;
    synth.tone(880, { dur: 0.08, type: "square", gain: 0.05 });
    synth.tone(1318, { dur: 0.4, gain: 0.05, at: 0.1 });
  };

  const whistle = () => {
    synth.tone(740, { dur: 0.7, type: "triangle", gain: 0.06, attack: 0.04 });
    synth.tone(932, { dur: 0.7, type: "triangle", gain: 0.04, attack: 0.04 });
  };

  const leaveHome = () => {
    state.leaving = true;
    o.onFade(true);
    synth.tone(392, { dur: 0.9, gain: 0.05 });
    window.setTimeout(() => o.onTravel("/"), 650);
  };

  interface Loose {
    body: Body;
    object: Object3D;
    home: Vector3;
    q: Quaternion;
    jug?: Jug;
    fill?: number;
    last?: number;
  }
  const loose: Loose[] = [];
  const addJug = (name: string, position: Vector3, fill: number, capped: boolean, q?: Quaternion) => {
    const jug = createJug(world, track, { position, fill, capped, name, quaternion: q });
    loose.push({ body: jug.body, object: jug.object, home: position.clone(), q: q?.clone() ?? new Quaternion(), jug, fill, last: fill });
    offs.push(interact.register({ id: name, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => void rig.grab(jug.body, jug.object) }));
  };
  const A = stations[0];
  const upright = A.q.clone();
  addJug("jug-0", A.local(-0.45, 0.16, -0.9), 1, false, upright);
  addJug("jug-1", A.local(-0.5, 0.16, -1.25), 1, false, upright);
  addJug("jug-2", A.local(-0.15, 0.16, -1.1), 1, false, upright);
  const coachSeat = new Vector3(0, 0.5, 0.95).applyQuaternion(train.coach.q).add(train.coach.position);
  addJug("jug-passenger", coachSeat, 0.6, true, train.coach.q.clone());

  const B = stations[1];
  const addBox = (name: string, size: [number, number, number], position: Vector3, q: Quaternion, tint: string, mass: number) => {
    const object = withOutline(new Mesh(faceted(new BoxGeometry(...size)), toon(tint)));
    track.add(object);
    const body = world.add({ shape: box(...size), position, quaternion: q, mass, friction: 0.8, name });
    world.bind(body, object);
    loose.push({ body, object, home: position.clone(), q: q.clone() });
    offs.push(interact.register({ id: name, label: "Luggage", object, enabled: () => !body.held, act: () => void rig.grab(body, object) }));
  };
  addBox("bag-0", [0.5, 0.32, 0.3], B.local(-0.5, 0.32, -1.4), B.q, "#5a7ac8", 4);
  addBox("bag-1", [0.36, 0.26, 0.24], B.local(-0.45, 0.62, -1.4), B.q, "#7fe283", 2.5);
  addBox("hatbox", [0.3, 0.22, 0.3], B.local(-0.2, 0.27, -2.2), B.q, "#ff9ad0", 1);

  train.drive(state.theta, 0, world.fixed);
  for (let i = 0; i < 90; i++) world.fixedStep();
  for (const l of loose) {
    l.home.copy(l.body.position);
    l.q.copy(l.body.quaternion);
  }
  world.sync();

  const exit = () => {
    state.departing = 0;
    const c = train.loco;
    const tangent = new Vector3(-Math.sin(state.theta), 0, Math.cos(state.theta)).multiplyScalar(state.dir);
    state.exitDir.copy(tangent);
    const up = c.position.clone().normalize();
    rails.lay(c.position.clone().addScaledVector(up, -0.32), up, tangent);
    whistle();
    synth.tone(196, { dur: 2.5, type: "triangle", gain: 0.06, attack: 0.5, at: 0.4 });
  };

  offs.push(
    pocket.onUse("running-watch", (ctx) => {
      if (ctx.place !== FAR_PLACE.cab) return;
      state.dir = -state.dir;
      for (let i = 0; i < 6; i++) synth.tone(1200 - i * 120, { dur: 0.05, type: "square", gain: 0.03, at: i * 0.07 });
    }),
    pocket.onUse(FAR.edgeTicket, (ctx) => {
      if (ctx.place !== FAR_PLACE.cab || state.departing >= 0) return;
      exit();
    }),
    pocket.onUse(FAR.ticket, (ctx) => {
      if (ctx.place !== FAR_PLACE.cab) return;
      synth.noise({ dur: 0.06, freq: 2400, gain: 0.08 });
    }),
  );

  const offStep = world.onStep((h) => {
    state.prevTheta = state.theta;
    state.prevOffset.copy(state.offset);
    const want = state.tank > 0 ? (state.lever / LEVER_MAX) * TOP_SPEED : 0;
    if (state.departing >= 0) {
      state.departing += h;
      state.speed = Math.max(state.speed, 2) + 3.5 * h;
      state.offset.addScaledVector(state.exitDir, state.speed * h);
    } else {
      state.speed += Math.max(-ACCEL * h, Math.min(ACCEL * h, want - state.speed));
      state.theta += (state.dir * state.speed * h) / FLOOR;
      state.tank = Math.max(0, state.tank - state.speed * h * BURN);
    }
    state.prevTip = state.tipPhys;
    state.tipPhys += Math.max(-TIP_RATE * h, Math.min(TIP_RATE * h, state.tip - state.tipPhys));
    train.drive(state.theta, state.tipPhys, h, state.departing >= 0 ? state.offset : undefined);
    if (state.open) state.lid = Math.min(1, state.lid + h * (o.reduced ? 4 : 1.2));
    suitcase.drive(state.lid, h);
    if (state.leaving) state.turn += Math.sign(state.turn) * Math.max(0, TAU / 3 - Math.abs(state.turn)) * Math.min(1, h * 8);
    turnstile.drive(state.turn, h);
  });
  rig.own(offStep);

  const rumble = synth.drone(48, "noise", 3);
  const hum = synth.drone(90, "triangle");
  rig.own(() => {
    rumble.stop();
    hum.stop();
  });

  const tmp = new Vector3();
  const local = new Vector3();
  const inv = new Quaternion();
  const eye = new Vector3();
  let t = 0;
  let travelled = false;

  const pour = () => {
    const c = train.tender;
    inv.copy(c.q).invert();
    for (const l of loose) {
      if (!l.jug) continue;
      const fill = l.jug.fill;
      const drop = (l.last ?? fill) - fill;
      l.last = fill;
      if (drop <= 0) continue;
      const inner = l.jug.object.children[0];
      tmp.set(0, inner.position.y + JUG.mouth.y, 0).applyQuaternion(l.body.quaternion).add(l.body.position);
      local.copy(tmp).sub(c.position).applyQuaternion(inv);
      if (Math.abs(local.x) < 0.52 && Math.abs(local.z) < 0.92 && local.y > 0 && local.y < 1.6) state.tank = Math.min(TANK_MAX, state.tank + drop);
    }
  };

  const ride = () => {
    const g = character.grounded ? character.ground : null;
    if (!g) return;
    const on = !!g.body && trainBodies.has(g.body);
    const phi = Math.atan2(character.feet.z, character.feet.x);
    if (on) {
      if (!state.on && state.offAt) shortcut(phi);
      state.on = true;
      state.lastOn = { phi, theta: state.theta, t };
    } else if (state.on) {
      state.on = false;
      state.offAt = { ...state.lastOn };
    }
  };

  const shortcut = (phi: number) => {
    const off = state.offAt!;
    state.offAt = null;
    const d = state.theta - off.theta;
    const dt = t - off.t;
    if (Math.abs(d) < 90 * DEG || Math.abs(d) > TAU - 0.4) return;
    if (Math.abs(wrap(off.phi + d - phi)) > 0.6) return;
    if ((Math.abs(d) * FLOOR) / Math.max(0.1, dt) < 3) return;
    pocket.unlock(FAR.shortcut);
    synth.tone(659, { dur: 0.3, gain: 0.05 });
    synth.tone(988, { dur: 0.6, gain: 0.05, at: 0.15 });
  };

  const inCab = () => {
    inv.copy(train.loco.q).invert();
    local.copy(eye).sub(train.loco.position).applyQuaternion(inv);
    return Math.abs(local.x) < 0.6 && local.y > 0 && local.y < 2.2 && local.z > -1.55 && local.z < -0.25;
  };

  const area = () => {
    for (const c of train.cars) {
      inv.copy(c.q).invert();
      local.copy(eye).sub(c.position).applyQuaternion(inv);
      if (Math.abs(local.x) < 0.65 && local.y > -0.2 && local.y < 2.4 && Math.abs(local.z) < c.length / 2 + 0.1) return c.name;
    }
    const r = eye.length();
    for (const s of stations) if (eye.distanceTo(s.center) < 3.6) return `station-${s.index}`;
    return r < 10.2 ? "rock" : r < 13 ? "track" : "space";
  };

  rig.use({
    step() {
      if (character.feet.length() > 60) {
        grabber.release();
        character.teleport(SPAWN, SPAWN_UP);
        look.set(0, -0.12);
        o.onFade(true);
        window.setTimeout(() => o.onFade(false), 350);
      }
      for (const l of loose) {
        if (l.body.position.length() < 60) continue;
        l.body.teleport(l.home, l.q);
        if (l.jug) {
          l.jug.fill = l.fill!;
          l.last = l.fill;
        }
      }
    },
    frame(dt) {
      t += dt;
      const a = world.alpha;
      const theta = state.prevTheta + (state.theta - state.prevTheta) * a;
      const offset = state.departing >= 0 ? tmp.copy(state.prevOffset).lerp(state.offset, a) : undefined;
      train.show(theta, state.prevTip + (state.tipPhys - state.prevTip) * a, state.lever, offset);
      const level = state.tank / TANK_MAX;
      train.water.visible = state.tank > 0.01;
      train.water.position.y = 0.11 + level * 0.55;
      train.column.scale.y = Math.max(0.001, level * 0.6);
      train.column.position.y = 0.12 + level * 0.3;
      suitcase.show(state.dials);
      suitcase.ticket.visible = !pocket.has(FAR.ticket) && !pocket.has(FAR.edgeTicket);
      clock.set(theta);
      track.updateMatrixWorld(true);
      train.cradle.getWorldPosition(cradleCenter);
      cradleAxis.set(0, 0, 1).applyQuaternion(train.tender.group.quaternion);
      leverAxis.set(1, 0, 0).applyQuaternion(train.loco.group.quaternion);
      train.knob.getWorldPosition(leverCenter);
      dialAxis.copy(suitcase.axis());
      suitcase.dials.forEach((d, i) => d.getWorldPosition(dialCenters[i]));

      pour();
      ride();
      character.eye(1, eye);
      const cab = inCab();
      pocket.at(FAR_PLACE.cab, cab);

      const moving = state.speed > 0.05;
      state.puff -= dt * (0.6 + state.speed * 1.1);
      if (moving && state.puff <= 0) {
        state.puff = 1;
        const up = train.loco.group.position.clone().normalize();
        const at = train.stackTop.clone().applyQuaternion(train.loco.group.quaternion).add(train.loco.group.position);
        steam.emit(at, up, new Vector3());
        synth.noise({ dur: 0.16, freq: 700, gain: 0.05 + state.speed * 0.01, q: 0.8 });
      }
      steam.update(dt);
      state.clack += (dt * state.speed) / 1.4;
      if (state.clack > 1) {
        state.clack = 0;
        synth.noise({ dur: 0.04, freq: 3200, gain: 0.03, q: 3 });
        synth.noise({ dur: 0.04, freq: 2800, gain: 0.025, q: 3, at: 0.09 });
      }
      rumble.set(Math.min(0.08, state.speed * 0.015), 50 + state.speed * 8);
      hum.set(cab ? 0.012 : 0.004, 90 + state.speed * 6);

      if (state.departing >= 0) {
        rails.set(state.departing * 0.8);
        if (state.departing > 2.6 && !travelled) {
          travelled = true;
          o.onFade(true);
          window.setTimeout(() => o.onTravel("/lighthouse"), 900);
        }
      }

      o.onStatus({
        tank: Math.round(state.tank * 100) / 100,
        throttle: Math.round((state.lever / LEVER_MAX) * 100) / 100,
        speed: Math.round(state.speed * 100) / 100,
        angle: Math.round(((((state.theta / DEG) % 360) + 360) % 360) * 10) / 10,
        on: state.on ? 1 : 0,
        cab: cab ? 1 : 0,
        tip: Math.round(state.tipPhys * 100) / 100,
        dials: state.dials.map(glyphAt).join(","),
        lid: Math.round(state.lid * 100) / 100,
        area: area(),
        turn: Math.round(state.turn * 100) / 100,
        leaving: state.departing >= 0 ? 1 : 0,
      });
    },
  });

  rig.start();
  o.root.dataset.ready = "1";

  const worldOf = (obj: Object3D) => obj.getWorldPosition(new Vector3()).toArray();
  const probe = {
    ...rig.probe,
    stations: () => stations.map((s) => ({ lon: s.lon, up: s.up.toArray(), center: s.center.toArray() })),
    station: (i: number, x: number, y: number, z: number) => stations[i].local(x, y, z).toArray(),
    train: () => ({ theta: state.theta, speed: state.speed, tank: state.tank, dir: state.dir }),
    car: (name: string, x: number, y: number, z: number) => {
      const c = train.cars.find((k) => k.name === name)!;
      return new Vector3(x, y, z).applyQuaternion(c.q).add(c.position).toArray();
    },
    carUp: (name: string) => train.cars.find((k) => k.name === name)!.position.clone().normalize().toArray(),
    knob: () => worldOf(train.knob.children[0]),
    handle: () => worldOf(train.handle),
    seat: () => new Vector3(0, -0.25, 0).applyQuaternion(train.tender.q).add(PIVOT.clone().applyQuaternion(train.tender.q)).add(train.tender.position).toArray(),
    putJug(name: string, x: number, y: number, z: number, upright = true) {
      const l = loose.find((j) => j.body.name === name)!;
      l.body.teleport(new Vector3(x, y, z), upright ? train.tender.q.clone() : undefined);
      l.body.velocity.set(0, 0, 0);
      l.body.angular.set(0, 0, 0);
    },
    jug: (name: string) => {
      const l = loose.find((x) => x.body.name === name);
      return l?.jug ? { at: l.body.position.toArray(), fill: l.jug.fill, held: l.body.held } : null;
    },
    fill(v: number) {
      state.tank = v;
    },
    throttle(v: number) {
      state.lever = v * LEVER_MAX;
    },
    tip(a: number) {
      state.tip = a;
    },
    dial: (i: number) => dialCenters[i].toArray(),
    setDial(i: number, glyph: string) {
      state.dials[i] = GLYPHS.indexOf(glyph as (typeof GLYPHS)[number]) * DIAL_STEP;
    },
    ticket: () => worldOf(suitcase.ticket),
    turnstile: () => turnstile.arm().toArray(),
    turnCenter: () => turnCenter.toArray(),
  };

  return {
    probe,
    setMuted(m: boolean) {
      synth.setMuted(m);
      setJugMuted(m);
    },
    dispose() {
      offs.forEach((off) => off());
      loose.forEach((l) => l.jug?.dispose());
      synth.dispose();
      rig.dispose();
    },
  };
}

export type Ringline = ReturnType<typeof createRingline>;
