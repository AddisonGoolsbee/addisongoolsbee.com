import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3, type Object3D } from "three";
import { box, solveLaunch, uniform, type Body } from "../../engine/physics3d";
import type { Handoff } from "../../engine/handoff";
import { createRig } from "../../engine/rig";
import { createSynth } from "../../engine/rig/synth";
import { faceted, moonlight, toon, withOutline } from "../../engine/style";
import { createJug, setJugMuted, type Jug } from "../../engine/props/jug";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { FAR } from "../../pocket/farPlaces";
import { createFilm } from "./film";
import { BOOTH, buildBooth, buildCars, buildGate, buildLot, buildNucleus, buildScreen, buildSnackBar, buildVent, CATWALK, GATE, SCREEN, SPAWN, VENT_A, VENT_B } from "./lot";
import { buildSky, TAIL } from "./sky";
import { createWays } from "./ways";
import { mountIllusions } from "../illusions";
import { DRIVE_IN } from "../illusions/layout";
import { mountHidden } from "./hidden";

export interface DriveInStatus {
  delay: number;
  tau: number;
  film: string;
  plugged: number;
  vents: string;
  lift: number;
  area: string;
  riding: number;
  via: string;
}

export interface DriveInOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus(s: DriveInStatus): void;
  arrival: Handoff | null;
  onFade(on: boolean): void;
  onHome(): void;
  onTravel(route: string, h: Handoff): void;
}

const G = 6;
const CYCLE = 7;
const BURST = 1.4;
const B_AT = 3.5;
const DELAY = 4;
const REWIND = 45;
const PLUG_MASS = 12;
const LIFT_MAX = 2.3;
const CATWALK_LANDING = new Vector3(VENT_B.x, CATWALK.y + 0.05, CATWALK.z + 0.25);
const Y = new Vector3(0, 1, 0);

export function createDriveIn(o: DriveInOptions) {
  const gravity = [uniform(new Vector3(0, -G, 0))];
  const rig = createRig({
    root: o.root,
    canvas: o.canvas,
    gravity,
    feet: SPAWN,
    forward: new Vector3(-0.2, 0, -1).normalize(),
    yaw: 0,
    pitch: 0.08,
    far: 3000,
    reduced: o.reduced,
    carry: carryPocket,
  });
  const { scene, world, character, interact, look, grabber, renderer } = rig;
  const synth = createSynth(rig.audio, 0.45);
  moonlight(scene, { sun: 1.5, sky: 1.2 });
  const sky = buildSky();
  scene.add(sky.group, buildNucleus(world));
  const lot = buildLot(world);
  scene.add(lot);
  buildCars(world, lot);
  const snack = buildSnackBar(world, lot);
  const booth = buildBooth(world, lot);
  const gate = buildGate(world, lot);
  const vents = [buildVent(lot, VENT_A), buildVent(lot, VENT_B)];

  interface Loose {
    body: Body;
    object: Object3D;
    home: Vector3;
    q: Quaternion;
    jug?: Jug;
    fill?: number;
  }
  const loose: Loose[] = [];
  const offs: (() => void)[] = [];
  const addJug = (name: string, position: Vector3, fill: number, capped: boolean, q?: Quaternion) => {
    const jug = createJug(world, scene, { position, fill, capped, name, quaternion: q });
    loose.push({ body: jug.body, object: jug.object, home: position.clone(), q: q?.clone() ?? new Quaternion(), jug, fill });
    offs.push(interact.register({ id: name, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => void rig.grab(jug.body, jug.object) }));
  };
  addJug("jug-snack-0", snack.counter.clone().add(new Vector3(-0.8, 0.01, 0)), 1, true);
  addJug("jug-snack-1", snack.counter.clone().add(new Vector3(0.9, 0.01, 0.05)), 1, true);
  addJug("jug-vent", VENT_A.clone().add(new Vector3(-1.1, 0.14, 0.5)), 0, false, new Quaternion().setFromAxisAngle(new Vector3(0.3, 0, 1).normalize(), Math.PI / 2));
  const addBox = (name: string, label: string, size: [number, number, number], position: Vector3, tint: string, mass: number) => {
    const object = withOutline(new Mesh(faceted(new BoxGeometry(...size)), toon(tint)));
    scene.add(object);
    const body = world.add({ shape: box(...size), position, mass, friction: 0.7, name });
    world.bind(body, object);
    loose.push({ body, object, home: position.clone(), q: new Quaternion() });
    offs.push(interact.register({ id: name, label, object, enabled: () => !body.held, act: () => void rig.grab(body, object) }));
  };
  addBox("popcorn-0", "Popcorn", [0.22, 0.3, 0.22], snack.counter.clone().add(new Vector3(0, 0.16, 0)), "#ff4d6d", 0.3);
  addBox("popcorn-1", "Popcorn", [0.22, 0.3, 0.22], VENT_A.clone().add(new Vector3(0.2, 0.16, -0.1)), "#ffcf3f", 0.3);
  addBox("film-can", "Film can", [0.5, 0.12, 0.5], new Vector3(BOOTH.x - 1.6, 0.07, BOOTH.z + 0.6), "#b9c0cf", 2);

  const film = createFilm(renderer, scene, loose.map((l) => ({ object: l.object, position: l.body.position, quaternion: l.body.quaternion })));
  buildScreen(world, lot, film.face);
  const backlot = mountIllusions({ host: rig, root: o.root, frame: DRIVE_IN, reduced: o.reduced, own: rig.own });
  rig.use({ frame: (dt) => backlot.frame(dt) });

  const reel = new Group();
  const disc = withOutline(new Mesh(faceted(new CylinderGeometry(0.22, 0.22, 0.06, 14)), toon("#b9c0cf")));
  const hub = new Mesh(new CylinderGeometry(0.05, 0.05, 0.08, 8), toon("gold"));
  reel.add(disc, hub);
  reel.position.set(5, CATWALK.y + 0.04, CATWALK.z + 0.1);
  scene.add(reel);

  const crank = new Group();
  crank.position.copy(booth.crankAt);
  const crankRim = withOutline(new Mesh(faceted(new TorusGeometry(0.18, 0.03, 5, 12)), toon("berry")));
  crankRim.rotation.y = Math.PI / 2;
  const crankKnob = withOutline(new Mesh(faceted(new CylinderGeometry(0.03, 0.03, 0.14, 6)), toon("gold")));
  crankKnob.rotation.z = Math.PI / 2;
  crankKnob.position.set(0.06, 0.18, 0);
  crank.add(crankRim, crankKnob);
  scene.add(crank);

  const plume = vents.map((v) => {
    const m = new Mesh(new CylinderGeometry(0.35, 0.6, 1, 10, 1, true), new MeshBasicMaterial({ color: "#e8f8ff", transparent: true, opacity: 0, depthWrite: false, side: 2 }));
    m.position.copy(v.group.position);
    m.visible = false;
    scene.add(m);
    return m;
  });

  const gateBody = world.add({ shape: box(GATE.w, GATE.h - 0.1, 0.12), kind: "kinematic", position: new Vector3(GATE.x, GATE.h / 2, GATE.z), friction: 0.5 });
  world.keepAwake(gateBody);

  const state = {
    t: 0,
    delay: DELAY,
    lift: 0,
    plugged: false,
    leaving: false,
    hopA: -1,
    hopB: -1,
    film: "empty",
    streak: -1,
    streakFrom: new Vector3(),
  };

  const crankAxis = new Vector3(1, 0, 0);
  const wheelAxis = new Vector3(0, 0, 1);
  offs.push(
    interact.register({
      id: "reel-crank",
      object: crank,
      grip: {
        motion: { kind: "turn", axis: crankAxis, center: booth.crankAt },
        move: (a) => {
          const before = state.delay;
          state.delay = Math.max(DELAY, Math.min(state.t + REWIND, state.delay - a * 3));
          crank.rotation.x += a;
          if (Math.abs(state.delay - before) > 0.1 && Math.random() < 0.5) synth.noise({ dur: 0.03, freq: 2600, gain: 0.04, q: 4 });
          return a;
        },
      },
    }),
    interact.register({
      id: "gate-wheel",
      object: gate.wheel,
      grip: {
        motion: { kind: "turn", axis: wheelAxis, center: gate.wheel.position },
        move: (a) => {
          if (state.leaving) return 0;
          const before = state.lift;
          state.lift = Math.max(0, Math.min(LIFT_MAX, state.lift + a * 0.8));
          const took = (state.lift - before) / 0.8;
          gate.wheel.rotation.z += took;
          if (Math.abs(took) > 0.02 && Math.random() < 0.4) synth.tone(220 + state.lift * 60, { dur: 0.05, type: "square", gain: 0.025 });
          return took;
        },
      },
    }),
    interact.register({
      id: "last-reel",
      object: reel,
      label: "Film reel",
      enabled: () => reel.visible,
      act: () => {
        if (pocket.give(FAR.reel)) synth.tone(784, { dur: 0.6, gain: 0.07 });
      },
    }),
  );

  rig.own(mountHidden({ scene, world, character, interact, grabber }));
  for (let i = 0; i < 90; i++) world.fixedStep();
  for (const l of loose) {
    l.home.copy(l.body.position);
    l.q.copy(l.body.quaternion);
  }
  world.sync();
  film.settle();

  const ways = createWays({ rig, arrival: o.arrival, travel: o.onTravel });
  rig.own(ways.dispose);
  rig.use({ after: () => ways.after() });

  const streak = new Mesh(new IcosahedronGeometry(0.25, 1), new MeshBasicMaterial({ color: "#e8f8ff" }));
  streak.visible = false;
  scene.add(streak);
  offs.push(
    pocket.onUse("comet", (ctx) => {
      if (ctx.world !== "drive-in" || state.streak >= 0) return;
      state.streak = 0;
      character.eye(1, state.streakFrom);
      synth.tone(523, { dur: 2.2, gain: 0.05, attack: 0.3, to: 1046 });
    }),
  );

  const leaveHome = () => {
    state.leaving = true;
    o.onFade(true);
    synth.tone(330, { dur: 0.9, gain: 0.05 });
    synth.tone(440, { dur: 0.9, gain: 0.04, at: 0.12 });
    window.setTimeout(() => o.onHome(), 650);
  };

  const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
  const phase = () => state.t % CYCLE;
  const erupting = (i: number) => {
    const p = (phase() - (i ? B_AT : 0) + CYCLE) % CYCLE;
    return p < BURST && !(i === 0 && state.plugged);
  };

  const push = new Vector3();
  const offStep = world.onStep((h) => {
    state.plugged = loose.some((l) => l.body.mass >= PLUG_MASS && flat(l.body.position, VENT_A) < 0.45 && l.body.position.y < 0.9 && l.body.velocity.length() < 0.6);
    vents.forEach((v, i) => {
      if (!erupting(i)) return;
      const big = i === 1 && state.plugged;
      for (const l of loose) {
        const d = flat(l.body.position, v.group.position);
        if (d > 0.75 || l.body.position.y > 3 || l.body.held) continue;
        push.set((Math.random() - 0.5) * 20, big ? 260 : 150, (Math.random() - 0.5) * 20);
        l.body.applyForce(push);
        l.body.wake();
      }
    });
    gateBody.drive(new Vector3(GATE.x, state.lift + GATE.h / 2, GATE.z), new Quaternion(), h);
  });
  rig.own(offStep);

  const hiss = synth.drone(900, "noise", 0.8);
  const projector = synth.drone(60, "sawtooth");
  rig.own(() => {
    hiss.stop();
    projector.stop();
  });

  const feet = new Vector3();
  const eye = new Vector3();
  const heading = new Vector3();

  const area = () => {
    if (feet.y > CATWALK.y - 0.6 && Math.abs(feet.z - CATWALK.z) < 1.2) return "catwalk";
    if (Math.abs(feet.x - BOOTH.x) < BOOTH.w / 2 && Math.abs(feet.z - BOOTH.z) < BOOTH.d / 2) return "booth";
    if (backlot.area()) return "backlot";
    if (feet.y < -1) return feet.y < -12 ? "space" : "rock";
    if (feet.z > GATE.z) return "exit";
    return "lot";
  };

  rig.use({
    step() {
      if (character.feet.y < -40) {
        grabber.release();
        character.teleport(SPAWN, Y);
        look.set(0, 0.08);
        o.onFade(true);
        window.setTimeout(() => o.onFade(false), 350);
      }
      for (const l of loose) {
        if (l.body.position.y > -40) continue;
        l.body.teleport(l.home, l.q);
        if (l.jug) l.jug.fill = l.fill!;
      }
    },
    frame(dt) {
      state.t += dt;
      feet.copy(character.feet);
      character.eye(1, eye);
      character.heading(heading);
      film.record(state.t, feet, heading);

      const grounded = character.grounded;
      vents.forEach((v, i) => {
        const on = erupting(i);
        const p = (phase() - (i ? B_AT : 0) + CYCLE) % CYCLE;
        const warn = p > CYCLE - 1.2 && !(i === 0 && state.plugged);
        v.hole.color.set(on ? "#ffffff" : warn ? (Math.sin(state.t * 30) > 0 ? "#ffffff" : "#a8f0dd") : i === 0 && state.plugged ? "#3a5a5a" : "#a8f0dd");
        const big = i === 1 && state.plugged;
        const m = plume[i];
        m.visible = on;
        if (on) {
          const k = p / BURST;
          const height = (big ? 9 : 3.2) * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5);
          m.scale.set(big ? 1.4 : 1, Math.max(0.1, height), big ? 1.4 : 1);
          m.position.set(v.group.position.x, height / 2, v.group.position.z);
          (m.material as MeshBasicMaterial).opacity = 0.55 * (1 - k * 0.6);
        }
        const hopKey = i ? "hopB" : "hopA";
        const cycleId = Math.floor((state.t - (i ? B_AT : 0)) / CYCLE);
        if (on && state[hopKey] !== cycleId && flat(feet, v.group.position) < 0.7 && feet.y < 0.6 && (grounded || feet.y < 0.3)) {
          state[hopKey] = cycleId;
          grabber.release();
          if (big) {
            const time = 2.4;
            character.launch(solveLaunch(gravity, character.body.position.clone(), CATWALK_LANDING.clone().add(character.body.position.clone().sub(feet)), time), time);
            synth.noise({ dur: 1.4, freq: 500, to: 2400, gain: 0.2, q: 0.7 });
            synth.tone(196, { dur: 1.2, type: "triangle", gain: 0.08, to: 392 });
          } else {
            character.launch(new Vector3(0, i ? 4.2 : 6, 0), i ? 1.4 : 2);
            synth.noise({ dur: 0.6, freq: 700, to: 1400, gain: 0.12, q: 0.7 });
          }
        }
      });
      const near = Math.min(...vents.map((v) => flat(eye, v.group.position)));
      hiss.set(vents.some((_, i) => erupting(i)) ? Math.min(0.14, 2 / (1 + near * near)) : 0.004, 900);
      projector.set(Math.abs(eye.x - BOOTH.x) < 4 && Math.abs(eye.z - BOOTH.z) < 4 ? 0.01 : 0.0015, 58 + Math.sin(state.t * 40) * 2);

      const tau = state.t - state.delay;
      const before = film.render(tau);
      state.film = before ? "before" : tau >= 0 ? "you" : "empty";
      if (before && tau < -8) pocket.unlock(FAR.before);
      booth.reels.forEach((r, i) => (r.rotation.x = tau * (i ? 1.3 : 0.9)));

      reel.visible = !pocket.has(FAR.reel);
      reel.rotation.y += dt * 0.6;
      grille(dt);
      if (!state.leaving && state.lift > LIFT_MAX - 0.25 && feet.z > GATE.z + 0.5 && Math.abs(feet.x - GATE.x) < GATE.w / 2) leaveHome();

      if (state.streak >= 0) {
        state.streak += dt;
        const k = Math.min(1, state.streak / 2.4);
        const target = new Vector3(0, -6, -3).addScaledVector(TAIL, 60);
        streak.visible = k < 1;
        streak.position.copy(state.streakFrom).lerp(target, k * k).addScaledVector(Y, Math.sin(k * Math.PI) * 6);
        streak.scale.setScalar(1 + k * 6);
        if (k >= 1 && state.streak < 2.6) sky.boost();
      }
      sky.update(dt, o.reduced);
      ways.frame();

      o.onStatus({
        delay: Math.round(state.delay * 10) / 10,
        tau: Math.round(tau * 10) / 10,
        film: state.film,
        plugged: state.plugged ? 1 : 0,
        vents: vents.map((_, i) => (erupting(i) ? 1 : 0)).join(","),
        lift: Math.round(state.lift * 100) / 100,
        area: area(),
        riding: ways.riding ? 1 : 0,
        via: ways.via,
      });
    },
  });

  const grille = (dt: number) => {
    gate.grille.position.y += (state.lift - gate.grille.position.y) * Math.min(1, dt * 12);
  };

  rig.start();
  o.root.dataset.ready = "1";

  const probe = {
    ...rig.probe,
    ghost: () => film.ghost(),
    setDelay(d: number) {
      state.delay = d;
    },
    time: () => state.t,
    phase: () => phase(),
    vent: (i: number) => (i ? VENT_B : VENT_A).toArray(),
    crank: () => crankKnob.getWorldPosition(new Vector3()).toArray(),
    crankCenter: () => booth.crankAt.toArray(),
    wheel: () => gate.wheel.getWorldPosition(new Vector3()).toArray(),
    reel: () => reel.position.toArray(),
    screenCenter: () => SCREEN.center.toArray(),
    putJug(name: string, x: number, y: number, z: number) {
      const l = loose.find((j) => j.body.name === name)!;
      l.body.teleport(new Vector3(x, y, z), new Quaternion());
    },
    jug: (name: string) => {
      const l = loose.find((x) => x.body.name === name);
      return l?.jug ? { at: l.body.position.toArray(), fill: l.jug.fill, held: l.body.held } : null;
    },
    lift(v: number) {
      state.lift = v;
    },
  };

  return {
    probe,
    setMuted(m: boolean) {
      synth.setMuted(m);
      backlot.setMuted(m);
      setJugMuted(m);
    },
    dispose() {
      offs.forEach((off) => off());
      loose.forEach((l) => l.jug?.dispose());
      film.dispose();
      synth.dispose();
      rig.dispose();
    },
  };
}

export type DriveIn = ReturnType<typeof createDriveIn>;
