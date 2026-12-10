import * as THREE from "three";
import { pocket } from "../../pocket";
import { aimAt, groundHit, type Aimable } from "./aim";
import { collideBodies, kick, stepBody } from "./body";
import { closeHatch, createHatch, interactHatch, isPassable, stepHatch } from "./hatch";
import { createInput, type Cursor, type StickView } from "./input";
import { MOONLET, createMoonlet, knockMoonlet, stepMoonlet } from "./moonlet";
import { SAVED_PRINTS, load, store, storeHere, type Here, type Mark } from "./save";
import { cardFonts } from "./scene/card";
import { frame as surfaceFrame } from "./scene/props";
import type { Sound } from "./sound";
import { CARD_DIR, CARD_DISTANCE, HATCH, PAD, RADIUS, SLING, SPAWN, SPAWN_HEADING, surfaceRadius } from "./terrain";
import { addScaled, angleBetween, cross, distance, dot, length, normalize, rotateAround, scale, sub, surfacePoint, tangent, type V3 } from "./vec";
import { PHYSICS, basis, createWalker, eyeOf, idleInput, pushOutOfPillar, pushOutOfSphere, sphereTop, stepWalker, type Contact, type WalkInput } from "./walker";
import { buildWorld, disposeScene } from "./world";
import { createHop } from "./sky/hop";

export type Mode = "intro" | "arrive" | "play" | "falling" | "launch" | "sky";
export type Arrival = { kind: "space" } | { kind: "vault" } | { kind: "resume"; here: Here };

export interface Prompt {
  text: string;
  detail: string | null;
  action: boolean;
}

export interface CompassMark {
  id: string;
  label: string;
  x: number;
  edge: number;
  meters: number;
}

export interface GoalView {
  id: string;
  text: string;
  done: boolean;
}

export interface Hud {
  prompt(p: Prompt | null): void;
  toast(text: string, key?: string): void;
  dismiss(key: string): void;
  fade(color: string, opacity: number, ms: number): void;
  stick(view: StickView | null): void;
  started(): void;
  aim(cursor: Cursor | null): void;
  compass(marks: CompassMark[]): void;
  goals(list: GoalView[]): void;
  sky(on: boolean): void;
}

export interface MoonOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  arrival: Arrival;
  sound: Sound;
  hud: Hud;
  blocked(): boolean;
  navigate(path: string): void;
}

const SRC = { ground: 0, moonlet: 1, boulder: 2, tower: 3, hatch: 4, pad: 5 };
const HOLE = 0.96;
const COLLAR = 1.32;
const LID = 1.02;
const LID_TOP = 0.44;
const COLLAR_TOP = 0.29;
const PAD_RADIUS = 1.3;
const PAD_ZONE = 1.6;
const PAD_LEAVE = 2.1;
const COUNTDOWN = 3;
const STRIDE = 0.85;
const FIXED = 1 / 60;
const GOALS = ["flag", "kick", "ride", "pad", "jugs", "hatch"] as const;
type Goal = (typeof GOALS)[number];

type Kind = "rock" | "boulder" | "hatch" | "enter" | "beam" | "pad" | "tower" | "sign" | "henge" | "flag" | "moonlet" | "card" | "plant" | "dust" | "sling";

interface Target {
  kind: Kind;
  index: number;
  action: boolean;
  text: string;
  detail: string | null;
  distance: number;
  at: V3 | null;
}

const v = (x: V3) => new THREE.Vector3(x[0], x[1], x[2]);
const meters = (n: number) => `${Math.max(1, Math.round(n))} m`;

export function startMoon(o: MoonOptions) {
  const { root, canvas, reducedMotion, sound, hud } = o;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor("#05070f");
  const world = buildWorld(reducedMotion);
  const { scene, camera, sky, hatch: hatchView, pad, flag, rocks, boulders, towers, dust, prints } = world;

  const hatchUp = normalize(HATCH);
  const hatchBase = scale(hatchUp, surfaceRadius(hatchUp));
  const hatchR = length(hatchBase);
  const rimOut = scale(hatchView.hingeDir, -1);
  const arrival = o.arrival;
  const hatch = createHatch((arrival.kind === "vault" && !reducedMotion) || (arrival.kind === "resume" && arrival.here.hatch) ? "open" : "closed");
  const moonlet = createMoonlet();
  const padUp = normalize(PAD);
  const padR = surfaceRadius(padUp);
  const padBase = scale(padUp, padR);
  const signUp = normalize(world.signBase);
  const cardAt = scale(CARD_DIR, CARD_DISTANCE);
  const cardPos = v(cardAt);

  const saved = load();
  saved.prints.forEach((p) => prints.add(p.pos, p.fwd));
  let flagMark: Mark | null = saved.flag;
  const found = new Set<string>(saved.found.filter((f) => (GOALS as readonly string[]).includes(f)));
  const seen = new Set<string>(saved.seen);
  let best = saved.best;
  const lit = towers.map(() => found.has("jugs"));
  let flagDrop = 1;
  let flagWobble = 0;
  let flagWobbleVel = 0;
  let dirty = false;

  const aspect = Math.max(1, root.clientWidth) / Math.max(1, root.clientHeight);
  const startHeading = aspect < 1 ? rotateAround(SPAWN_HEADING, SPAWN, -0.32) : SPAWN_HEADING;
  const walker = createWalker(scale(SPAWN, RADIUS + 4.5), startHeading);
  const hop = createHop({
    scene,
    camera,
    root,
    canvas,
    reducedMotion,
    sound,
    hud,
    onLand(to) {
      walker.pos = to.pos;
      walker.vel = to.vel;
      walker.fwd = normalize(tangent(to.fwd, normalize(to.pos)));
      walker.pitch = to.pitch;
      walker.grounded = false;
      mode = "arrive";
      hud.sky(false);
    },
  });
  const slingTop = addScaled(scale(normalize(SLING), surfaceRadius(SLING)), normalize(SLING), 1.2);
  let mode: Mode = "intro";
  let introT = 0;
  const rimSpot = (arc: number) => surfacePoint(hatchUp, rimOut, arc / RADIUS);
  const standAt = (dir: V3) => {
    walker.pos = scale(dir, surfaceRadius(dir));
    walker.vel = [0, 0, 0];
    walker.grounded = true;
    walker.source = SRC.ground;
  };
  if (arrival.kind === "resume") {
    const up = normalize(arrival.here.pos);
    standAt(up);
    walker.fwd = normalize(tangent(arrival.here.fwd, up));
    walker.pitch = arrival.here.pitch;
    mode = "play";
  } else if (arrival.kind === "vault") {
    walker.fwd = hatchView.hingeDir;
    walker.pitch = -0.45;
    if (reducedMotion) {
      standAt(rimSpot(2.6));
      mode = "play";
    } else {
      walker.pos = addScaled(addScaled(hatchBase, hatchUp, -2.2), hatchView.hingeDir, 0.6);
      walker.vel = addScaled(scale(hatchUp, 5.4), rimOut, 1.3);
      walker.grounded = false;
      mode = "arrive";
    }
  } else if (reducedMotion) {
    standAt(SPAWN);
    mode = "play";
  }
  let safe: Here =
    arrival.kind === "resume"
      ? arrival.here
      : arrival.kind === "vault"
        ? { pos: scale(rimSpot(2.4), RADIUS), fwd: hatchView.hingeDir, pitch: -0.35, hatch: false }
        : { pos: scale(SPAWN, RADIUS), fwd: startHeading, pitch: 0, hatch: false };
  const toasted = new Set<string>();
  if (arrival.kind === "vault") {
    seen.add("hatch");
    toasted.add("hatch");
  }

  let time = 0;
  let frameCount = 0;
  let jumps = 0;
  let walked = 0;
  let kicks = 0;
  let lastKick = -1;
  let kicked: { index: number; from: V3; t: number } | null = null;
  let stride = 0;
  let footSide = 1;
  let dip = 0;
  let dipVel = 0;
  let moundSquash = 0;
  let moundVel = 0;
  let bob = 0;
  let roll = 0;
  let shake = 0;
  let fovKick = 0;
  let heldSway = 0;
  let heldSwayVel = 0;
  let fallT = 0;
  let launchT = 0;
  let launchFrom: { pos: THREE.Vector3; quat: THREE.Quaternion } | null = null;
  let armed: number | null = null;
  let closeTimer = -1;
  let target: Target | null = null;
  let lostT = 0;
  let shown = "";
  let compassKey = "";
  let goalsKey = "";
  let riding = false;
  let alive = true;
  let saveTimer = 0;

  const input = createInput(root, canvas, {
    gesture: () => sound.unlock(),
    stick: (view) => hud.stick(view),
  });
  let cursorKey = "";

  cardFonts().then(() => {
    if (!alive) return;
    sky.redraw();
    flag.cloth.redraw();
    world.plaque.redraw();
  });

  const once = (key: string, text: string) => {
    if (toasted.has(key)) return;
    toasted.add(key);
    hud.toast(text, key);
  };

  const bump = (amount: number) => {
    if (!reducedMotion) shake = Math.max(shake, amount);
  };

  const see = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    dirty = true;
  };

  const later: { at: number; run: () => void }[] = [];
  const complete = (id: Goal, text: string) => {
    if (found.has(id)) return;
    found.add(id);
    dirty = true;
    sound.found();
    hud.toast(`${text} (${found.size} of ${GOALS.length})`, `goal-${id}`);
    if (found.size === GOALS.length) later.push({ at: time + 4.2, run: () => hud.toast("That's everything on this moon. Thanks for visiting.", "all") });
  };

  const goalText = (id: Goal) => {
    const done = found.has(id);
    switch (id) {
      case "flag":
        return done ? "Planted your flag" : "Plant your flag";
      case "kick":
        return done ? `Kicked a rock${best >= 1 ? `, best ${meters(best)}` : ""}` : "Kick a rock";
      case "ride":
        return done ? "Rode the gold moonlet" : "Ride the gold moonlet";
      case "pad":
        return done ? "Found the launch pad" : "Find a way home";
      case "jugs":
        return done ? "Lit all seven jugs" : seen.has("henge") ? `Light all seven jugs, ${lit.filter(Boolean).length} of 7` : "Find what's on the far side";
      case "hatch":
        return done ? "Opened the hatch" : seen.has("hatch") ? "Open the hatch" : "Follow the gold beam";
    }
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

  const onPadZone = (limit: number) => angleBetween(normalize(walker.pos), padUp) * RADIUS < limit && length(walker.pos) < padR + 3;

  const ray = new THREE.Vector3();
  const aimRay = (): { eye: V3; look: V3 } => {
    const c = input.cursor();
    if (!c) return { eye: eyeOf(walker), look: basis(walker).look };
    ray.set((c.x / Math.max(1, root.clientWidth)) * 2 - 1, 1 - (c.y / Math.max(1, root.clientHeight)) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    return { eye: [camera.position.x, camera.position.y, camera.position.z], look: [ray.x, ray.y, ray.z] };
  };

  const findTarget = (): Target | null => {
    const { up } = basis(walker);
    const { eye, look } = aimRay();
    if (onPadZone(PAD_ZONE)) {
      const text = armed === null ? "Leave the moon" : "Stay on the moon";
      const detail = armed === null ? "Fly back to the website" : `Launching in ${Math.ceil(armed)}`;
      return { kind: "pad", index: 0, action: true, text, detail, distance: 0, at: null };
    }
    const chosen: { t: Target | null } = { t: null };
    const offer = (kind: Kind, index: number, shape: Aimable, near: number, action: string | null, label: string | null, detail: string | null = null) => {
      const a = aimAt(eye, look, shape);
      if (!a) return;
      const sticky = target && target.kind === kind && target.index === index ? 0.06 : 0;
      if (a.miss > sticky) return;
      const acting = !!action && a.distance <= near;
      const text = acting ? action : label;
      if (!text) return;
      if (chosen.t && chosen.t.distance <= a.distance) return;
      chosen.t = { kind, index, action: acting, text, detail: acting ? null : detail, distance: a.distance, at: null };
    };
    const point = (p: V3, radius: number, reach: number): Aimable => ({ a: p, b: p, radius, reach });
    const column = (p: V3, dir: V3, from: number, to: number, radius: number, reach: number): Aimable => ({ a: addScaled(p, dir, from), b: addScaled(p, dir, to), radius, reach });
    const far = (p: V3) => meters(angleBetween(normalize(p), up) * RADIUS);

    rocks.forEach((r, i) => offer("rock", i, point(r.body.pos, r.body.radius + 0.25, 9), 3.4, "Kick the rock", "A rock", "Walk up and kick it"));
    offer("dust", 0, point(world.moundBase, 0.7, 12), 3.0, "Scoop some dust", "A pale mound", "Walk up to it");
    offer("sling", 0, point(slingTop, 1.1, 60), 0, null, "A gold ring", "Stand in it to fly up");
    boulders.forEach((b, i) => offer("boulder", i, point(b.center, b.radius, 9), 0, null, "A boulder", "Jump on top of it"));

    const hatchName = seen.has("hatch") ? "The hatch" : "Something half buried";
    if (hatch.phase === "closed") offer("hatch", 0, column(hatchBase, hatchUp, -0.1, 0.6, 1.3, 70), 4.2, "Turn the wheel", hatchName, far(hatchBase));
    else if (hatch.phase === "open") offer("enter", 0, column(hatchBase, hatchUp, -0.6, 0.3, 1.15, 70), 4.4, "Climb in", "The open hatch", far(hatchBase));
    else offer("hatch", 0, column(hatchBase, hatchUp, -0.1, 0.6, 1.3, 70), 0, null, "The hatch", null);
    if (distance(hatchBase, walker.pos) > 12) offer("beam", 0, column(hatchBase, hatchUp, 2.5, 110, 1.4, 600), 0, null, seen.has("hatch") ? "The hatch" : "A gold beam", far(hatchBase));

    offer("pad", 0, column(padBase, padUp, 0, 6, PAD_ZONE, 400), 0, null, "Launch pad", `Stand on it to leave the moon, ${far(padBase)}`);

    const litCount = lit.filter(Boolean).length;
    towers.forEach((t, i) => offer("tower", i, column(t.base, t.up, 0, t.top - length(t.base), 0.6, 14), 3.8, lit[i] ? "Tap the jug again" : "Tap the jug", "Water jugs", lit[i] ? "Lit" : "Walk up and tap them"));
    offer("sign", 0, point(addScaled(world.signBase, signUp, 1.05), 0.6, 14), 4, "Read the plaque", "A plaque", "Walk up to read it");
    if (distance(world.signBase, walker.pos) > 9) offer("henge", 0, column(world.signBase, signUp, 0, 70, 5.2, 400), 0, null, seen.has("henge") ? "Untitled (Jugs)" : "Something glowing", `${litCount} of 7 lit, ${far(world.signBase)}`);

    if (flagMark) {
      const fu = normalize(flagMark.pos);
      offer("flag", 0, column(flagMark.pos, fu, 0, 2.4, 0.5, 400), 3.2, "Pull up the flag", "Your flag", far(flagMark.pos));
    }
    offer("moonlet", 0, point(moonlet.center, MOONLET.radius + 0.25, 400), 3.2, "Shove the moonlet", "The gold moonlet", "Jump on when it swings low");
    offer("card", 0, point(cardAt, 72, 2000), 0, null, "The website", found.has("pad") ? "The launch pad flies there" : null);

    if (!flagMark && walker.grounded && mode === "play") {
      const hit = groundHit(eye, look, 5.5, surfaceRadius);
      const flat = hit ? angleBetween(normalize(hit), up) * RADIUS : 0;
      const d = hit ? distance(hit, eye) : Infinity;
      const clear = hit && distance(hit, hatchBase) > 2.6 && angleBetween(normalize(hit), padUp) * RADIUS > 2.2 && distance(hit, world.moundBase) > 1.5;
      if (hit && clear && flat > 1.1 && (!chosen.t || chosen.t.distance > d))
        chosen.t = { kind: "plant", index: 0, action: true, text: "Plant the flag here", detail: null, distance: d, at: hit };
    }
    return chosen.t;
  };

  const plantFlag = (aim: V3) => {
    const { up: here, right } = basis(walker);
    const out = Math.max(2.6, angleBetween(normalize(aim), here) * RADIUS);
    const at = surfacePoint(surfacePoint(here, walker.fwd, out / RADIUS), right, 0.9 / RADIUS);
    const up = normalize(at);
    const away = normalize(tangent(sub(at, walker.pos), up));
    flagMark = { pos: scale(up, surfaceRadius(up)), fwd: rotateAround(away, up, 0.5) };
    flagDrop = 0;
    flagWobble = 0;
    flagWobbleVel = reducedMotion ? 0 : 2.5;
    restoreFlag();
    dust.emit(flagMark.pos, up, 22, 1.4, 1.1);
    sound.plant();
    bump(0.25);
    dirty = true;
    complete("flag", "Flag planted. It stays where you leave it");
  };

  const kickRock = (index: number) => {
    const { up } = basis(walker);
    const r = rocks[index];
    const dir = normalize(tangent(sub(r.body.pos, walker.pos), up));
    const aim = normalize(addScaled(dir, walker.fwd, 1));
    const power = 5.5 + Math.random() * 1.5;
    kick(r.body, addScaled(addScaled(scale(aim, power), up, 3.4), tangent(walker.vel, up), 0.5), [(Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10]);
    dust.emit(r.body.pos, normalize(r.body.pos), 12, 1.2, 1);
    sound.kick(power);
    bump(0.2);
    kicks++;
    lastKick = index;
    kicked = { index, from: normalize(r.body.pos), t: 0 };
    complete("kick", "Rock kicked");
  };

  const tapTower = (index: number, strength: number) => {
    const t = towers[index];
    t.wobbleVel += (reducedMotion ? 0.6 : 2.2) * strength;
    const side = normalize(tangent(sub(t.base, walker.pos), t.up));
    const local = v(side).applyQuaternion(t.group.quaternion.clone().invert());
    t.axis.set(local.z, 0, -local.x).normalize();
    t.glow.uniforms.uGlow.value = 1.1;
    sound.jug(t.note);
    see("henge");
    if (lit[index]) return;
    lit[index] = true;
    if (lit.every(Boolean)) {
      later.push({ at: time + 0.5, run: () => sound.tune() });
      complete("jugs", "All seven jugs are lit");
    }
  };

  const act = (t: Target) => {
    const { up, look } = basis(walker);
    switch (t.kind) {
      case "rock":
        return kickRock(t.index);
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
        hud.dismiss("goal-flag");
        return;
      case "tower":
        return tapTower(t.index, 1);
      case "sign":
        hud.toast("Untitled (Jugs), by Addison Goolsbee. Five gallon water jugs. Tap each one.", "plaque");
        return;
      case "moonlet":
        knockMoonlet(moonlet, addScaled(scale(look, 3), up, 0.8));
        sound.knock();
        bump(0.15);
        return;
      case "plant":
        if (t.at) plantFlag(t.at);
        return;
      case "dust":
        sound.plant();
        moundVel = reducedMotion ? 0 : -4;
        if (!pocket.give("moon-dust")) hud.toast("Your pocket already has some.", "dust");
        return;
      case "pad":
        if (armed === null) {
          armed = COUNTDOWN;
          sound.tick();
        } else {
          armed = null;
          sound.cancel();
        }
        return;
    }
  };

  const safeHere = (): Here => ({ ...safe, pitch: walker.pitch, hatch: hatch.phase === "open" || hatch.phase === "swinging" });

  const startFall = () => {
    mode = "falling";
    fallT = 0;
    safe = { pos: scale(rimSpot(2.4), RADIUS), fwd: hatchView.hingeDir, pitch: -0.35, hatch: true };
    sound.whoosh(1.4);
    hud.fade("#000000", 1, reducedMotion ? 250 : 900);
  };

  const startLaunch = () => {
    mode = "launch";
    launchT = 0;
    armed = null;
    launchFrom = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
    sound.boing();
    dust.emit(padBase, padUp, 40, 2.5, 1.5);
    hud.fade("#f3f2ee", 1, reducedMotion ? 300 : 1900);
  };

  const persist = () => {
    storeHere(mode === "falling" ? safe : safeHere());
    if (!dirty) return;
    dirty = false;
    store({ prints: prints.ordered().slice(-SAVED_PRINTS), flag: flagMark, found: [...found], seen: [...seen], best });
  };

  const leave = (path: string) => {
    if (!alive) return;
    persist();
    alive = false;
    o.navigate(path);
  };

  const simulate = (h: number, inp: WalkInput, first: boolean) => {
    const delta = stepMoonlet(moonlet, h);

    if (mode === "play" || mode === "arrive") {
      const control = mode === "play";
      if (walker.grounded && walker.source === SRC.moonlet) walker.pos = addScaled(walker.pos, delta, 1);
      const wi: WalkInput = control
        ? { ...inp, turn: first ? inp.turn : 0, look: first ? inp.look : 0, jumpPressed: first && inp.jumpPressed }
        : { ...idleInput(), jumpHeld: true };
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
      pushOutOfPillar(walker, world.signBase, 0.12, length(world.signBase) + 1.3);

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
        const fromHatch = angleBetween(up, hatchUp) * RADIUS;
        if (mode === "play" && (walker.source === SRC.ground || walker.source === SRC.pad) && fromHatch > COLLAR + 0.6) safe = { ...safe, pos: walker.pos, fwd: walker.fwd };
      }
      riding = walker.grounded && walker.source === SRC.moonlet;
      if (riding) complete("ride", "You're riding the moonlet");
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
    if (kicked) {
      kicked.t += h;
      const body = rocks[kicked.index].body;
      if ((body.asleep && kicked.t > 0.3) || kicked.t > 8) {
        const went = angleBetween(kicked.from, normalize(body.pos)) * RADIUS;
        kicked = null;
        if (went >= 1.5) {
          const record = went > best + 0.5 && best > 0;
          best = Math.max(best, went);
          dirty = true;
          hud.toast(record ? `That one went ${meters(went)}. A new best.` : `That one went ${meters(went)}.`, "kick");
        }
      }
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
        if (mode === "play") complete("hatch", "The hatch is open");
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
    towers.forEach((t, i) => {
      t.wobbleVel += (-t.wobble * 60 - t.wobbleVel * 2.5) * h;
      t.wobble += t.wobbleVel * h;
      const rest = lit[i] ? 0.7 : 0.25;
      t.glow.uniforms.uGlow.value += (rest - t.glow.uniforms.uGlow.value) * (1 - Math.exp(-3 * h));
    });
    dipVel += (-dip * 70 - dipVel * 9) * h;
    dip += dipVel * h;
    moundVel += (-moundSquash * 60 - moundVel * 11) * h;
    moundSquash += moundVel * h;
  };

  const viewQuaternion = () => {
    const b = basis(walker);
    const camUp = cross(b.right, b.look);
    const m = new THREE.Matrix4().makeBasis(v(b.right), v(camUp), v(scale(b.look, -1)));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    return q;
  };

  const intro = {
    pos: v(addScaled(scale(SPAWN, RADIUS + 55), startHeading, -70)),
    target: v(addScaled(scale(SPAWN, RADIUS + 26), startHeading, 30)),
    hold: 0.5,
    swoop: 3.3,
  };
  const lookAt = new THREE.Matrix4();

  const placeCamera = (dt: number, inp: ReturnType<typeof input.read>) => {
    if (mode === "intro") {
      introT += dt * (inp.active || inp.interact || inp.jumpPressed ? 4 : 1);
      const u = Math.min(1, Math.max(0, (introT - intro.hold) / intro.swoop));
      const e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const end = v(eyeOf(walker));
      const r = intro.pos.length() + (end.length() - intro.pos.length()) * e;
      camera.position.copy(intro.pos).normalize().lerp(end.clone().normalize(), e).normalize().multiplyScalar(r);
      const aim = intro.target.clone().lerp(end.clone().add(v(scale(startHeading, 80))), e);
      camera.quaternion.setFromRotationMatrix(lookAt.lookAt(camera.position, aim, v(SPAWN)));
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
      const up = v(padUp);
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

  const shadowMat = (world.shadow.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
  const placeProps = (dt: number, inp: ReturnType<typeof input.read>) => {
    world.moonlet.position.copy(v(moonlet.center));
    const q = new THREE.Quaternion().setFromAxisAngle(v(normalize(moonlet.spin)), length(moonlet.spin) * dt);
    world.moonlet.quaternion.premultiply(q);
    rocks.forEach((r) => {
      r.mesh.position.copy(v(r.body.pos));
      r.mesh.quaternion.set(...r.body.rot);
    });
    world.mound.scale.y = Math.max(0.8, 1 + moundSquash);
    world.sparkles.forEach((s, i) => s.scale.setScalar(reducedMotion ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * 0.8 + i * 2.1)) ** 3));
    hatchView.wheel.rotation.y = -hatch.wheel;
    hatchView.pivot.rotation.z = -hatch.lid;
    const blink = reducedMotion ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * 3.2)) ** 6;
    hatchView.bulb.uniforms.uGlow.value = 0.4 + 1.4 * blink;
    (hatchView.halo.material as THREE.SpriteMaterial).opacity = 0.25 + 0.75 * blink;
    for (const beam of [hatchView.beam, pad.beam, world.beacon]) {
      beam.uniforms.uTime.value = time;
      beam.uniforms.uPulse.value = reducedMotion ? 0 : 1;
    }
    hatchView.beam.uniforms.uStrength.value = hatch.phase === "closed" ? 1 : 0.45;
    world.beacon.uniforms.uStrength.value = found.has("jugs") ? 0.35 : 0.8;
    const pulse = armed === null ? 4 : 14;
    pad.ring.uniforms.uGlow.value = (armed === null ? 0.45 : 0.9) + (reducedMotion ? 0 : 0.25 * Math.sin(time * pulse));
    const padNear = Math.min(1, Math.max(0, (angleBetween(normalize(walker.pos), padUp) * RADIUS - 1) / 1.6));
    pad.spring.scale.setScalar(Math.max(0.001, padNear));
    pad.spring.position.y = reducedMotion ? 0 : Math.abs(Math.sin(time * 2.4)) * 0.25;
    pad.spring.rotation.y = time * (armed === null ? 0.6 : 3);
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
    const halfW = 0.85 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const side = Math.min(0.36, halfW - 0.3);
    const sway = reducedMotion ? 0 : Math.sin(bob * 2 + 0.6) * 0.015 * Math.min(1, speed / 4);
    flag.held.group.position.set(side + heldSway * 0.03, -0.5 + sway - (walker.grounded ? 0 : 0.03), -0.85);
    flag.held.group.rotation.set(0.1, 0.35 + heldSway * 0.2, -0.32 + heldSway * 0.25);
    for (const t of towers) {
      t.group.children.forEach((child, k) => {
        child.rotation.x = t.axis.x * t.wobble * 0.18 * (k + 1);
        child.rotation.z = t.axis.z * t.wobble * 0.18 * (k + 1);
      });
    }
    const below = mode === "play" || mode === "arrive" ? probe(up, length(walker.pos)) : null;
    world.shadow.visible = !!below;
    if (below) {
      const height = length(walker.pos) - below.radius;
      world.shadow.position.copy(v(scale(up, below.radius + 0.03)));
      world.shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v(up));
      world.shadow.scale.setScalar(1 + height * 0.12);
      shadowMat.opacity = Math.max(0, 1 - height / 9);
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

  const fieldOfView = () => {
    const a = camera.aspect;
    const tan = (deg: number) => Math.tan((deg * Math.PI) / 360);
    const vertical = a < 1 ? Math.min(95, (2 * Math.atan(tan(70) / a) * 180) / Math.PI) : Math.min(70, (2 * Math.atan(tan(100) / a) * 180) / Math.PI);
    return vertical + fovKick;
  };

  const place = () => {
    if (distance(walker.pos, hatchBase) < 5) return "hatch";
    if (angleBetween(normalize(walker.pos), padUp) * RADIUS < 3) return "pad";
    if (angleBetween(normalize(walker.pos), signUp) * RADIUS < 9) return "henge";
    if (angleBetween(normalize(walker.pos), SPAWN) * RADIUS < 4) return "landing";
    return "";
  };

  const compass = () => {
    const { up, right, fwd } = basis(walker);
    const marks: CompassMark[] = [];
    const mark = (id: string, label: string, at: V3) => {
      const d = tangent(sub(at, walker.pos), up);
      if (length(d) < 0.5) return;
      const angle = Math.atan2(dot(d, right), dot(d, fwd));
      const x = Math.max(-1, Math.min(1, angle / (Math.PI / 2)));
      marks.push({ id, label, x: Math.round(x * 200) / 200, edge: Math.abs(angle) > Math.PI / 2 ? Math.sign(angle) : 0, meters: Math.round(angleBetween(normalize(at), up) * RADIUS) });
    };
    mark("hatch", seen.has("hatch") ? "Hatch" : "?", hatchBase);
    mark("henge", seen.has("henge") ? "Jugs" : "?", world.signBase);
    mark("pad", seen.has("pad") ? "Launch pad" : "?", padBase);
    if (flagMark) mark("flag", "Your flag", flagMark.pos);
    const key = marks.map((m) => `${m.id}${m.label}${m.x}${m.edge}${m.meters}`).join();
    if (key !== compassKey) {
      compassKey = key;
      hud.compass(marks);
    }
  };

  const goals = () => {
    const list = GOALS.map((id) => ({ id, text: goalText(id), done: found.has(id) }));
    const key = list.map((g) => g.text + g.done).join();
    if (key !== goalsKey) {
      goalsKey = key;
      hud.goals(list);
    }
  };

  const writeStatus = () => {
    const ds = root.dataset;
    const { look } = basis(walker);
    const cursor = input.cursor();
    const s: Record<string, string | number | boolean> = {
      mode,
      grounded: walker.grounded,
      jumps,
      walked: Math.floor(walked),
      hatch: hatch.phase,
      flag: flagMark ? "planted" : "held",
      prints: prints.mesh.count,
      kicks,
      lastKick,
      riding,
      target: target ? `${target.kind}${target.action ? "" : "-label"}:${target.index}` : "",
      armed: armed === null ? "" : Math.ceil(armed),
      place: place(),
      found: [...found].sort().join(" "),
      look: look.map((n) => n.toFixed(2)).join(" "),
      pos: walker.pos.map((n) => n.toFixed(1)).join(" "),
      aim: cursor ? "cursor" : "center",
    };
    ds.ready = "1";
    ds.frame = String(frameCount);
    for (const [k, value] of Object.entries(s)) {
      const str = String(value);
      if (ds[k] !== str) ds[k] = str;
    }
  };

  if (mode === "play") hud.started();
  if (arrival.kind === "vault") complete("hatch", "You climbed out of the hatch");

  let raf = 0;
  let last = performance.now();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    frameCount++;
    const raw = input.read();
    input.suspend(o.blocked());
    const inp = o.blocked() ? { ...raw, ...idleInput(), interact: false, active: false } : raw;
    for (let i = later.length - 1; i >= 0; i--) {
      if (later[i].at > time) continue;
      later[i].run();
      later.splice(i, 1);
    }
    if (mode === "play") {
      const next = findTarget();
      if (next || lostT > 0.3 || !target) {
        target = next;
        lostT = 0;
      } else lostT += dt;
      if (inp.interact && target?.action) {
        act(target);
        target = findTarget();
      }
      if (target?.kind === "beam" || target?.kind === "hatch" || target?.kind === "enter") {
        if (target.distance < 30) see("hatch");
      }
      if (target?.kind === "henge" || target?.kind === "tower" || target?.kind === "sign") see("henge");
      if (target?.kind === "pad") see("pad");
    } else target = null;
    const p: Prompt | null = target ? { text: target.text, detail: target.detail, action: target.action } : null;
    const key = p ? `${p.text}|${p.detail}|${p.action}` : "";
    if (key !== shown) {
      shown = key;
      hud.prompt(p);
    }
    input.reticle(mode === "play" && !o.blocked() && !input.cursor(), !!target?.action);

    const steps = Math.max(1, Math.ceil(dt / FIXED - 1e-6));
    for (let i = 0; i < steps; i++) simulate(dt / steps, inp, i === 0);

    if (mode === "play") {
      const at = place();
      if (at === "henge") {
        see("henge");
        once("henge", "The far side. Someone left an installation here.");
      }
      if (at === "hatch") {
        see("hatch");
        once("hatch", "A hatch, half buried. The wheel looks loose.");
      }
      if (hop.watch(walker, dt)) {
        mode = "sky";
        compassKey = "";
        hud.sky(true);
      }
      if (onPadZone(PAD_ZONE)) {
        see("pad");
        complete("pad", "A launch pad, aimed at the website");
      }
      if (armed !== null) {
        const before = Math.ceil(armed);
        armed -= dt;
        if (!onPadZone(PAD_LEAVE)) {
          armed = null;
          sound.cancel();
          hud.toast("Launch called off. Stand on the pad to try again.", "pad");
        } else if (armed <= 0) startLaunch();
        else if (Math.ceil(armed) !== before) sound.tick();
      }
    }

    if (mode === "sky") hop.frame(dt, { x: inp.moveX, z: inp.moveY, run: inp.sprint, jump: inp.jumpHeld || inp.jumpPressed });
    else {
      hop.frame(dt, { x: 0, z: 0, run: false, jump: false });
      placeCamera(dt, inp);
    }
    camera.fov = fieldOfView() + (mode === "sky" ? hop.fovKick : 0);
    camera.updateProjectionMatrix();
    placeProps(dt, inp);
    const pixel = renderer.getPixelRatio();
    sky.update(time, camera, pixel);
    dust.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    renderer.render(scene, camera);
    if (mode === "play") compass();
    const c = input.cursor();
    const ck = c ? `${Math.round(c.x)},${Math.round(c.y)}` : "";
    if (ck !== cursorKey) {
      cursorKey = ck;
      hud.aim(c);
    }
    goals();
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
    dispose() {
      if (alive) persist();
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", persist);
      ro.disconnect();
      hop.dispose();
      input.dispose();
      dust.dispose();
      prints.dispose();
      disposeScene(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
