import * as THREE from "three";
import { collideBodies, kick, stepBody } from "./body";
import { closeHatch, createHatch, interactHatch, isPassable, stepHatch } from "./hatch";
import { createInput, type StickView } from "./input";
import { MOONLET, createMoonlet, knockMoonlet, stepMoonlet } from "./moonlet";
import { SAVED_PRINTS, load, store, type Mark } from "./save";
import { cardFonts } from "./scene/card";
import { frame as surfaceFrame } from "./scene/props";
import type { Sound } from "./sound";
import { CARD_DIR, CARD_DISTANCE, HATCH, HENGE, PAD, RADIUS, SPAWN, SPAWN_HEADING, surfaceRadius } from "./terrain";
import { addScaled, angleBetween, cross, distance, dot, headingTowards, length, normalize, rotateAround, scale, sub, surfacePoint, tangent, type V3 } from "./vec";
import {
  PHYSICS,
  basis,
  createWalker,
  eyeOf,
  pushOutOfPillar,
  pushOutOfSphere,
  sphereTop,
  stepWalker,
  type Contact,
  type WalkInput,
} from "./walker";
import { buildWorld, disposeScene } from "./world";

export type Mode = "intro" | "arrive" | "play" | "falling" | "launch";

export interface Status {
  mode: Mode;
  grounded: boolean;
  jumps: number;
  walked: number;
  hatch: string;
  flag: "held" | "planted";
  prints: number;
  kicks: number;
  riding: boolean;
}

export interface Hud {
  prompt(text: string | null): void;
  toast(text: string): void;
  fade(color: string, opacity: number, ms: number): void;
  stick(view: StickView | null): void;
  started(): void;
}

export interface MoonOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  arrival: "space" | "vault";
  sound: Sound;
  hud: Hud;
  navigate(path: string): void;
}

const SRC = { ground: 0, moonlet: 1, boulder: 2, tower: 3, hatch: 4, pad: 5 };
const HOLE = 0.96;
const COLLAR = 1.32;
const LID = 1.02;
const LID_TOP = 0.44;
const COLLAR_TOP = 0.29;
const PAD_RADIUS = 1.3;
const STRIDE = 0.85;
const FIXED = 1 / 60;

const v = (x: V3) => new THREE.Vector3(x[0], x[1], x[2]);

export function startMoon(o: MoonOptions) {
  const { root, canvas, reducedMotion, sound, hud } = o;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor("#05070f");
  const world = buildWorld(reducedMotion);
  const { scene, camera, sky, hatch: hatchView, pad, flag, rocks, boulders, towers, dust, prints } = world;

  const hatchUp = normalize(HATCH);
  const hatchBase = scale(hatchUp, surfaceRadius(hatchUp));
  const hatchR = length(hatchBase);
  const hatch = createHatch(o.arrival === "vault" && !reducedMotion ? "open" : "closed");
  const moonlet = createMoonlet();
  const padUp = normalize(PAD);
  const padR = surfaceRadius(padUp);

  const saved = load();
  saved.prints.forEach((p) => prints.add(p.pos, p.fwd));
  let flagMark: Mark | null = saved.flag;
  let flagDrop = 1;
  let flagWobble = 0;
  let flagWobbleVel = 0;
  let dirty = false;

  const walker = createWalker(scale(SPAWN, RADIUS + 4.5), SPAWN_HEADING);
  let mode: Mode = "intro";
  let introT = 0;
  if (reducedMotion) {
    walker.pos = scale(SPAWN, surfaceRadius(SPAWN));
    walker.grounded = true;
    mode = "play";
  }
  if (o.arrival === "vault") {
    const toward = scale(hatchView.hingeDir, -1);
    walker.fwd = scale(toward, -1);
    if (reducedMotion) {
      walker.pos = scale(surfacePoint(hatchUp, toward, 2.6 / RADIUS), surfaceRadius(surfacePoint(hatchUp, toward, 2.6 / RADIUS)));
    } else {
      walker.pos = addScaled(addScaled(hatchBase, hatchUp, -2.2), hatchView.hingeDir, 0.6);
      walker.vel = addScaled(scale(hatchUp, 5.4), toward, 1.3);
      walker.grounded = false;
      mode = "arrive";
    }
  }

  let time = 0;
  let frameCount = 0;
  let jumps = 0;
  let walked = 0;
  let kicks = 0;
  let stride = 0;
  let footSide = 1;
  let dip = 0;
  let dipVel = 0;
  let bob = 0;
  let roll = 0;
  let shake = 0;
  let fovKick = 0;
  let heldSway = 0;
  let heldSwayVel = 0;
  let fallT = 0;
  let launchT = 0;
  let launchFrom: { pos: THREE.Vector3; quat: THREE.Quaternion } | null = null;
  let closeTimer = -1;
  let prompt: string | null = null;
  let target: Target = null;
  let riding = false;
  let alive = true;
  const leave = (path: string) => {
    if (!alive) return;
    alive = false;
    o.navigate(path);
  };
  const seen = new Set<string>();
  let saveTimer = 0;
  let still = 0;

  const input = createInput(root, canvas, {
    gesture: () => sound.unlock(),
    stick: (view) => hud.stick(view),
  });

  cardFonts().then(() => {
    if (!alive) return;
    sky.redraw();
    flag.cloth.redraw();
    world.plaque.redraw();
  });

  const once = (key: string, text: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    hud.toast(text);
  };

  const bump = (amount: number) => {
    if (!reducedMotion) shake = Math.max(shake, amount);
  };

  const probe = (dir: V3, feet: number): Contact | null => {
    const fromHatch = angleBetween(dir, hatchUp) * RADIUS;
    let best: Contact | null = { radius: surfaceRadius(dir), source: SRC.ground };
    if (fromHatch < COLLAR) {
      if (fromHatch < LID && !isPassable(hatch)) best = { radius: hatchR + (hatch.lid < 0.05 ? LID_TOP : COLLAR_TOP), source: SRC.hatch };
      else if (fromHatch < HOLE) return null;
      else best = { radius: hatchR + COLLAR_TOP, source: SRC.hatch };
    }
    const limit = feet + PHYSICS.stepUp;
    const consider = (radius: number | null, source: number) => {
      if (radius !== null && radius <= limit && radius > best!.radius) best = { radius, source };
    };
    for (const b of boulders) consider(sphereTop(dir, b.center, b.radius), SRC.boulder);
    consider(sphereTop(dir, moonlet.center, MOONLET.radius), SRC.moonlet);
    for (const t of towers) {
      if (angleBetween(dir, t.up) * RADIUS < t.radius) consider(t.top, SRC.tower);
    }
    if (angleBetween(dir, padUp) * RADIUS < PAD_RADIUS) consider(padR + 0.14, SRC.pad);
    return best;
  };

  const restoreFlag = () => {
    flag.planted.group.visible = !!flagMark;
    flag.held.group.visible = !flagMark && mode === "play";
    if (flagMark) {
      const up = normalize(flagMark.pos);
      flag.planted.group.position.copy(v(scale(up, surfaceRadius(up))));
      flag.planted.group.quaternion.copy(surfaceFrame(up, flagMark.fwd));
    }
  };
  restoreFlag();

  type Target =
    | { kind: "rock"; index: number }
    | { kind: "hatch" }
    | { kind: "enter" }
    | { kind: "flag" }
    | { kind: "tower"; index: number }
    | { kind: "moonlet" }
    | { kind: "plant" }
    | null;

  const findTarget = (): Target => {
    const up = normalize(walker.pos);
    const facing = (p: V3, limit: number) => {
      const d = tangent(sub(p, walker.pos), up);
      const l = length(d);
      return l < 0.3 || angleBetween(scale(d, 1 / l), walker.fwd) < limit;
    };
    let best: Target = null;
    let score = Infinity;
    const offer = (t: Target, d: number, reach: number, at: V3, cone: number) => {
      if (d < reach && facing(at, cone) && d < score) {
        best = t;
        score = d;
      }
    };
    rocks.forEach((r, index) => offer({ kind: "rock", index }, distance(r.body.pos, walker.pos), 2.8, r.body.pos, 0.7));
    const dh = distance(hatchBase, walker.pos);
    if (hatch.phase === "closed") offer({ kind: "hatch" }, dh - 0.6, 3, hatchBase, 0.9);
    if (hatch.phase === "open") offer({ kind: "enter" }, dh - 0.6, 3.2, hatchBase, 1.1);
    if (flagMark) offer({ kind: "flag" }, distance(flagMark.pos, walker.pos), 2.4, flagMark.pos, 0.9);
    towers.forEach((t, index) => offer({ kind: "tower", index }, distance(t.base, walker.pos) - 0.3, 2.2, t.base, 0.9));
    offer({ kind: "moonlet" }, distance(moonlet.center, eyeOf(walker)) - MOONLET.radius, 1.8, moonlet.center, 1.2);
    if (!best && !flagMark && walker.grounded && still > 1.2 && dh > 4) best = { kind: "plant" };
    return best;
  };

  const promptFor = (t: Target): string | null => {
    if (!t) return null;
    switch (t.kind) {
      case "rock":
        return "Kick the rock";
      case "hatch":
        return "Turn the wheel";
      case "enter":
        return "Climb in";
      case "flag":
        return "Pull up the flag";
      case "tower":
        return "Tap the jugs";
      case "moonlet":
        return "Shove the moonlet";
      case "plant":
        return "Plant the flag";
    }
  };

  const plantFlag = () => {
    const at = surfacePoint(normalize(walker.pos), walker.fwd, 1.1 / RADIUS);
    flagMark = { pos: scale(at, surfaceRadius(at)), fwd: rotateAround(walker.fwd, at, 2.2) };
    flagDrop = 0;
    flagWobble = 0;
    flagWobbleVel = reducedMotion ? 0 : 2.5;
    restoreFlag();
    dust.emit(flagMark.pos, at, 22, 1.4, 1.1);
    sound.plant();
    bump(0.25);
    dirty = true;
    once("flag", "Flag planted. It stays where you leave it.");
  };

  const act = (t: Target) => {
    if (!t) return;
    const { up, look } = basis(walker);
    switch (t.kind) {
      case "rock": {
        const r = rocks[t.index];
        const dir = normalize(tangent(sub(r.body.pos, walker.pos), up));
        const aim = normalize(addScaled(dir, walker.fwd, 1));
        const power = 5.5 + Math.random() * 1.5;
        kick(r.body, addScaled(addScaled(scale(aim, power), up, 3.4), tangent(walker.vel, up), 0.5), [(Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10]);
        dust.emit(r.body.pos, normalize(r.body.pos), 12, 1.2, 1);
        sound.kick(power);
        bump(0.2);
        kicks++;
        return;
      }
      case "hatch":
        if (interactHatch(hatch)) sound.wheel();
        return;
      case "enter": {
        const toward = normalize(tangent(sub(hatchBase, walker.pos), up));
        walker.vel = addScaled(scale(toward, Math.min(3.2, distance(hatchBase, walker.pos) * 1.3)), up, 3.2);
        walker.grounded = false;
        sound.jump();
        return;
      }
      case "flag":
        flagMark = null;
        restoreFlag();
        sound.kick(2);
        heldSwayVel = -6;
        dirty = true;
        return;
      case "tower":
        tapTower(t.index, 1);
        return;
      case "moonlet":
        knockMoonlet(moonlet, addScaled(scale(look, 3), up, 0.8));
        sound.knock();
        bump(0.15);
        return;
      case "plant":
        plantFlag();
        return;
    }
  };

  const tapTower = (index: number, strength: number) => {
    const t = towers[index];
    t.wobbleVel += (reducedMotion ? 0.6 : 2.2) * strength;
    const side = normalize(tangent(sub(t.base, walker.pos), t.up));
    const local = v(side).applyQuaternion(t.group.quaternion.clone().invert());
    t.axis.set(local.z, 0, -local.x).normalize();
    t.glow.uniforms.uGlow.value = 0.9;
    sound.jug(t.note);
  };

  const startFall = () => {
    mode = "falling";
    fallT = 0;
    sound.whoosh(1.4);
    hud.fade("#000000", 1, reducedMotion ? 250 : 900);
  };

  const startLaunch = () => {
    mode = "launch";
    launchT = 0;
    launchFrom = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
    sound.boing();
    dust.emit(scale(padUp, padR), padUp, 40, 2.5, 1.5);
    hud.fade("#f3f2ee", 1, reducedMotion ? 300 : 1900);
  };

  const simulate = (h: number, inp: ReturnType<typeof input.read>, first: boolean) => {
    const delta = stepMoonlet(moonlet, h);

    if (mode === "play" || mode === "arrive") {
      const control = mode === "play";
      if (walker.grounded && walker.source === SRC.moonlet) walker.pos = addScaled(walker.pos, delta, 1);
      const onPad = walker.grounded && walker.source === SRC.pad;
      if (control && first && inp.jumpPressed && onPad) {
        startLaunch();
        return;
      }
      const wi: WalkInput = control
        ? {
            moveX: inp.moveX,
            moveY: inp.moveY,
            sprint: inp.sprint,
            turn: first ? inp.turn : 0,
            look: first ? inp.look : 0,
            jumpPressed: first && inp.jumpPressed,
            jumpHeld: inp.jumpHeld,
          }
        : { moveX: 0, moveY: 0, sprint: false, turn: 0, look: 0, jumpPressed: false, jumpHeld: true };
      const wasMoonlet = walker.grounded && walker.source === SRC.moonlet;
      const res = stepWalker(walker, wi, h, probe);
      const up = normalize(walker.pos);

      if (res.jumped) {
        jumps++;
        if (wasMoonlet) walker.vel = addScaled(walker.vel, moonlet.velocity, 1);
        sound.jump();
        dust.emit(walker.pos, up, 6, 0.8, 0.5);
      }
      if (res.landed > 0.6) {
        const k = Math.min(1, res.landed / 7);
        dust.emit(walker.pos, up, Math.round(8 + 30 * k), 0.8 + 2 * k, 0.5 + k);
        sound.land(res.landed);
        if (!reducedMotion) dipVel -= res.landed * 0.32;
        bump(0.1 + 0.3 * k);
        if (mode === "arrive") {
          mode = "play";
          closeTimer = 0.35;
          hud.started();
        }
      }

      for (const b of boulders) pushOutOfSphere(walker, b.center, b.radius);
      const hit = pushOutOfSphere(walker, moonlet.center, MOONLET.radius);
      if (hit && hit.speed > 0.4) {
        knockMoonlet(moonlet, scale(hit.normal, -hit.speed * 0.5));
        sound.knock();
      }
      towers.forEach((t, i) => {
        const speed = pushOutOfPillar(walker, t.base, t.radius, t.top);
        if (speed > 1) tapTower(i, Math.min(1, speed / 4));
      });

      const fromAxis = tangent(sub(walker.pos, hatchBase), hatchUp);
      const below = dot(sub(walker.pos, hatchBase), hatchUp);
      if (isPassable(hatch) && below < 0.2 && length(fromAxis) < HOLE + 0.2) {
        const l = length(fromAxis);
        if (l > HOLE - 0.35) walker.pos = addScaled(walker.pos, scale(fromAxis, 1 / l), HOLE - 0.35 - l);
        if (mode === "play" && below < -1.1) startFall();
      }

      if (walker.grounded) {
        stride += res.moved;
        walked += res.moved;
        if (stride > STRIDE) {
          stride = 0;
          footSide = -footSide;
          if (walker.source === SRC.ground) {
            const side = cross(walker.fwd, up);
            const at = addScaled(walker.pos, side, footSide * 0.16);
            prints.add(at, walker.fwd);
            dirty = true;
            dust.emit(at, up, 2, 0.4, 0.3, [0.04, 0.07]);
          }
          sound.step();
        }
      }
      riding = walker.grounded && walker.source === SRC.moonlet;
      if (riding) once("ride", "You're riding the moonlet.");
    } else if (mode === "falling") {
      fallT += h;
      walker.vel = addScaled(walker.vel, normalize(walker.pos), -PHYSICS.gravity * 2 * h);
      walker.pos = addScaled(walker.pos, walker.vel, h);
      const fromAxis = tangent(sub(walker.pos, hatchBase), hatchUp);
      const l = length(fromAxis);
      if (l > 0.5) walker.pos = addScaled(walker.pos, scale(fromAxis, 1 / l), 0.5 - l);
    } else if (mode === "launch") {
      launchT += h;
    }

    rocks.forEach((r) => {
      const impact = stepBody(r.body, h, surfaceRadius);
      if (impact > 1.2) {
        dust.emit(sub(r.body.pos, scale(normalize(r.body.pos), r.body.radius)), normalize(r.body.pos), Math.round(impact * 3), impact * 0.3, impact * 0.25);
        sound.kick(impact * 0.6);
      }
      const body = addScaled(walker.pos, normalize(walker.pos), 0.5);
      const d = sub(r.body.pos, body);
      const dl = length(d);
      if (mode === "play" && dl < r.body.radius + 0.45) {
        const n = scale(d, 1 / dl);
        const push = Math.max(0.6, dot(walker.vel, n));
        const up = normalize(walker.pos);
        kick(r.body, addScaled(scale(n, push * 1.1), up, push * 0.5), scale(cross(up, n), push * 3));
        r.body.pos = addScaled(body, n, r.body.radius + 0.46);
        if (push > 2) sound.kick(push);
      }
      const md = sub(r.body.pos, moonlet.center);
      const ml = length(md);
      if (ml < r.body.radius + MOONLET.radius) {
        const n = scale(md, 1 / ml);
        const into = -dot(r.body.vel, n);
        r.body.pos = addScaled(moonlet.center, n, r.body.radius + MOONLET.radius);
        if (into > 0) {
          kick(r.body, scale(n, into * 1.4 + 1), [0, 0, 0]);
          knockMoonlet(moonlet, scale(n, -into * 0.35));
          sound.knock();
        }
      }
    });
    for (let i = 0; i < rocks.length; i++)
      for (let j = i + 1; j < rocks.length; j++) {
        const a = rocks[i].body;
        const b = rocks[j].body;
        if (a.asleep && b.asleep) continue;
        if (collideBodies(a, b) > 1.5) sound.kick(1.5);
      }

    if (closeTimer > 0) {
      closeTimer -= h;
      if (closeTimer <= 0) closeHatch(hatch);
    }
    for (const e of stepHatch(hatch, h)) {
      if (e.type === "unlock") {
        sound.latch();
        sound.creak();
        bump(0.15);
      }
      if (e.type === "slam" && e.strength > 0.6) {
        sound.clang(e.strength);
        bump(Math.min(0.5, e.strength * 0.1));
        dust.emit(addScaled(hatchBase, hatchUp, 0.25), hatchUp, Math.round(e.strength * 8), e.strength * 0.6, e.strength * 0.3);
      }
    }

    if (flagDrop < 1) {
      flagDrop = Math.min(1, flagDrop + h / 0.22);
      if (flagDrop === 1) bump(0.2);
    }
    flagWobbleVel += (-flagWobble * 90 - flagWobbleVel * 3.2) * h;
    flagWobble += flagWobbleVel * h;
    heldSwayVel += (-heldSway * 70 - heldSwayVel * 9) * h;
    heldSway += heldSwayVel * h;
    for (const t of towers) {
      t.wobbleVel += (-t.wobble * 60 - t.wobbleVel * 2.5) * h;
      t.wobble += t.wobbleVel * h;
      t.glow.uniforms.uGlow.value += (0.25 - t.glow.uniforms.uGlow.value) * (1 - Math.exp(-3 * h));
    }
    dipVel += (-dip * 70 - dipVel * 9) * h;
    dip += dipVel * h;
  };

  const viewQuaternion = (pitchOverride?: number) => {
    const b = basis(walker);
    const pitch = pitchOverride ?? walker.pitch;
    const look = addScaled(scale(walker.fwd, Math.cos(pitch)), b.up, Math.sin(pitch));
    const camUp = cross(b.right, look);
    const m = new THREE.Matrix4().makeBasis(v(b.right), v(camUp), v(scale(look, -1)));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    return q;
  };

  const intro = {
    pos: v(addScaled(scale(SPAWN, RADIUS + 55), SPAWN_HEADING, -70)),
    target: v(addScaled(scale(SPAWN, RADIUS + 26), SPAWN_HEADING, 30)),
    hold: 0.5,
    swoop: 3.3,
  };
  const lookAt = new THREE.Matrix4();

  const cardPos = v(scale(CARD_DIR, CARD_DISTANCE));

  const placeCamera = (dt: number, inp: ReturnType<typeof input.read>) => {
    if (mode === "intro") {
      introT += dt * (inp.active || inp.interact || inp.jumpPressed ? 4 : 1);
      const u = Math.min(1, Math.max(0, (introT - intro.hold) / intro.swoop));
      const e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const end = v(eyeOf(walker));
      const r = intro.pos.length() + (end.length() - intro.pos.length()) * e;
      camera.position.copy(intro.pos).normalize().lerp(end.clone().normalize(), e).normalize().multiplyScalar(r);
      const target = intro.target.clone().lerp(end.clone().add(v(scale(SPAWN_HEADING, 80))), e);
      camera.quaternion.setFromRotationMatrix(lookAt.lookAt(camera.position, target, v(SPAWN)));
      if (u >= 1) {
        mode = "play";
        walker.vel = scale(normalize(walker.pos), -1.5);
        hud.started();
      }
      return;
    }
    if (mode === "launch" && launchFrom) {
      const u = Math.min(1, launchT / (reducedMotion ? 0.35 : 2.1));
      const e = u * u * (3 - 2 * u);
      const up = v(normalize(walker.pos));
      const p1 = launchFrom.pos.clone().addScaledVector(up, 30);
      const p2 = cardPos.clone().addScaledVector(cardPos.clone().normalize(), -8);
      const a = launchFrom.pos.clone().lerp(p1, e);
      const b = p1.clone().lerp(p2, e);
      camera.position.copy(a.lerp(b, e * e));
      const look = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camera.position, cardPos, up));
      camera.quaternion.copy(launchFrom.quat).slerp(look, Math.min(1, u * 2.2));
      if (u >= 1) leave("/");
      return;
    }

    const { up, right } = basis(walker);
    const speed = length(tangent(walker.vel, up));
    if (!reducedMotion && walker.grounded) bob += speed * dt * 1.25;
    const bobY = reducedMotion ? 0 : Math.sin(bob * 2) * 0.035 * Math.min(1, speed / 4);
    const strafe = dot(walker.vel, right);
    roll += ((reducedMotion ? 0 : -strafe * 0.006) - roll) * (1 - Math.exp(-6 * dt));
    let eye = addScaled(eyeOf(walker), up, dip + bobY);
    if (mode === "falling") eye = addScaled(walker.pos, up, PHYSICS.eye);
    camera.position.copy(v(eye));
    if (shake > 0.001) {
      camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake * 0.2, (Math.random() - 0.5) * shake * 0.2, (Math.random() - 0.5) * shake * 0.2));
      shake *= Math.exp(-dt * 9);
    }
    if (mode === "falling") walker.pitch += (-1.2 - walker.pitch) * (1 - Math.exp(-2 * dt));
    camera.quaternion.copy(viewQuaternion());
    const sprinting = inp.sprint && speed > PHYSICS.walkSpeed * 0.9;
    fovKick += ((sprinting && !reducedMotion ? 7 : 0) - fovKick) * (1 - Math.exp(-5 * dt));
    if (mode === "falling" && fallT > (reducedMotion ? 0.3 : 1.1)) leave("/vault");
  };

  const placeProps = (dt: number, inp: ReturnType<typeof input.read>) => {
    world.moonlet.position.copy(v(moonlet.center));
    const q = new THREE.Quaternion().setFromAxisAngle(v(normalize(moonlet.spin)), length(moonlet.spin) * dt);
    world.moonlet.quaternion.premultiply(q);
    rocks.forEach((r) => {
      r.mesh.position.copy(v(r.body.pos));
      r.mesh.quaternion.set(...r.body.rot);
    });
    hatchView.wheel.rotation.y = -hatch.wheel;
    hatchView.pivot.rotation.z = -hatch.lid;
    const blink = reducedMotion ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * 3.2)) ** 6;
    hatchView.bulb.uniforms.uGlow.value = 0.4 + 1.4 * blink;
    (hatchView.halo.material as THREE.SpriteMaterial).opacity = 0.25 + 0.75 * blink;
    hatchView.beam.uniforms.uTime.value = time;
    hatchView.beam.uniforms.uPulse.value = reducedMotion ? 0 : 1;
    hatchView.beam.uniforms.uStrength.value = hatch.phase === "closed" ? 1 : 0.45;
    pad.beam.uniforms.uTime.value = time;
    pad.beam.uniforms.uPulse.value = reducedMotion ? 0 : 1;
    pad.ring.uniforms.uGlow.value = 0.45 + (reducedMotion ? 0 : 0.25 * Math.sin(time * 4));
    pad.spring.position.y = reducedMotion ? 0 : Math.abs(Math.sin(time * 2.4)) * 0.25;
    pad.spring.rotation.y = time * 0.6;
    if (flagMark) {
      const up = normalize(flagMark.pos);
      const drop = 1 - (1 - flagDrop) ** 2;
      flag.planted.group.position.copy(v(scale(up, surfaceRadius(up) + 1.4 * (1 - drop))));
      flag.planted.sway.rotation.z = flagWobble * 0.12;
      flag.planted.sway.rotation.x = flagWobble * 0.05;
    }
    const { up } = basis(walker);
    const speed = length(tangent(walker.vel, up));
    heldSwayVel -= inp.turn * 25;
    flag.held.group.visible = !flagMark && mode === "play";
    const sway = reducedMotion ? 0 : Math.sin(bob * 2 + 0.6) * 0.015 * Math.min(1, speed / 4);
    flag.held.group.position.set(0.36 + heldSway * 0.03, -0.5 + sway - (walker.grounded ? 0 : 0.03), -0.85);
    flag.held.group.rotation.set(0.1, 0.35 + heldSway * 0.2, -0.32 + heldSway * 0.25);
    for (const t of towers) {
      t.group.children.forEach((child, k) => {
        child.rotation.x = t.axis.x * t.wobble * 0.18 * (k + 1);
        child.rotation.z = t.axis.z * t.wobble * 0.18 * (k + 1);
      });
    }
    dust.update(dt);
  };

  const resize = () => {
    const w = Math.max(1, root.clientWidth);
    const h = Math.max(1, root.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();

  const status = (): Status => ({
    mode,
    grounded: walker.grounded,
    jumps,
    walked: Math.floor(walked),
    hatch: hatch.phase,
    flag: flagMark ? "planted" : "held",
    prints: prints.mesh.count,
    kicks,
    riding,
  });

  const writeStatus = () => {
    const s = status();
    const ds = root.dataset;
    ds.ready = "1";
    ds.frame = String(frameCount);
    for (const [k, value] of Object.entries(s)) {
      const str = String(value);
      if (ds[k] !== str) ds[k] = str;
    }
  };

  const persist = () => {
    if (!dirty) return;
    dirty = false;
    store({ prints: prints.ordered().slice(-SAVED_PRINTS), flag: flagMark });
  };

  let raf = 0;
  let last = performance.now();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    frameCount++;
    const inp = input.read(dt);
    still = length(tangent(walker.vel, normalize(walker.pos))) < 0.4 && walker.grounded ? still + dt : 0;
    if (mode === "play") {
      target = findTarget();
      const want = inp.interact || (inp.click && (input.locked() || (target !== null && target.kind !== "plant")));
      if (want) {
        act(target ?? (flagMark || !walker.grounded ? null : { kind: "plant" }));
        target = findTarget();
      }
      const p = walker.grounded && walker.source === SRC.pad ? "Jump to leap home" : promptFor(target);
      if (p !== prompt) {
        prompt = p;
        hud.prompt(p);
      }
    } else if (prompt !== null) {
      prompt = null;
      hud.prompt(null);
    }
    const steps = Math.max(1, Math.ceil(dt / FIXED - 1e-6));
    for (let i = 0; i < steps; i++) simulate(dt / steps, inp, i === 0);

    if (mode === "play") {
      if (distance(walker.pos, scale(normalize(HENGE), RADIUS)) < 11) once("henge", "The far side. Someone left an installation here.");
      if (distance(walker.pos, hatchBase) < 5) once("hatch", "A hatch, half buried. The wheel looks loose.");
      if (distance(walker.pos, scale(padUp, padR)) < 3) once("pad", "A launch pad, aimed at the website.");
    }

    placeCamera(dt, inp);
    camera.fov = (camera.aspect < 1 ? Math.min(95, (2 * Math.atan(Math.tan((35 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI) : 70) + fovKick;
    camera.updateProjectionMatrix();
    placeProps(dt, inp);
    const pixel = renderer.getPixelRatio();
    sky.update(time, camera, pixel);
    dust.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    renderer.render(scene, camera);
    writeStatus();
    saveTimer += dt;
    if (saveTimer > 4) {
      saveTimer = 0;
      persist();
    }
  };

  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (document.hidden) {
      sound.suspend();
      persist();
      return;
    }
    sound.resume();
    last = performance.now();
    raf = requestAnimationFrame(loop);
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", persist);
  onVisibility();

  return {
    input,
    status,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", persist);
      ro.disconnect();
      persist();
      input.dispose();
      dust.dispose();
      prints.dispose();
      disposeScene(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
