import * as THREE from "three";
import { BAND, BOLTS, EDGE, createAirlock, flow, LINE, openedAirlock, refusals, RELIEF_AT, shut, steady, stepAirlock, TURNS, type Airlock, type AirlockEvent, type AirlockNote, type Refusal } from "./airlock";
import { Builder, canvasTexture, color } from "./geo";
import { emberTexture, glowMaterial, meshOf, Puffs, wheelMesh } from "./parts";
import type { Collider } from "./shell";
import type { Cue } from "./sound";
import type { Target } from "./targets";

const MAX_ATM = 1.2;
const SWEEP = (270 * Math.PI) / 180;
const needleAngle = (p: number) => -SWEEP / 2 + (Math.min(MAX_ATM, Math.max(0, p)) / MAX_ATM) * SWEEP;
const CUE_TIME = 2.6;
const CUE_FADE = 0.4;
const HINT = 0.4;
const DIAL = { scale: 0.28 };
const NUDGE = { kick: 3.4, stiff: 70, damp: 7, flash: 1.2 };
const SEAT = { within: 0.3, kick: 0.35, stiff: 160, damp: 14 };
const JOLT = { kick: 3.2, stiff: 60, damp: 6, rattle: 0.6 };
const BECKON = { every: 2.8, swing: 0.9, turn: 0.3, glow: 0.35 };
const ARROW = { r0: 0.5, r1: 0.55, sweep: 1.15, head: 0.045, tip: 0.24, crawl: 0.3, fade: 3 };

function turnArrow() {
  const { r0, r1, sweep, head, tip } = ARROW;
  const at = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  const s = new THREE.Shape();
  const n = 12;
  s.moveTo(...at((r0 + r1) / 2, 0));
  for (let i = 1; i <= n; i++) s.lineTo(...at(r1, (i / n) * sweep));
  s.lineTo(...at(r1 + head, sweep));
  s.lineTo(...at((r0 + r1) / 2, sweep + tip));
  s.lineTo(...at(r0 - head, sweep));
  for (let i = n; i >= 1; i--) s.lineTo(...at(r0, (i / n) * sweep));
  return new THREE.ShapeGeometry(s);
}

function arc(from: number, to: number, r0: number, r1: number, hex: string) {
  const geo = new THREE.RingGeometry(r0, r1, 24, 1, Math.PI / 2 - needleAngle(to), needleAngle(to) - needleAngle(from));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  m.position.z = 0.004;
  return m;
}

function gaugeFace() {
  return canvasTexture(512, 512, (g) => {
    g.scale(2, 2);
    g.translate(128, 128);
    g.fillStyle = "#f3f2ee";
    g.beginPath();
    g.arc(0, 0, 124, 0, Math.PI * 2);
    g.fill();
    const arc = (from: number, to: number, col: string, w: number) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, 96, -Math.PI / 2 + needleAngle(from), -Math.PI / 2 + needleAngle(to));
      g.stroke();
    };
    arc(0, MAX_ATM, "#c8c4b6", 10);
    arc(BAND[0], BAND[1], "#2fc6b3", 18);
    arc(RELIEF_AT, MAX_ATM, "#ff4d6d", 18);
    g.fillStyle = "#1a2138";
    g.font = "600 26px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i <= 6; i++) {
      const p = (i / 6) * MAX_ATM;
      const a = -Math.PI / 2 + needleAngle(p);
      g.fillRect(Math.cos(a) * 80 - 2, Math.sin(a) * 80 - 2, 4, 4);
      if (i % 2 === 0) g.fillText(p.toFixed(1), Math.cos(a) * 58, Math.sin(a) * 58);
    }
    g.font = "600 22px Fredoka, Nunito, sans-serif";
    g.fillText("atm", 0, 64);
  });
}

export interface AirlockHooks {
  play(cue: Cue, strength?: number): void;
  aimed(id: string): boolean;
  near(): boolean;
  hiss(level: number, pitch: number): void;
  note(name: AirlockNote): void;
  calm: boolean;
  opened(): void;
  relieved(): void;
}

const X = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const LEVER_REST = 0.4;
const LEVER_SWING = 1.75;
const LEVER_TRAVEL = 0.55;
const LEVER_THROW = 0.3;
const DOWN = new THREE.Vector3(0, -1, 0);

export function createAirlockView(scene: THREE.Scene, alreadyOpen: boolean, hooks: AirlockHooks) {
  const model: Airlock = alreadyOpen ? openedAirlock() : createAirlock();
  const group = new THREE.Group();
  scene.add(group);

  const wheel = wheelMesh(0.42, 4, "#d94a5e", "#363d52");
  wheel.position.set(-1.33, 1.45, 2.5);
  group.add(wheel);
  const wheelHit = new THREE.Mesh(new THREE.CircleGeometry(0.46, 14), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  wheelHit.rotation.y = Math.PI / 2;
  wheel.add(wheelHit);

  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(-1.41, 1.8, 1.45);
  gaugeGroup.rotation.y = Math.PI / 2;
  group.add(gaugeGroup);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.3, 48), new THREE.MeshBasicMaterial({ map: gaugeFace() }));
  gaugeGroup.add(face);
  const bezelB = new Builder();
  bezelB.tube([0, 0, -0.04], [0, 0, 0.03], 0.33, 24, color("#8e97ad"));
  const bezel = meshOf(bezelB);
  gaugeGroup.add(bezel);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, 0.01), glowMaterial("#ff4d6d"));
  needle.geometry.translate(0, 0.1, 0.015);
  gaugeGroup.add(needle);
  const needleSpring = { value: model.pressure, vel: 0 };
  const bandCue = arc(BAND[0], BAND[1], 0.196, 0.254, "#3dffe0");
  const overCue = arc(BAND[1], MAX_ATM, 0.17, 0.27, "#ff1f47");
  const underCue = arc(0, BAND[0], 0.17, 0.27, "#4da3ff");
  const rimCue = new THREE.Mesh(new THREE.RingGeometry(0.285, 0.34, 48), new THREE.MeshBasicMaterial({ color: "#ff2448", transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  rimCue.position.z = 0.035;
  gaugeGroup.add(underCue, overCue, bandCue, rimCue);
  const gaugeHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), transparent: true, opacity: 0, depthWrite: false }));
  gaugeHalo.scale.setScalar(1.6);
  gaugeHalo.position.z = -0.05;
  gaugeGroup.add(gaugeHalo);
  const wheelGlow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 28), glowMaterial("#ffcf3f", 0.5));
  wheelGlow.rotation.y = Math.PI / 2;
  wheelGlow.position.copy(wheel.position);
  wheelGlow.position.x += 0.03;
  wheelGlow.visible = false;
  group.add(wheelGlow);
  const arrows = new THREE.Group();
  arrows.rotation.y = Math.PI / 2;
  arrows.position.copy(wheel.position);
  arrows.position.x += 0.12;
  group.add(arrows);
  const crawl = new THREE.Group();
  arrows.add(crawl);
  const arrowMat = new THREE.MeshBasicMaterial({ color: "#ffcf3f", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const arrowGeo = turnArrow();
  for (const a of [0.35, 0.35 + Math.PI]) {
    const m = new THREE.Mesh(arrowGeo, arrowMat);
    m.rotation.z = a;
    crawl.add(m);
  }
  arrows.visible = false;
  const wheelMat = wheel.material as THREE.MeshLambertMaterial;
  const bezelMat = bezel.material as THREE.MeshLambertMaterial;
  const cue: Record<Refusal, number> = { over: 0, under: 0, open: 0 };
  const show = (reasons: Refusal[]) => reasons.forEach((r) => (cue[r] = CUE_TIME));
  const refuse = () => {
    const reasons = refusals(model);
    show(reasons);
    reasons.forEach((r) => hooks.note(`airlock:${r}`));
  };

  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), glowMaterial("#ff4d6d"));
  lamp.position.set(0, 2.6, 0.18);
  group.add(lamp);
  const lampHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#ff4d6d", transparent: true, depthWrite: false, opacity: 0.7 }));
  lampHalo.scale.setScalar(0.9);
  lampHalo.position.copy(lamp.position);
  group.add(lampHalo);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(1.36, 1.35, 0.42);
  group.add(leverPivot);
  const leverB = new Builder();
  leverB.box([-0.04, -0.03, -0.03], [0.04, 0.5, 0.03], color("#b9bdc9"));
  leverB.box([-0.07, 0.46, -0.07], [0.07, 0.6, 0.07], color("#ffcf3f"));
  const lever = meshOf(leverB);
  leverPivot.add(lever);
  const leverBaseB = new Builder();
  leverBaseB.box([-0.06, -0.12, -0.12], [0.02, 0.12, 0.12], color("#363d52"));
  const leverBase = meshOf(leverBaseB);
  leverBase.position.copy(leverPivot.position);
  group.add(leverBase);

  const dial = new THREE.Group();
  dial.position.set(1.33, 2.0, 0.42);
  dial.rotation.y = -Math.PI / 2;
  dial.scale.setScalar(DIAL.scale);
  group.add(dial);
  dial.add(new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), new THREE.MeshBasicMaterial({ color: "#f3f2ee" })));
  const dialBezelB = new Builder();
  dialBezelB.tube([0, 0, -0.04], [0, 0, 0.03], 0.33, 24, color("#8e97ad"));
  dial.add(meshOf(dialBezelB));
  const dialMarks = [arc(0, MAX_ATM, 0.2, 0.25, "#c8c4b6"), arc(BAND[0], BAND[1], 0.17, 0.27, "#2fc6b3"), arc(RELIEF_AT, MAX_ATM, 0.17, 0.27, "#ff4d6d")];
  dialMarks.forEach((m, i) => {
    m.material.opacity = 1;
    m.position.z = i === 0 ? 0.002 : 0.004;
  });
  const dialUnder = arc(0, BAND[0], 0.17, 0.27, "#4da3ff");
  const dialOver = arc(BAND[1], MAX_ATM, 0.17, 0.27, "#ff1f47");
  for (const m of [dialUnder, dialOver]) m.position.z = 0.006;
  dial.add(...dialMarks, dialUnder, dialOver);
  const dialNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.01), glowMaterial("#ff4d6d"));
  dialNeedle.geometry.translate(0, 0.1, 0.015);
  dial.add(dialNeedle);
  const dialHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), transparent: true, opacity: 0, depthWrite: false }));
  dialHalo.scale.setScalar(1.6);
  dialHalo.position.z = -0.03;
  dial.add(dialHalo);

  const leaves = [-1, 1].map((side) => {
    const b = new Builder();
    const x0 = side < 0 ? -0.8 : 0;
    const x1 = side < 0 ? 0 : 0.8;
    b.box([x0, 0, -0.07], [x1, 2.2, 0.07], color("#9aa3b8"));
    b.box([x0 + 0.12, 1.3, 0.07], [x1 - 0.12, 1.75, 0.09], color("#0c1430"));
    for (let y = 0.15; y < 1.2; y += 0.3) b.box([x0, y, 0.07], [x1, y + 0.12, 0.08], color(Math.round(y * 10) % 2 ? "#ffcf3f" : "#1a2138"));
    const m = meshOf(b);
    group.add(m);
    return m;
  });
  const bolts = Array.from({ length: BOLTS }, (_, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8), new THREE.MeshLambertMaterial({ color: "#ffcf3f", flatShading: true }));
    m.rotation.z = Math.PI / 2;
    m.position.set(0, 0.35 + i * 0.5, 0.1);
    leaves[1].add(m);
    return m;
  });

  const relief = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 8), new THREE.MeshLambertMaterial({ color: "#ff4d6d", flatShading: true }));
  const reliefMat = relief.material as THREE.MeshLambertMaterial;
  const reliefGlow = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 20), glowMaterial("#ffcf3f", 0.5));
  reliefGlow.rotation.x = Math.PI / 2;
  reliefGlow.visible = false;
  group.add(reliefGlow);
  let bleed = 0;
  relief.position.set(1.0, 2.62, 4.2);
  group.add(relief);
  const reliefPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), new THREE.MeshLambertMaterial({ color: "#7d869e", flatShading: true }));
  reliefPipe.position.set(1.0, 2.7, 4.2);
  group.add(reliefPipe);
  const cap = { y: 0, vel: 0 };

  const frost = new Puffs(260, "#dff6ff", 0.5, emberTexture(), 1.1);
  group.add(frost.points);
  const vents = [new THREE.Vector3(0.7, 2.74, 1.3), new THREE.Vector3(0.7, 2.74, 3.3)];
  const tmp = new THREE.Vector3();
  let emitCarry = 0;

  let grip: number | null = null;
  let goal: number | null = null;
  let push = 0;
  let leverTarget: number | null = null;
  let throwing = false;
  let rattle = 0;
  const jolt = { x: 0, vel: 0 };
  let lit = 0;
  const nudge = { x: 0, vel: 0, flash: 0 };
  const seat = { x: 0, vel: 0 };
  const wheelAt = wheel.position.x;
  let turnedFrom = 0;
  let learned = false;
  let beckonT = 0;
  let hint = 0;
  const way = () => (model.wheel > TURNS - 0.05 ? -1 : 1);
  const swingAt = (t: number) => Math.max(0, (t % BECKON.every) - (BECKON.every - BECKON.swing)) / BECKON.swing;
  const nudgeWheel = () => {
    if (!hooks.calm) nudge.vel += NUDGE.kick;
    nudge.flash = NUDGE.flash;
    hooks.play("click");
  };
  const seatWheel = () => {
    if (!hooks.calm) seat.vel -= SEAT.kick;
    hooks.play("click");
  };
  const pullLever = () => {
    if (steady(model)) return void (throwing = true);
    if (!hooks.calm) jolt.vel += JOLT.kick;
    rattle = JOLT.rattle;
    hooks.play("deny");
    refuse();
  };

  const targets: Target[] = [
    {
      id: "airlock-wheel",
      label: () => "Valve wheel",
      meshes: [wheel],
      enabled: () => model.state !== "open" && model.state !== "unbolting",
      press: nudgeWheel,
      grip: {
        motion: { kind: "turn", axis: X, center: wheel.position.clone(), arm: 0.15 },
        start: () => {
          grip = model.wheel;
          turnedFrom = model.wheel;
          goal = null;
        },
        move: (angle) => {
          if (grip === null) return 0;
          const next = Math.min(TURNS, Math.max(0, grip + angle / (Math.PI * 2)));
          const applied = (next - grip) * Math.PI * 2;
          grip = next;
          if (Math.abs(grip - turnedFrom) > 1 / 8) learned = true;
          return applied;
        },
        end: (tap) => {
          if (tap) nudgeWheel();
          const seated = grip !== null && grip < turnedFrom && grip <= SEAT.within;
          if (seated) seatWheel();
          goal = seated ? 0 : grip;
          grip = null;
        },
      },
    },
    {
      id: "airlock-lever",
      label: () => "Lever",
      meshes: [lever],
      enabled: () => model.state !== "open" && model.state !== "unbolting",
      press: pullLever,
      grip: {
        motion: { kind: "slide", axis: DOWN },
        start: () => {
          throwing = false;
          leverTarget = model.lever;
        },
        move: (d) => {
          if (leverTarget === null || leverTarget >= 1 || model.jammed) return 0;
          const next = Math.min(1, Math.max(0, leverTarget + d / LEVER_TRAVEL));
          const applied = (next - leverTarget) * LEVER_TRAVEL;
          leverTarget = next;
          return applied;
        },
        end: (tap) => {
          leverTarget = null;
          if (tap) pullLever();
        },
      },
    },
    {
      id: "airlock-door",
      label: () => "Inner door",
      meshes: leaves,
      enabled: () => model.state !== "open",
    },
    {
      id: "airlock-relief",
      label: () => "Relief valve",
      meshes: [relief],
      enabled: () => model.state !== "open" && model.pressure > 0.05,
      grip: {
        motion: { kind: "slide", axis: UP },
        move: (d) => {
          push = Math.min(0.06, Math.max(0, push + d));
          if (push >= 0.05 && model.relief <= 0) {
            model.relief = 0.5;
            popRelief();
          }
        },
        end: () => (push = 0),
      },
    },
  ];

  const popRelief = () => {
    cap.vel = 3.2;
    hooks.play("relief");
    for (let i = 0; i < 26; i++) frost.emit(relief.position, tmp.set(0, -1.2, 0), 2.4, 1.2);
  };

  const onEvent = (e: AirlockEvent) => {
    switch (e) {
      case "click":
        hooks.play("click");
        break;
      case "stop":
        hooks.play("stop");
        break;
      case "relief":
        popRelief();
        show(refusals(model));
        hooks.relieved();
        break;
      case "equal":
        hooks.play("equal");
        break;
      case "deny":
        hooks.play("deny");
        rattle = JOLT.rattle;
        refuse();
        break;
      case "latch":
        hooks.play("clunk", 1.2);
        break;
      case "bolt":
        hooks.play("bolt");
        break;
      case "open":
        hooks.play("rumble");
        hooks.opened();
        break;
    }
  };

  const lampColor = new THREE.Color();
  return {
    colliders: [
      { center: [-1.31, 1.45, 2.5], half: [0.11, 0.48, 0.48], yaw: 0 },
      { center: [1.395, 1.4, 0.68], half: [0.105, 0.55, 0.38], yaw: 0 },
    ] as Collider[],
    model,
    targets,
    get flow() {
      return flow(model);
    },
    get open() {
      return model.door > 0.6;
    },
    get relief() {
      return bleed;
    },
    get cue() {
      return { ...cue };
    },
    get nudge() {
      return nudge.x;
    },
    get dial() {
      return { flash: Math.max(dialUnder.material.opacity, dialHalo.material.opacity), reads: ((SWEEP / 2 - dialNeedle.rotation.z) / SWEEP) * MAX_ATM };
    },
    get wheelLit() {
      return lit;
    },
    get jolt() {
      return jolt.x;
    },
    get arrows() {
      return arrows.visible ? arrowMat.opacity : 0;
    },
    update(dt: number, time: number) {
      const want = grip ?? goal;
      const torque = want === null ? 0 : ((want - model.wheel) * 6 - model.spin) * (1 - Math.exp(-40 * dt)) / dt;
      if (grip === null && goal !== null && Math.abs(goal - model.wheel) < 0.005) goal = null;
      if (throwing && (model.jammed || model.state === "unbolting" || model.state === "open")) {
        throwing = false;
        leverTarget = null;
      }
      if (throwing) leverTarget = Math.min(1, model.lever + dt / LEVER_THROW);
      if (model.jammed && leverTarget !== null) leverTarget = model.lever;
      for (const e of stepAirlock(model, { torque, lever: leverTarget }, dt)) onEvent(e);

      const usable = model.state !== "open" && model.state !== "unbolting";
      nudge.vel -= (NUDGE.stiff * nudge.x + NUDGE.damp * nudge.vel) * dt;
      nudge.x += nudge.vel * dt;
      nudge.flash = Math.max(0, nudge.flash - dt);
      seat.vel -= (SEAT.stiff * seat.x + SEAT.damp * seat.vel) * dt;
      seat.x += seat.vel * dt;
      wheel.position.x = wheelAt + seat.x;
      const beckoning = usable && !learned && grip === null && hooks.near();
      const was = swingAt(beckonT);
      beckonT = beckoning ? beckonT + dt : 0;
      const swing = swingAt(beckonT);
      if (beckoning && !hooks.calm && was < 0.5 && swing >= 0.5) hooks.play("click", 0.5);
      const beckon = !beckoning ? 0 : hooks.calm ? 0.5 : Math.sin(swing * Math.PI) ** 2;
      wheel.rotation.x = model.wheel * Math.PI * 2 + way() * (nudge.x + (hooks.calm ? 0 : beckon * BECKON.turn));
      const shown = usable && (hooks.aimed("airlock-wheel") || nudge.flash > 0) ? 1 : 0;
      hint = hooks.calm ? shown : hint + (shown - hint) * Math.min(1, dt * ARROW.fade);
      arrows.visible = hint > 0.01;
      crawl.scale.x = way();
      const phase = hooks.calm ? 0.5 : (time * 0.8) % 1;
      crawl.rotation.z = way() * (phase - 0.5) * ARROW.crawl;
      arrowMat.opacity = hint * (0.7 + 0.3 * Math.sin(phase * Math.PI));
      rattle = Math.max(0, rattle - dt);
      jolt.vel -= (JOLT.stiff * jolt.x + JOLT.damp * jolt.vel) * dt;
      jolt.x += jolt.vel * dt;
      leverPivot.rotation.x = LEVER_REST + (model.lever + jolt.x) * LEVER_SWING + (hooks.calm ? 0 : Math.sin(time * 40) * 0.12 * rattle);
      const k = 120;
      needleSpring.vel += (k * (model.pressure - needleSpring.value) - 7 * needleSpring.vel) * dt;
      needleSpring.value += needleSpring.vel * dt;
      if (hooks.calm) needleSpring.value = model.pressure;
      for (const r of Object.keys(cue) as Refusal[]) cue[r] = Math.max(0, cue[r] - dt);
      const level = (t: number) => (hooks.calm ? (t > 0 ? 1 : 0) : Math.min(1, t / CUE_FADE));
      const high = level(cue.over);
      const low = level(cue.under);
      const loose = level(cue.open);
      const flash = hooks.calm || Math.sin(time * 16) > 0 ? 1 : 0;
      const pulse = hooks.calm ? 1 : 0.55 + 0.45 * Math.sin(time * 7);
      needle.rotation.z = -needleAngle(needleSpring.value) + (hooks.calm ? 0 : Math.sin(time * 60) * 0.07 * high);
      bandCue.material.color.set(high && !flash ? "#1a2138" : "#3dffe0");
      bandCue.material.opacity = Math.max(high, low * pulse * 0.8);
      overCue.material.opacity = high * (hooks.calm ? 1 : 0.6 + 0.4 * (1 - flash));
      underCue.material.opacity = low * (hooks.calm ? 1 : pulse);
      dialNeedle.rotation.z = needle.rotation.z;
      dialUnder.material.opacity = underCue.material.opacity;
      dialOver.material.opacity = overCue.material.opacity;
      gaugeHalo.material.color.set(high ? "#ff2448" : "#4da3ff");
      gaugeHalo.material.opacity = Math.max(high, low) * (hooks.calm ? 1 : 0.7 + 0.3 * (1 - flash * high));
      dialHalo.material.color.copy(gaugeHalo.material.color);
      dialHalo.material.opacity = gaugeHalo.material.opacity;
      const starved = model.state === "stuck" && model.pressure < BAND[0] - EDGE;
      lit = Math.max(loose, low, starved ? HINT : 0);
      const throb = hooks.calm ? 1 : 0.5 + 0.5 * Math.sin(time * (lit > HINT ? 9 : 4));
      wheelGlow.visible = lit > 0;
      (wheelGlow.material as THREE.MeshBasicMaterial).opacity = lit * (hooks.calm ? 0.7 : 0.25 + 0.55 * throb);
      wheelGlow.scale.setScalar(hooks.calm ? 1 : 1 + 0.06 * lit * throb);
      wheelMat.emissive.set("#ffcf3f").multiplyScalar(Math.max(lit * (hooks.calm ? 0.45 : 0.15 + 0.35 * throb), beckon * BECKON.glow));
      bezelMat.emissive.set("#ff2448").multiplyScalar(0.8 * high);
      rimCue.material.opacity = high;
      bleed = model.state === "open" ? 0 : Math.max(high, shut(model) && model.pressure > BAND[1] + EDGE ? HINT : 0);
      const beat = hooks.calm ? 1 : 0.5 + 0.5 * Math.sin(time * (bleed > HINT ? 9 : 4));
      reliefGlow.visible = bleed > 0;
      (reliefGlow.material as THREE.MeshBasicMaterial).opacity = bleed * (hooks.calm ? 0.7 : 0.3 + 0.5 * beat);
      reliefGlow.scale.setScalar(hooks.calm ? 1 : 1 + 0.08 * bleed * beat);
      reliefMat.emissive.set("#ffcf3f").multiplyScalar(bleed * (hooks.calm ? 0.45 : 0.15 + 0.35 * beat));

      const green = model.state === "equal" || model.state === "unbolting" || model.state === "open";
      const blink = rattle > 0 ? Math.sin(time * 30) > 0 : green || model.state === "stuck" || Math.sin(time * 6) > 0;
      lampColor.set(rattle > 0 ? "#ff4d6d" : green ? "#7fe283" : model.pressure > 0.05 ? "#ffcf3f" : "#ff4d6d");
      (lamp.material as THREE.MeshBasicMaterial).color.copy(lampColor).multiplyScalar(blink ? 1 : 0.25);
      lampHalo.material.color.copy(lampColor);
      lampHalo.material.opacity = blink ? 0.7 : 0.1;

      bolts.forEach((b, i) => {
        const out = i < model.bolts ? 1 : 0;
        b.position.x += ((out ? 0.32 : 0) - b.position.x) * (1 - Math.exp(-18 * dt));
      });
      const slide = model.door < 1 ? 1 - (1 - model.door) ** 3 : 1;
      const over = hooks.calm ? 0 : Math.sin(slide * Math.PI) * 0.06;
      leaves[0].position.x = -(slide * 0.82 + over);
      leaves[1].position.x = slide * 0.82 + over;

      cap.vel -= 30 * cap.y * dt + 4 * cap.vel * dt;
      cap.y += cap.vel * dt;
      relief.position.y = 2.62 + push - Math.max(-0.2, cap.y * 0.12);
      reliefGlow.position.copy(relief.position);

      const f = flow(model);
      hooks.hiss(model.relief > 0 ? 1 : f * 4, model.pressure / LINE);
      emitCarry += f * 600 * dt;
      while (emitCarry > 1) {
        emitCarry--;
        const v = vents[Math.floor(Math.random() * vents.length)];
        frost.emit(v, tmp.set(0, -2.2, 0), 1.8, 1.4);
      }
      frost.step(dt, -0.15);
    },
    dispose() {
      scene.remove(group);
    },
  };
}

export type AirlockView = ReturnType<typeof createAirlockView>;
