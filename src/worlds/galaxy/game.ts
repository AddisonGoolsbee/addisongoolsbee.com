import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { CharacterController, Grabber, Moves, World, type Body, type MoveInput } from "../../engine/physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../../engine/look";
import { createInteract } from "../../engine/interact";
import { createRenderer, disposeShared, disposeTree, fit, moonlight } from "../../engine/style";
import { carryPocket } from "../../pocket/hand";
import { createAvatar } from "./avatar";
import { createBackdrop } from "./backdrop";
import { createHook } from "./hook";
import { createKit } from "./kit/art";
import { createRuntime } from "./kit/runtime";
import type { Beacon } from "./kit/types";
import { MOON, WICK } from "./layout";
import { PLANETS } from "./planets";
import { createRig } from "./rig";
import { load, loadHere, store, storeHere } from "./save";
import type { Sound } from "./sound";

export const PLAYER = { speed: 5.6, sprint: 1.5, jump: 7.8, air: 0.42 };

export type Arrival = "moon" | "resume";

export interface Hud {
  fade(color: string, opacity: number, ms: number): void;
  started(): void;
  lit(n: number, total: number, name: string): void;
  glints(n: number): void;
}

export interface GalaxyOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  arrival: Arrival;
  sound: Sound;
  hud: Hud;
  navigate(path: string): void;
}

export type Mode = "arrive" | "play" | "leave";

const blank = (): MoveInput => ({ x: 0, z: 0, run: false, jump: false, crouch: false });

export function startGalaxy(o: GalaxyOptions) {
  const { root, canvas, reducedMotion: reduced, sound, hud } = o;
  const renderer = createRenderer(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(62, 1, 0.05, 1400);
  const aim = new PerspectiveCamera(62, 1, 0.05, 50);
  scene.add(camera);
  const kit = createKit();
  const backdrop = createBackdrop(kit);
  scene.add(backdrop.group);
  moonlight(scene, { sun: 2.1, sky: 1.2 });

  const saved = load();
  const lit = new Set(saved.lit);
  const glints = new Set(saved.glints);
  let dirty = false;

  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: WICK.center.clone().add(new Vector3(0, WICK.radius, 0)), ...PLAYER });
  const moves = new Moves(character);
  const grabber = new Grabber(world, character.body);
  const look = new Look({ pitchRange: [-1.2, 1.0], pitch: -0.25 });
  const controls = new Controls();
  const touch = createTouchControls(root, controls);
  const crouch = document.createElement("button");
  crouch.type = "button";
  crouch.dataset.testid = "touch-crouch";
  crouch.setAttribute("aria-label", "Crouch");
  crouch.className = "press pointer-events-auto w-14 h-14 rounded-full bg-night/80 text-starlight ring-2 ring-starlight/30 flex items-center justify-center";
  crouch.innerHTML = '<svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const crouchOn = (on: boolean) => (e: Event) => {
    e.stopPropagation();
    controls.press("KeyC", on);
  };
  crouch.addEventListener("pointerdown", crouchOn(true));
  crouch.addEventListener("pointerup", crouchOn(false));
  crouch.addEventListener("pointercancel", crouchOn(false));
  crouch.addEventListener("pointerleave", crouchOn(false));
  touch.actions.prepend(crouch);
  const binding = bindLook(canvas, look, { controls, claim: touch.claim });
  const hand = carryPocket(scene, camera);

  const aimDir = new Vector3();
  const aimWith = () => aimDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const grab = (body: Body) => {
    if (grabber.held) return;
    if (grabber.grab(body, body.position.clone(), aim.position)) sound.click();
  };
  const interact = createInteract({
    root,
    surface: canvas,
    camera: aim,
    look,
    intercept: (source) => {
      if (!grabber.held) return false;
      if (source !== "key") grabber.throw(aimWith().clone(), character.up);
      return true;
    },
  });

  const planets = new Group();
  scene.add(planets);
  const events: string[] = [];
  const note = (e: string) => {
    events.push(e);
    if (events.length > 60) events.shift();
  };
  let mode: Mode = "arrive";
  let deaths = 0;
  const runtime = createRuntime({
    world,
    scene: planets,
    kit,
    reduced,
    character,
    moves,
    interact,
    look,
    planets: PLANETS,
    lit,
    glints,
    grab,
    onLit: (b: Beacon) => {
      dirty = true;
      sound.lit();
      hud.lit(lit.size, runtime.beacons.length, b.name);
      note(`lit:${b.id}`);
    },
    onGlint: () => {
      dirty = true;
      sound.glint(runtime.t);
      hud.glints(glints.size);
      note("glint");
    },
    onPetal: (_b, open) => sound.petal(open),
    onFly: (b) => {
      sound.bloom();
      note(`fly:${b.id}`);
      if (b.leave) {
        mode = "leave";
        leaveAt = runtime.t + (reduced ? 0.3 : 1.5);
        hud.fade("#05070f", 1, reduced ? 250 : 1400);
      }
    },
    onDie: (reason) => {
      deaths++;
      sound.die();
      note(`died:${reason}`);
      hud.fade("#05070f", 0.85, 160);
      later(0.34, () => hud.fade("#05070f", 0, 280));
    },
  });

  const avatar = createAvatar(kit, character, moves, reduced);
  scene.add(avatar.root);
  const rig = createRig(camera, character, world, look);
  hud.lit(lit.size, runtime.beacons.length, "");
  hud.glints(glints.size);

  const offMoves = moves.on((e) => {
    note(e.kind);
    if (e.kind === "jump") sound.jump();
    else if (e.kind === "long") sound.long();
    else if (e.kind === "high") sound.high();
    else if (e.kind === "spin") sound.spin();
    else if (e.kind === "pound") sound.pound();
    else if (e.kind === "slam") sound.slam(1);
    else if (e.kind === "kick") sound.kick();
    else if (e.kind === "boost") sound.bounce();
    else if (e.kind === "land") sound.land(e.speed);
  });

  const timers: { at: number; run: () => void }[] = [];
  let clock = 0;
  const later = (s: number, run: () => void) => timers.push({ at: clock + s, run });
  let leaveAt = Infinity;
  let alive = true;

  const persist = () => {
    storeHere(runtime.last);
    if (!dirty) return;
    dirty = false;
    store({ lit: [...lit], glints: [...glints], seen: saved.seen });
  };

  const leave = (path: string) => {
    if (!alive) return;
    persist();
    alive = false;
    o.navigate(path);
  };

  const toMoon = MOON.center.clone().sub(WICK.center).normalize();
  const arriveFromMoon = () => {
    const to = runtime.spotOf("wick");
    const from = WICK.center.clone().addScaledVector(toMoon, 38).addScaledVector(new Vector3(0, 1, 0), 6);
    character.forward.copy(to.at.clone().sub(from)).projectOnPlane(character.up).normalize();
    character.teleport(from, new Vector3(0, 1, 0));
    look.set(0, -0.35);
    if (reduced) {
      runtime.land(to);
      mode = "play";
      hud.started();
      return;
    }
    runtime.fly({ id: "moon-arrive", planet: "space", pad: { at: from, up: new Vector3(0, 1, 0) }, to: "wick", time: 2.8, need: 0, tint: "moon" }, from);
  };
  const here = o.arrival === "resume" ? loadHere() : null;
  if (here && runtime.planets.has(here)) {
    runtime.last = here;
    runtime.land(runtime.spotOf(here));
    mode = "play";
  } else arriveFromMoon();

  const input = blank();
  const simulate = (dt: number, given: MoveInput | null) => {
    clock += dt;
    for (let i = timers.length - 1; i >= 0; i--) {
      if (timers[i].at > clock) continue;
      const run = timers[i].run;
      timers.splice(i, 1);
      run();
    }
    const live = mode === "play" && !runtime.dying;
    if (given) Object.assign(input, given);
    else if (live) controls.read(input);
    else {
      controls.read(input);
      Object.assign(input, blank());
    }
    if (!live) Object.assign(input, blank());
    character.input = { ...input };
    moves.input(input);
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    if (grabber.held) grabber.aim(aim.position, aimWith());
    world.step(dt);
    world.sync();
    if (mode === "arrive" && !runtime.flying && character.grounded) {
      mode = "play";
      hud.started();
    }
    if (mode === "leave" && runtime.t >= leaveAt) leave("/moon?from=galaxy");
  };

  const place = (dt: number, snap = false) => {
    const portrait = camera.aspect < 1;
    rig.update(dt, { alpha: world.alpha, fov: portrait ? 78 : 62, flying: !!runtime.flying || mode === "arrive", sprinting: character.sprinting, reduced, snap });
    aim.position.copy(camera.position).addScaledVector(aimWith(), Math.max(0, rig.distance - 0.4));
    aim.quaternion.copy(camera.quaternion);
    aim.fov = camera.fov;
    aim.aspect = camera.aspect;
    aim.updateProjectionMatrix();
    aim.updateMatrixWorld();
    avatar.update(dt, world.alpha);
    avatar.root.visible = rig.distance > 1.1;
    runtime.frame(dt, camera.position);
    interact.update();
    hand.update(dt);
  };

  const resize = () => fit(renderer, camera, root, 62);
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();
  place(0, true);

  let paused = false;
  const render = () => renderer.render(scene, camera);
  let raf = 0;
  let last = performance.now();
  let saveT = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    binding.suspend(mode === "leave");
    if (!paused) {
      simulate(dt, null);
      place(dt);
    }
    render();
    hook.write();
    saveT += dt;
    if (saveT > 4) {
      saveT = 0;
      persist();
    }
  };

  const hook = createHook({
    root,
    events,
    world,
    character,
    moves,
    runtime,
    look,
    camera,
    grabber,
    get mode() {
      return mode;
    },
    get deaths() {
      return deaths;
    },
    lit,
    glints,
    pause: (on) => {
      paused = on;
      controls.clear();
    },
    simulate: (dt, i) => {
      simulate(dt, i);
      place(dt);
    },
    render,
    start: (planet) => {
      mode = "play";
      runtime.last = planet;
      runtime.clearCheckpoints();
      runtime.resetPlanet(planet);
      runtime.land(runtime.spotOf(planet));
      place(1 / 60, true);
      hud.started();
    },
    clear: () => {
      lit.clear();
      glints.clear();
      dirty = true;
    },
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.code === "KeyQ" && !e.repeat && grabber.held) grabber.release();
  };
  window.addEventListener("keydown", onKey);

  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (document.hidden) {
      persist();
      return;
    }
    last = performance.now();
    raf = requestAnimationFrame(loop);
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", persist);
  onVisibility();
  if (mode === "play") hud.started();

  return {
    dispose() {
      if (alive) persist();
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", persist);
      window.removeEventListener("keydown", onKey);
      ro.disconnect();
      hook.dispose();
      offMoves();
      runtime.dispose();
      avatar.dispose();
      interact.dispose();
      hand.dispose();
      grabber.release();
      moves.dispose();
      character.dispose();
      binding.dispose();
      touch.dispose();
      world.clear();
      disposeTree(scene);
      kit.dispose();
      disposeShared();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
