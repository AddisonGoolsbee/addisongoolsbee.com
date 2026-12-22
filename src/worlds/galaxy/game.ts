import { Frustum, Group, Matrix4, PerspectiveCamera, Quaternion, Scene, Sphere, Vector2, Vector3, type InstancedMesh, type Object3D } from "three";
import type { Handoff } from "../../engine/handoff";
import { CharacterController, Grabber, Moves, World, frameQuaternion, solveLaunch, type Body, type MoveInput } from "../../engine/physics3d";
import { absolute, frameOf, relative, type EdgeId, type Pose, type Relative, type V3 } from "../../engine/portals";
import type { Interact } from "../../engine/interact";
import type { Cold, Entry, Place, PlaceContext } from "../../engine/realm";
import { disposeTree, moonlight } from "../../engine/style";
import { createAvatar } from "./avatar";
import { growBackdrop } from "./backdrop";
import { ARRIVALS, EXITS, arrivalLegs, endOf, hops, routed, type Exit, type Hop } from "./exits";
import { awardTrophy } from "../../trophies";
import { createHook } from "./hook";
import { createKit } from "./kit/art";
import { jumpPulse } from "./kit/cues-jump";
import { buildRuntime } from "./kit/runtime";
import type { Beacon } from "./kit/types";
import { MOON, WICK } from "./layout";
import { PLANETS } from "./planets";
import { hiddenPlanets } from "./hidden";
import { along, pitchAt, turnAt, type Leg } from "./ride";
import { RIG, createRig } from "./rig";
import { load, loadHere, store, storeHere } from "./save";
import { growSights } from "./sights";
import { createSound } from "./sound";
import { createArcView, createThrowAim } from "./throw";

export const PLAYER = { speed: 5.6, sprint: 1.5, jump: 7.8, air: 0.42 };

const LAND_TIME = 1.8;
const BLEND = 1.2;
const PITCH: [number, number] = [-1.2, 1.0];
const LANDED = -0.25;
const SPECK = 4;
const SPECK_WINDOWED = 8;
// Flight seconds left when the arrival line fades, so it is gone before the landing sweeps the lighthouse across the screen.
const TITLE_OUT = 1.2;

export interface Hud {
  root: HTMLElement;
  fade(color: string, opacity: number, ms: number): void;
  started(): void;
  title(on: boolean): void;
  lit(n: number, total: number, name: string): void;
  glints(n: number): void;
  handoff(route: string, h: Handoff): void;
}

export type Mode = "arrive" | "play" | "leave";

const blank = (): MoveInput => ({ x: 0, z: 0, run: false, jump: false, crouch: false });
const v3 = (p: V3) => new Vector3(p[0], p[1], p[2]);
const arr = (p: Vector3): V3 => [p.x, p.y, p.z];
const exitOf = new Map(EXITS.map((x) => [`wick-${x.id}`, x]));
const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

export function* buildGalaxy(ctx: PlaceContext, cold: Cold | null): Generator<unknown, Place> {
  const { camera, look, controls, touch, interact, reduced } = ctx;
  const sound = createSound();
  ctx.own(() => sound.dispose());
  let hud: Hud | null = null;
  let alive = true;
  const scene = new Scene();
  const aim = new PerspectiveCamera(62, 1, 0.05, 50);
  const kit = createKit();
  yield;
  const backdrop = yield* growBackdrop(kit);
  scene.add(backdrop.group);
  yield;
  const sights = yield* growSights(kit, innerWidth < innerHeight ? "tall" : "wide");
  scene.add(sights.group);
  sights.fonts(() => alive);
  yield;
  moonlight(scene, { sun: 2.1, sky: 1.2 });
  yield;

  const saved = load();
  const lit = new Set(saved.lit);
  const glints = new Set(saved.glints);
  const pieces = new Set(saved.pieces);
  let dirty = false;

  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: WICK.center.clone().add(new Vector3(0, WICK.radius, 0)), ...PLAYER });
  const moves = new Moves(character);
  const grabber = new Grabber(world, character.body);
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
  ctx.own(() => crouch.remove());

  const aimDir = new Vector3();
  const head = new Vector3();
  const aimWith = () => aimDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const grab = (body: Body) => {
    if (grabber.held) return;
    if (grabber.grab(body, body.position.clone(), head)) sound.click();
  };
  const targets = Object.create(interact, { register: { value: ctx.register } }) as Interact;

  const planets = new Group();
  scene.add(planets);
  const pieceListeners = new Set<(id: string) => void>();
  const frustum = new Frustum();
  const view = new Matrix4();
  const sees = (p: Vector3) => {
    camera.updateMatrixWorld();
    return frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).containsPoint(p);
  };
  const events: string[] = [];
  const note = (e: string) => {
    sound.cue(e);
    events.push(e);
    if (events.length > 60) events.shift();
  };
  let mode: Mode = "play";
  let deaths = 0;
  const flown: string[] = [];
  let arrival: (Relative & { edge: EdgeId; wick: number }) | null = null;
  const runtime = yield* buildRuntime({
    world,
    scene: planets,
    kit,
    reduced,
    character,
    moves,
    interact: targets,
    look,
    planets: [...PLANETS, ...hiddenPlanets(grabber)],
    lit,
    glints,
    pieces,
    sees,
    grab,
    reaches: (body) => grabber.reaches(body, head),
    onPiece: (p) => {
      dirty = true;
      sound.lit();
      note(`piece:${p.id}`);
      for (const fn of pieceListeners) fn(p.id);
    },
    onLit: (b: Beacon) => {
      dirty = true;
      sound.lit();
      hud?.lit(lit.size, runtime.beacons.length, b.name);
      note(`lit:${b.id}`);
      if (lit.size >= runtime.beacons.length) awardTrophy("every-beacon");
    },
    onGlint: () => {
      dirty = true;
      sound.glint(runtime.t);
      hud?.glints(glints.size);
      note("glint");
    },
    onPetal: (_b, open) => sound.petal(open),
    onCue: jumpPulse(touch.actions.querySelector<HTMLElement>("[data-testid=touch-jump]")!, reduced),
    onNote: note,
    onFly: (b) => {
      sound.bloom();
      note(`fly:${b.id}`);
      flown.push(b.id);
      if (flown.length > 20) flown.shift();
      const found = exitOf.get(b.id);
      const exit = found && routed(found);
      if (exit && (exit.edge !== "moon-pad" || ctx.ready("moon"))) depart(exit);
    },
    onDie: (reason) => {
      deaths++;
      sound.die();
      note(`died:${reason}`);
      hud?.fade("#05070f", 0.85, 160);
      later(0.34, () => hud?.fade("#05070f", 0, 280));
    },
  });

  const avatar = createAvatar(kit, character, moves, reduced);
  avatar.root.traverse((o) => (o.raycast = () => undefined));
  scene.add(avatar.root);
  const rig = createRig(camera, character, world, look);
  const throwAim = createThrowAim(world, character, grabber, runtime.throwTargets);
  const arcView = createArcView();
  scene.add(arcView.group);
  yield;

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
  let titled = false;
  let pending: { route: string; handoff: Handoff } | null = null;
  let hand: { edge: EdgeId; pose: () => Pose } | null = null;
  let homing: number | null = null;
  let shrink: number | null = null;
  let pin: Vector3 | null = null;
  let tail = 0;
  let ride: { leg: Leg; t: number; finish: () => void } | null = null;
  let blend = -1;

  const persist = () => {
    storeHere(runtime.last);
    if (!dirty) return;
    dirty = false;
    store({ lit: [...lit], glints: [...glints], seen: saved.seen, pieces: [...pieces] });
  };

  const turn = new Quaternion();
  const at = new Vector3();
  const next = new Vector3();
  const offRide = world.onStep((h) => {
    if (!ride) return;
    const { leg } = ride;
    if (ride.t >= leg.time) {
      const finish = ride.finish;
      ride = null;
      runtime.ride(null);
      finish();
      return;
    }
    const s = ride.t / leg.time;
    ride.t = Math.min(leg.time, ride.t + h);
    turnAt(leg, s, turn);
    character.up.set(0, 1, 0).applyQuaternion(turn);
    character.forward.set(0, 0, -1).applyQuaternion(turn);
    look.set(0, pitchAt(leg, s));
    character.body.position.copy(along(leg, s, at));
    character.body.velocity.copy(along(leg, ride.t / leg.time, next)).sub(at).divideScalar(h);
  });
  const cut = () => {
    ride = null;
    tail = 0;
    homing = null;
    shrink = null;
    blend = -1;
    hand = null;
    pin = null;
    runtime.park(false);
    look.pitchRange = [...PITCH];
    mode = "play";
  };
  const start = (leg: Leg, finish: () => void, after = 0) => {
    tail = after;
    ride = { leg, t: 0, finish };
    runtime.ride(cut);
    character.launch(leg.v0, leg.time / 0.85 + 0.5);
  };

  const eyeAt = new Vector3();
  const lift = new Vector3();
  const pose = (velocity: V3): Pose => {
    const p = look.pitch;
    const view = character.heading(new Vector3()).multiplyScalar(Math.cos(p)).addScaledVector(character.up, Math.sin(p));
    return { position: arr(character.feet), look: arr(view), velocity };
  };
  const seen = (): Pose => {
    const feet = camera.position.clone().sub(lift.copy(character.eye(1, eyeAt)).sub(character.feet));
    return { position: arr(feet), look: arr(camera.getWorldDirection(new Vector3())), velocity: arr(character.body.velocity) };
  };
  const small = (s: number, out: Vector3) => {
    const height = lift.copy(character.eye(1, out)).sub(character.feet).dot(character.up);
    return out.copy(eyeAt).addScaledVector(character.up, -(1 - s) * height);
  };
  const hold = (x: Exit) => {
    const velocity = endOf(x).velocity;
    pin = character.body.position.clone();
    runtime.park(true);
    hand = { edge: x.edge, pose: () => ({ position: arr(camera.position), look: arr(camera.getWorldDirection(new Vector3())), velocity }) };
  };

  const depart = (x: Exit) => {
    mode = "leave";
    const frame = frameOf(x.edge, "galaxy");
    const moon = x.edge === "moon-pad";
    const dock = x.edge === "station-dock";
    const end = endOf(x);
    const up = v3(frame.up);
    const ahead = v3(end.look).projectOnPlane(up).normalize();
    if (reduced) {
      if (moon) hand = { edge: x.edge, pose: () => end };
      else if (dock) {
        character.forward.copy(ahead);
        character.teleport(v3(end.position), up);
        look.set(0, x.end.pitch);
        homing = frame.scale!;
        hold(x);
      } else pending = { route: x.route, handoff: { edge: x.edge, ...x.end } };
      return;
    }
    const facing = frameQuaternion(up, ahead);
    if (moon || dock) homing = frame.scale ?? 1;
    const fly = (path: Hop[], from: Vector3, v0: Vector3, turn: Quaternion, pitch: number) => {
      const [hop, ...rest] = path;
      const leg: Leg = { from, v0, to: hop.to, v1: hop.v, time: hop.time, turn: [turn, facing], pitch: [pitch, x.end.pitch] };
      start(
        leg,
        () => {
          if (rest.length) fly(rest, hop.to.clone(), hop.v.clone(), facing, x.end.pitch);
          else if (moon) hand = { edge: x.edge, pose: seen };
          else if (dock) hold(x);
          else pending = { route: x.route, handoff: { edge: x.edge, ...relative(frame, pose(end.velocity)) } };
        },
        rest.reduce((t, h) => t + h.time, 0),
      );
    };
    fly(hops(x, character.ride), character.body.position.clone(), character.body.velocity.clone(), frameQuaternion(character.up, character.heading()), look.pitch);
  };

  const arrive = (h: Handoff, spot: string) => {
    const frame = frameOf(h.edge, "galaxy");
    const from = absolute(frame, h);
    const up = v3(frame.up);
    const ahead = v3(absolute(frame, { ...h, pitch: 0 }).look);
    const landing = runtime.spotOf(spot);
    mode = "arrive";
    titled = h.edge === "moon-pad";
    character.forward.copy(ahead);
    character.teleport(v3(from.position), up);
    look.pitchRange = [Math.min(PITCH[0], h.pitch), Math.max(PITCH[1], h.pitch)];
    look.set(0, h.pitch);
    if (reduced) {
      look.pitchRange = [...PITCH];
      runtime.land(landing);
      mode = "play";
      return;
    }
    const target = landing.at.clone().addScaledVector(landing.up, character.ride - 0.25);
    const legs = arrivalLegs(h.edge, character.ride, character.body.position.clone(), v3(from.velocity), frameQuaternion(up, ahead), look.pitch, landing, (approach) => solveLaunch(world.zones, approach, target, LAND_TIME, world.fixed));
    const fly = (i: number) => {
      if (shrink !== null && i === legs.length - 1) blend = 0;
      start(legs[i], () => {
        if (i + 1 < legs.length) return fly(i + 1);
        look.pitchRange = [...PITCH];
        runtime.fly({ id: `${h.edge}-arrive`, planet: "space", pad: { at: legs[i].to, up: landing.up.clone() }, to: spot, time: LAND_TIME, need: 0, tint: "moon" }, character.body.position.clone());
      });
    };
    fly(0);
    const feet = character.feet;
    arrival = { edge: h.edge, wick: feet.distanceTo(WICK.center), ...relative(frame, { position: arr(feet), look: from.look, velocity: arr(character.body.velocity) }) };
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
      return;
    }
    mode = "arrive";
    titled = true;
    runtime.fly({ id: "moon-arrive", planet: "space", pad: { at: from, up: new Vector3(0, 1, 0) }, to: "wick", time: 2.8, need: 0, tint: "moon" }, from);
  };

  const input = blank();
  const simulate = (dt: number, given: MoveInput | null) => {
    if (!alive) return;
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
    if (grabber.held) grabber.aim(head, aimWith());
    world.step(dt);
    if (pin) {
      character.body.position.copy(pin);
      character.body.previous.position.copy(pin);
      character.body.velocity.set(0, 0, 0);
    }
    world.sync();
    const flight = runtime.flying;
    if (titled && mode === "arrive" && flight && flight.left < TITLE_OUT) {
      titled = false;
      hud?.title(false);
    }
    if (mode === "arrive" && !runtime.flying && character.grounded) {
      mode = "play";
      hud?.started();
    }
  };

  const eyeView = new Quaternion();
  const from = new Vector3();
  const centre = new Vector3();
  const throwing = () => !!grabber.held && mode === "play" && !runtime.flying && !ride && !runtime.dying;
  const place = (dt: number, snap = false) => {
    const portrait = camera.aspect < 1;
    const flying = !!runtime.flying || !!ride || mode === "arrive";
    rig.update(dt, { alpha: world.alpha, fov: portrait ? 78 : 62, flying, sprinting: character.sprinting, reduced, snap, shoulder: throwing(), watch: mode === "play" && !flying && !runtime.dying ? runtime.watch : null });
    character.eye(world.alpha, eyeAt);
    if (blend >= 0) {
      blend += dt;
      camera.position.lerpVectors(shrink === null ? eyeAt : small(shrink, from), camera.position, smooth(blend / BLEND));
      if (blend >= BLEND) {
        blend = -1;
        shrink = null;
      }
    } else if (shrink !== null) camera.position.copy(small(shrink, from));
    if (homing !== null && (hand || ride)) {
      const left = ride ? ride.leg.time - ride.t + tail : 0;
      const e = smooth(1 - left / BLEND);
      camera.position.lerp(small(homing, from), e);
      camera.quaternion.slerp(character.view(look.pitch, eyeView), e);
    }
    camera.updateMatrixWorld();
    rig.sight(camera.position, aimWith(), eyeAt, aim.position, head);
    aim.quaternion.copy(camera.quaternion);
    aim.fov = camera.fov;
    aim.aspect = camera.aspect;
    aim.updateProjectionMatrix();
    aim.updateMatrixWorld();
    throwAim.plan(throwing(), camera.position, aimWith(), aim.position, head, character.up);
    arcView.show(throwAim);
    avatar.update(dt, world.alpha, throwing() ? aimWith() : null);
    avatar.root.visible = camera.position.distanceTo(eyeAt) > (blend >= 0 || homing !== null || shrink !== null ? 2 : RIG.hide);
    avatar.fade(dt, camera.position, [centre.copy(camera.position).addScaledVector(aimWith(), aim.far), interact.point], runtime.ghost);
    runtime.frame(dt, camera.position);
    sights.update(runtime.t, reduced);
  };

  let paused = false;
  const hook = createHook({
    root: () => hud?.root ?? null,
    canvas: ctx.renderer.domElement,
    events,
    world,
    character,
    moves,
    runtime,
    look,
    camera,
    scene,
    grabber,
    get mode() {
      return mode;
    },
    get throwLock() {
      return !!throwAim.locked;
    },
    get gnome() {
      return avatar.opacity;
    },
    get deaths() {
      return deaths;
    },
    get arrival() {
      return arrival;
    },
    flown,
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
    start: (planet) => {
      ride = null;
      runtime.ride(null);
      mode = "play";
      runtime.last = planet;
      runtime.clearCheckpoints();
      runtime.resetPlanet(planet);
      runtime.land(runtime.spotOf(planet));
      look.pitchRange = [...PITCH];
      look.set(0, LANDED);
      throwAim.reset();
      place(1 / 60, true);
      hud?.started();
    },
    onPiece: (fn) => {
      pieceListeners.add(fn);
      return () => pieceListeners.delete(fn);
    },
    clear: () => {
      lit.clear();
      glints.clear();
      pieces.clear();
      runtime.clearPieces();
      dirty = true;
    },
  });

  ctx.listen("keydown", (e) => {
    if (e.code === "KeyQ" && !e.repeat && grabber.held) grabber.release();
  });
  ctx.listen("pagehide", persist);

  const enter = (entry: Entry) => {
    runtime.sky(false);
    for (const s of specks) s.o.layers.set(0);
    scene.matrixWorldAutoUpdate = true;
    look.pitchRange = [...PITCH];
    touch.actions.prepend(crouch);
    hook.install();
    if (entry.kind === "cross") {
      rig.match(camera.fov);
      const scale = frameOf(entry.h.edge, "galaxy").scale;
      shrink = scale && !reduced ? scale : null;
      arrive(entry.h, ARRIVALS[entry.h.edge]!);
      blend = reduced || shrink !== null ? -1 : 0;
    } else {
      const h = cold?.handoff;
      const spot = h && ARRIVALS[h.edge];
      const here = h ? null : loadHere();
      if (h && spot) arrive(h, spot);
      else if (here && runtime.planets.has(here)) {
        runtime.last = here;
        runtime.land(runtime.spotOf(here));
        look.set(0, LANDED);
        mode = "play";
      } else arriveFromMoon();
    }
    place(0, true);
    if (hud && titled && mode === "arrive") hud.title(true);
    if (hud && mode === "play") hud.started();
  };

  const settle = () => {
    runtime.land(runtime.spotOf("wick"));
    mode = "play";
    place(0, true);
    avatar.root.visible = false;
  };
  settle();

  const specks: { o: Object3D; at: Vector3; r: number }[] = [];
  let sized = false;
  const ball = new Sphere();
  const size = () => {
    sized = true;
    specks.length = 0;
    scene.updateMatrixWorld(true);
    scene.matrixWorldAutoUpdate = false;
    scene.traverse((o) => {
      const m = o as InstancedMesh;
      if (!m.geometry) return;
      if (m.isInstancedMesh) {
        if (!m.boundingSphere) m.computeBoundingSphere();
        ball.copy(m.boundingSphere!);
      } else {
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        ball.copy(m.geometry.boundingSphere!);
      }
      ball.applyMatrix4(m.matrixWorld);
      specks.push({ o, at: ball.center.clone(), r: ball.radius });
    });
  };
  const cull = () => {
    if (!sized) size();
    const px = ctx.renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const speck = ctx.windowed() ? SPECK_WINDOWED : SPECK;
    for (const s of specks) s.o.layers.set((2 * s.r * px) / Math.max(1e-3, camera.position.distanceTo(s.at)) < speck ? 1 : 0);
  };

  let saveT = 0;
  const scratch = new Vector3();
  return {
    scene,
    clear: "#05070f",
    aim,
    feet: () => character.feet,
    sight(ray) {
      ray.origin.copy(camera.position);
      return Math.max(0, scratch.subVectors(eyeAt, camera.position).dot(ray.direction));
    },
    offer() {
      const bump = grabber.held ? null : runtime.bumped();
      if (!bump) return null;
      scratch.copy(bump.body.position).project(camera);
      return { id: bump.id, screen: new Vector2(scratch.x, scratch.y) };
    },
    intercept(source) {
      if (!grabber.held) return false;
      if (source !== "key") throwAim.fire();
      return true;
    },
    enter,
    leave() {
      persist();
      grabber.release();
      throwAim.reset();
      arcView.hide();
      crouch.remove();
      hook.dispose();
      runtime.away();
      avatar.root.visible = false;
      ride = null;
      runtime.ride(null);
      homing = null;
      shrink = null;
      pin = null;
      runtime.park(false);
      hand = null;
      blend = -1;
      sized = false;
    },
    frame(dt) {
      if (!paused) {
        simulate(dt, null);
        place(dt);
      }
      if (hand && alive) {
        if (ctx.cross(hand.edge, hand.pose(), "ride")) return;
      }
      hook.write();
      saveT += dt;
      if (saveT > 4) {
        saveT = 0;
        persist();
      }
    },
    idle(dt) {
      runtime.sky(true);
      clock += dt;
      sights.update(clock, reduced);
      sights.group.updateMatrixWorld(true);
      cull();
    },
    neighbour(id, ready) {
      if (id === "station") sights.perigee.visible = !ready;
      if (id !== "moon") return;
      for (const o of backdrop.moon) o.visible = !ready;
      sights.card.visible = !ready;
    },
    attach(h) {
      hud = h as Hud | null;
      if (!hud) return;
      hud.lit(lit.size, runtime.beacons.length, "");
      hud.glints(glints.size);
      if (!ctx.current()) return;
      if (titled && mode === "arrive") hud.title(true);
      if (mode === "play") hud.started();
    },
    after() {
      if (!pending || !alive || !hud) return;
      persist();
      alive = false;
      hud.handoff(pending.route, pending.handoff);
    },
    pause(hidden) {
      if (hidden) persist();
    },
    dispose() {
      if (alive) persist();
      alive = false;
      hook.dispose();
      offRide();
      offMoves();
      runtime.dispose();
      avatar.dispose();
      arcView.dispose();
      grabber.release();
      moves.dispose();
      character.dispose();
      world.clear();
      disposeTree(scene);
      kit.dispose();
    },
  };
}
