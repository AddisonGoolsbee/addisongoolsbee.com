import * as THREE from "three";
import { CharacterController, Grabber, type Body, type HoldPose } from "../../engine/physics3d";
import type { Source } from "../../engine/interact";
import type { Cold, Entry, Place, PlaceContext } from "../../engine/realm";
import { REACH } from "../../engine/reach";
import { moonlight } from "../../engine/style";
import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/message";
import { HATCH_SPEC, closeHatch, createHatch, isPassable, springBack, stepHatch, turnWheel } from "./hatch";
import { MOONLET, createMoonlet, knockMoonlet } from "./moonlet";
import { LONGEST_FRAME, PLAYER, buildMoonPhysics } from "./physics";
import { GAIT, heavyFall } from "./gait";
import { LINE, linePoint, steer } from "./line";
import { SAVED_PRINTS, load, loadHere, store, storeHere, type Here, type Mark } from "./save";
import { cardFonts } from "./scene/card";
import { FLAG_CLOTH_Y, WHEEL_GLOW, frame as surfaceFrame } from "./scene/props";
import { createSound, type Surface } from "./sound";
import { CARD_DIR, HATCH, HENGE, PAD, PAD_EXIT, RADIUS, SPAWN, SPAWN_HEADING, surfaceRadius } from "./terrain";
import { addScaled, angleBetween, cross, distance, dot, headingTowards, length, normalize, rotateAround, scale, sub, surfacePoint, tangent, type V3 } from "./vec";
import { HOME, buildWorld, disposeScene } from "./world";
import { still, type Handoff } from "../../engine/handoff";
import { absolute, basis, frameOf } from "../../engine/portals";
import { createBeaconRide } from "../lighthouse/beacon";
import { BEACON } from "../lighthouse/routes";
import { edgeOpen } from "../../secrets/keys";
import { lockOpen, release } from "../../pocket/locks";
import { createLockSite } from "../../pocket/lockSite";
import { CENTER as POD_CENTER, SEAT_EYE, TILT as POD_TILT } from "../station/podRide";
import { FIND } from "./finds/defs";
import { farEnough } from "./finds/door";
import { createMoonFinds } from "./finds/play";
import { buildNeighbor } from "./neighbor";
import { looseTarget } from "./loose";

export type Mode = "intro" | "play" | "launch" | "descend" | "pod" | "line" | "home";
export type Arrival = { kind: "space" } | { kind: "resume"; here: Here } | { kind: "handoff"; h: Handoff } | { kind: "neighbour" };

export interface Hud {
  root: HTMLElement;
  fade(color: string, opacity: number, ms: number): void;
  started(): void;
  handoff(route: string, h: Handoff): void;
}

const PAD_ZONE = 1.3;
const PAD_WIND = 1.1;
const PAD_HOP = 0.3;
const PAD_FLING = 12;
const SHAFT_HANDOFF = 3.1;
const LAUNCH = (reduced: boolean) => (reduced ? 40 : 10);
const POD_SEAT = SEAT_EYE.clone().sub(POD_CENTER);
const POD_TOUCH = 2;
const POD_LIFT = 1.48;
const POD_EXIT = 3.6;
const POD_GROW = 0.9;
const POD_CHASE = 1.8;
const TOUCH = 0.9;
const CLIMB_PITCH = Math.PI / 2;
const CLIMB_SPEED = 0.44;
const ALOFT = 200;
const STRIDE = 0.85;
const HELD_FLAG = 0.22;
const RIDE_FLAG = 0.95;
const REFUSAL = 0.75;
const MAST_DROP = 0.6;
const SLICE = 1 / 30;
const MOONLET_SIGHT = 90;
const CHIME_RANGE = 30;
const CLAMBER = { reach: 0.7, below: 0.5, airReach: 2.6, airBelow: 1.4, pull: 6, speed: 7, hold: 0.9, rest: 1.2 };
const HOME_RISE = 1.3;
const GLINT_RANGE = 26;
const GLINT_EVERY = 2.6;
const GOALS = ["flag", "kick", "ride", "pad", "jugs", "hatch"] as const;
type Goal = (typeof GOALS)[number];

const v = (x: V3) => new THREE.Vector3(x[0], x[1], x[2]);
const a = (x: THREE.Vector3): V3 => [x.x, x.y, x.z];
const meters = (n: number) => `${Math.max(1, Math.round(n))} m`;
const capsule = (open: THREE.Vector3, up: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(open, up, open.clone().cross(up)));

export const arrivalFor = (cold: Cold | null): Arrival => {
  if (!cold) return { kind: "neighbour" };
  if (cold.handoff) return { kind: "handoff", h: cold.handoff };
  const here = loadHere();
  return here ? { kind: "resume", here } : { kind: "space" };
};

export function* buildMoon(ctx: PlaceContext, cold: Cold | null): Generator<unknown, Place> {
  const { reduced: reducedMotion, camera, renderer, look, controls, touch, interact } = ctx;
  const sound = createSound();
  const earRight = new THREE.Vector3();
  const ear = () => ({ pos: camera.position, right: earRight.set(1, 0, 0).applyQuaternion(camera.quaternion) });
  sound.listen(ear);
  ctx.own(() => sound.close());
  let hud: Hud | null = null;
  const view = yield* buildWorld(reducedMotion, innerWidth < innerHeight ? "tall" : "wide");
  const { scene, sky: stars, hatch: hatchView, pad, flag, towers, dust, prints, loft } = view;
  ctx.overlay.add(flag.held.group);
  moonlight(scene, { sun: 2.2, sky: 1.4 });

  const hatchUp = normalize(HATCH);
  const hatchBase = scale(hatchUp, surfaceRadius(hatchUp));
  const hatchAt = v(hatchBase);
  const rimOut = scale(hatchView.hingeDir, -1);
  const arrival = arrivalFor(cold);
  const hatch = createHatch(arrival.kind === "neighbour" || (arrival.kind === "resume" && arrival.here.hatch) ? "open" : "closed");
  const moonlet = createMoonlet();
  const physics = yield* buildMoonPhysics(view, moonlet);
  const { world } = physics;
  physics.setLid(!isPassable(hatch));
  const padUp = normalize(PAD);
  const padBase = scale(padUp, surfaceRadius(padUp));

  const saved = load();
  saved.prints.forEach((p) => prints.add(p.pos, p.fwd));
  let flagMark: Mark | null = saved.flag;
  let rideFlag: Mark | null = saved.ride;
  let podMark: Mark | null = saved.pod;
  const showPod = (mark: Mark) => {
    const up = normalize(mark.pos);
    view.pod.group.position.copy(v(scale(up, surfaceRadius(up) + POD_LIFT)));
    view.pod.group.quaternion.copy(capsule(v(normalize(tangent(mark.fwd, up))), v(up)));
    view.pod.group.scale.setScalar(1);
    view.pod.group.visible = true;
    view.pod.flame.visible = false;
    view.pod.hinge.rotation.y = -1.9;
    view.podCrater.visible = true;
    physics.placePod(view.pod.group);
  };
  if (podMark) showPod(podMark);
  const found = new Set<string>(saved.found.filter((f) => (GOALS as readonly string[]).includes(f)));
  const seen = new Set<string>(saved.seen);
  let best = saved.best;
  let thrown = 0;
  const lit = towers.map(() => found.has("jugs"));
  let flagDrop = 1;
  let dirty = false;

  const aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight);
  const startHeading = aspect < 1 ? headingTowards(SPAWN, CARD_DIR) : SPAWN_HEADING;
  const ground = (dir: V3) => v(scale(normalize(dir), surfaceRadius(normalize(dir))));
  const rimSpot = (arc: number) => surfacePoint(hatchUp, rimOut, arc / RADIUS);

  const character = new CharacterController(world, { position: ground(SPAWN), up: v(SPAWN), forward: v(startHeading), shadow: scene, ...PLAYER, jump: GAIT.jump });
  ctx.own(heavyFall(world, character));
  const grabber = new Grabber(world, character.body);

  let restPitch = 0;
  const stand = (feet: THREE.Vector3, fwd: V3, pitch: number, up = feet.clone().normalize()) => {
    character.teleport(feet.clone().addScaledVector(up, 0.02), up);
    character.forward.copy(v(fwd)).projectOnPlane(up).normalize();
    character.yaw = 0;
    restPitch = pitch;
    if (ctx.current()) look.set(0, pitch);
  };

  let mode: Mode = "intro";
  let descent: { alt: number; side: V3; time: number; t: number } | null = null;
  function descend(h: Handoff) {
    const pose = absolute(frameOf("moon-pad", "moon"), h);
    stand(v(padBase), pose.look, Math.asin(Math.max(-1, Math.min(1, dot(pose.look, padUp)))));
    const rel = sub(pose.position, a(character.feet));
    const alt = Math.max(0.5, dot(rel, padUp));
    const speed = Math.max(1, -dot(pose.velocity, padUp));
    descent = { alt, side: tangent(rel, padUp), time: reducedMotion ? 0.4 : Math.min(6, Math.max(1.2, (2 * alt) / speed)), t: 0 };
    mode = "descend";
  }
  const podFrame = frameOf("pod", "moon");
  const podUp = v(podFrame.up);
  const podFwd = v(podFrame.forward);
  const podRight = v(basis(podFrame).right);
  const podSmall = podFrame.scale ?? 1;
  const podSite = ground(podFrame.up);
  const podRest = podSite.clone().addScaledVector(podUp, POD_LIFT);
  const podExit = ground(a(podSite.clone().addScaledVector(podFwd, POD_EXIT)));
  const podUpright = capsule(podFwd, podUp);
  const podTilted = new THREE.Quaternion().setFromAxisAngle(podRight, -POD_TILT).multiply(podUpright);
  const near = camera.near;
  let podRide: { time: number; t: number; after: number; start: V3; vel: V3; fov: number; from: { pos: THREE.Vector3; quat: THREE.Quaternion } | null } | null = null;
  const podIn = (h: Handoff) => {
    if (reducedMotion) {
      podMark = { pos: a(podSite), fwd: a(podFwd) };
      showPod(podMark);
      stand(podExit, a(podFwd), -0.1);
      mode = "play";
      hud?.started();
      return;
    }
    character.teleport(podExit.clone().addScaledVector(podUp, 0.02), podExit.clone().normalize());
    const pose = absolute(podFrame, h);
    const rig = v(pose.position).sub(POD_SEAT.clone().multiplyScalar(podSmall).applyQuaternion(podTilted));
    const local = (x: THREE.Vector3): V3 => [x.dot(podRight), x.dot(podUp), x.dot(podFwd)];
    const start = local(rig.clone().sub(podRest));
    const vel = local(v(pose.velocity));
    const time = Math.min(12, Math.max(3, (1.1 * start[1]) / Math.max(8, -vel[1])));
    podRide = { time, t: 0, after: 0, start, vel, fov: camera.fov, from: null };
    view.pod.group.visible = true;
    view.pod.flame.visible = false;
    view.pod.hinge.rotation.y = 0;
    mode = "pod";
  };
  let introT = 0;
  let introHurry = false;
  const introInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
  const card = stars.card;
  card.updateMatrixWorld(true);
  const loftMatrix = card.matrixWorld.clone();
  const loftInverse = loftMatrix.clone().invert();
  const loftUp = loft.up.clone().transformDirection(loftMatrix);
  const loftOut = loft.out.clone().transformDirection(loftMatrix);
  const loftSide = new THREE.Vector3(1, 0, 0).transformDirection(loftMatrix);
  const loftArrive = loft.arrive.clone().applyMatrix4(loftMatrix);
  const loftEnd = loft.end.clone().applyMatrix4(loftMatrix);
  const loftHere = (): Here => ({ pos: a(loftArrive), fwd: a(loftOut), pitch: -0.3, hatch: false });
  const standInLoft = (feet: THREE.Vector3, fwd: THREE.Vector3, pitch: number) => stand(feet, a(fwd), pitch, loftUp);
  const aloft = () => character.body.position.length() > ALOFT;
  const footUp = v(view.footDir);
  const footAnchor = view.foot.group.localToWorld(view.foot.anchor.clone());
  const footFacing = headingTowards(view.footDir, SPAWN);
  const footSpot = ground(surfacePoint(view.footDir, footFacing, 1.3 / RADIUS));

  if (arrival.kind === "resume") {
    if (length(arrival.here.pos) > ALOFT) standInLoft(loftArrive, loftOut, arrival.here.pitch);
    else stand(ground(arrival.here.pos), arrival.here.fwd, arrival.here.pitch);
    mode = "play";
  } else if (arrival.kind === "handoff" && arrival.h.edge === "stage-door") {
    standInLoft(loftArrive, loftOut, -0.3);
    mode = "play";
  } else if (arrival.kind === "handoff" && arrival.h.edge === "moon-pad") {
    descend(arrival.h);
  } else if (arrival.kind === "handoff" && arrival.h.edge === "beacon") {
    mode = "play";
  } else {
    stand(ground(SPAWN), startHeading, 0);
    if (reducedMotion || arrival.kind === "neighbour") mode = "play";
  }
  const rimHere = (): Here => ({ pos: scale(rimSpot(2.4), RADIUS), fwd: rimOut, pitch: -0.35, hatch: true });
  const doorArrival = arrival.kind === "handoff" && arrival.h.edge === "stage-door";
  let safe: Here = arrival.kind === "resume" ? arrival.here : doorArrival ? loftHere() : { pos: scale(SPAWN, RADIUS), fwd: startHeading, pitch: 0, hatch: false };
  const beacon = createBeaconRide({
    world,
    character,
    look,
    base: v(view.signBase),
    up: v(normalize(HENGE)),
    playing: () => mode === "play",
    arrival: arrival.kind === "handoff" && arrival.h.edge === "beacon" ? arrival.h : null,
    fade: (color, opacity, ms) => hud?.fade(color, opacity, ms),
    open: () => edgeOpen("beacon", "moon"),
    leave: (h) => hud?.handoff("/lighthouse", h),
  });

  let time = 0;
  let frameCount = 0;
  let walked = 0;
  let kicks = 0;
  let kicked: { body: Body; from: V3; t: number } | null = null;
  let stride = 0;
  let footSide = 1;
  let moundSquash = 0;
  let moundVel = 0;
  let climbing = false;
  let mantle = 0;
  let rungAt = 0;
  let closeAfterClimb = false;
  let pendingLeave: { route: string; h: Handoff } | null = null;
  let line: { down: boolean; t: number; from: { pos: THREE.Vector3; quat: THREE.Quaternion }; view: THREE.Quaternion | null; settle: { pos: THREE.Vector3; quat: THREE.Quaternion } | null; after: number } | null = null;
  let launchT = 0;
  let homeArmed = false;
  let homeCharge = 0;
  let homeT = 0;
  let homeMote = 0;
  let wheelKick = 0;
  let padPress = 0;
  let padCharge = 0;
  let padHop = false;
  let padHops = 0;
  let pressed = false;
  let sputter = 0;
  let sputters = 0;
  const padRocks = new Set<unknown>();
  let lastPrint: V3 | null = null;
  let onPadBefore = false;
  const padRest = pad.group.position.clone();
  let mastRing = 0;
  let closeTimer = -1;
  let riding = false;
  let caughtAt = -Infinity;
  let nearAt = -Infinity;
  let alive = true;
  let saveTimer = 0;
  let landed = character.landed;
  let jumped = character.jumps;
  let fallSpeed = 0;
  const later: { at: number; run: () => void }[] = [];

  cardFonts().then(() => {
    if (!alive) return;
    stars.redraw();
    flag.cloth.redraw();
    view.plaque.redraw();
  });

  const complete = (id: Goal) => {
    if (found.has(id)) return;
    found.add(id);
    dirty = true;
    sound.found();
  };

  const aimRay = new THREE.Raycaster();
  const aimDir = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const aim = () => {
    aimRay.setFromCamera(new THREE.Vector2(look.centered ? 0 : look.aim.x, look.centered ? 0 : look.aim.y), camera);
    return aimDir.copy(aimRay.ray.direction);
  };

  const mastBase = hatchView.mast.getWorldPosition(new THREE.Vector3());
  const mastUp = mastBase.clone().normalize();
  const mastAway = a(mastBase.clone().sub(v(hatchBase)).projectOnPlane(mastUp).normalize());
  const mastFlag = a(mastBase.clone().addScaledVector(v(cross(a(mastUp), mastAway)), 0.12));
  const hoisted = (m: Mark | null) => !!m && distance(m.pos, mastFlag) < 0.3;
  const onMast = () => hoisted(flagMark);
  const flagBase = (m: Mark) => (hoisted(m) ? mastBase.clone() : v(m.pos));
  const PLANT_CLEAR = { mast: 0.35, hatch: 2.4, sign: 0.7, tower: 0.75, jug: 0.4 };
  const propAt = (p: THREE.Vector3) => {
    const up = p.clone().normalize();
    const across = (q: THREE.Vector3 | V3) => (q instanceof THREE.Vector3 ? q.clone() : v(q)).sub(p).projectOnPlane(up).length();
    if (across(mastBase) < PLANT_CLEAR.mast) return "mast";
    if (across(hatchBase) < PLANT_CLEAR.hatch) return "hatch";
    if (across(view.signBase) < PLANT_CLEAR.sign) return "sign";
    if (view.towers.some((t) => across(t.base) < PLANT_CLEAR.tower)) return "tower";
    if (physics.loose.some((l) => l.kind === "jug" && !l.body.held && l.body.position.distanceTo(p) < 2.5 && across(l.body.position) < PLANT_CLEAR.jug)) return "jug";
    return "";
  };

  const restoreFlag = () => {
    flag.planted.group.visible = !!flagMark || !!rideFlag;
    const hoist = onMast();
    flag.planted.pole.visible = !hoist;
    flag.planted.banner.position.y = FLAG_CLOTH_Y - (hoist ? MAST_DROP : 0);
    if (flagMark) {
      flag.planted.group.position.copy(flagBase(flagMark));
      flag.planted.group.quaternion.copy(surfaceFrame(normalize(flagMark.pos), flagMark.fwd));
    }
  };
  restoreFlag();

  let plants = 0;
  let refusals = 0;
  let refusedOn = "";
  let refusal: { at: THREE.Vector3; up: THREE.Vector3; fwd: V3; t: number; kind: "bounce" | "fall" } | null = null;
  const solid = (b: Body) => !b.dynamic;
  const what = (hit: { body: Body | null; mesh: unknown } | null) => (!hit ? "nothing" : hit.body ? (hit.body.name ?? "static") : hit.mesh === physics.ground ? "ground" : "mesh");
  const refuse = (kind: "bounce" | "fall", at: THREE.Vector3, up: THREE.Vector3, on: string) => {
    refusal = { at: at.clone(), up: up.clone(), fwd: a(character.heading()), t: 0, kind };
    refusals++;
    refusedOn = on;
    if (kind === "bounce") {
      sound.bounce(at);
      dust.emit(a(at), a(up), 6, 1.2, 0.8, [0.03, 0.05]);
    } else sound.whoosh(0.4);
    return true;
  };
  const nudgeRocks = (at: THREE.Vector3) => {
    for (const l of physics.loose) {
      const b = l.body;
      if (b.held || b.position.distanceTo(at) > 0.6) continue;
      const out = b.position.clone().sub(at).projectOnPlane(at.clone().normalize());
      if (out.lengthSq() < 1e-6) out.copy(character.heading());
      b.wake();
      b.velocity.addScaledVector(out.normalize(), 1.6).addScaledVector(at.clone().normalize(), 1.2);
    }
  };
  const plantSpot = () => {
    const up = character.up.clone();
    const fwd = character.heading();
    const feet = character.feet;
    if (character.grounded && character.ground?.body === physics.moonletBody) return { from: feet.clone().addScaledVector(fwd, 0.3).addScaledVector(up, 1), up, reach: 2, near: 0.3 };
    const aimed = world.raycast(camera.position, aim(), REACH, solid);
    const across = aimed ? aimed.point.clone().sub(feet).projectOnPlane(up).length() : 1;
    const near = Math.min(1.6, Math.max(0.6, across));
    return { from: feet.clone().addScaledVector(fwd, near).addScaledVector(up, 1), up, reach: character.grounded ? 3.5 : 40, near };
  };
  const plantFlag = () => {
    if (flagMark || rideFlag || refusal || mode !== "play") return false;
    const { from, up, reach, near } = plantSpot();
    const chest = character.feet.addScaledVector(up, 1);
    const across = from.clone().sub(chest);
    const block = world.raycast(chest, across.clone().normalize(), across.length(), (b) => solid(b) && b !== physics.moonletBody);
    if (block && block.mesh !== physics.ground) return refuse("bounce", block.point, up, what(block));
    const hit = block ?? world.raycast(from, up.clone().negate(), reach, solid);
    if (!hit) return refuse("fall", from.clone().addScaledVector(up, -1), up, "nothing");
    plants++;
    if (hit.body === physics.moonletBody) {
      const out = hit.point.clone().sub(physics.moonletBody.position).normalize();
      rideFlag = { pos: a(out), fwd: a(character.heading()) };
      flagDrop = 0;
      restoreFlag();
      sound.plant();
      dirty = true;
      complete("flag");
      pocket.unlock(FIND.claim);
      return true;
    }
    if (hit.mesh !== physics.ground) return refuse("bounce", hit.point, up, what(hit));
    const prop = propAt(hit.point);
    if (prop) return refuse("bounce", hit.point, up, prop);
    const ground = hit.point.clone().normalize();
    flagMark = { pos: a(hit.point), fwd: rotateAround(a(character.heading()), a(ground), 0.5 + near * 0.1) };
    flagDrop = 0;
    restoreFlag();
    nudgeRocks(hit.point);
    dust.emit(flagMark.pos, a(ground), 22, 1.4, 1.1);
    sound.plant();
    dirty = true;
    complete("flag");
    return true;
  };

  let jamCool = 0;
  const spinWheel = (angle: number) => {
    const locked = !lockOpen("moon-hatch");
    const before = Math.floor(Math.abs(hatch.wheel) / (Math.PI / 2));
    const applied = turnWheel(hatch, angle, locked);
    if (Math.floor(Math.abs(hatch.wheel) / (Math.PI / 2)) !== before) sound.wheel(hatchAt);
    if (locked && Math.abs(angle - applied) > 1e-4 && jamCool <= 0) {
      jamCool = 0.35;
      wheelKick = 1;
      sound.refuse();
      hatchLock.padlock.rattle();
    }
    return applied;
  };
  const NUDGE = { turn: Math.PI / 2, speed: 5, tap: 0.45 };
  const BECKON = { every: 2.8, swing: 0.9, turn: 0.4, glow: 0.5 };
  let drive = 0;
  let gripFrom = 0;
  let gripAt = -Infinity;
  let learned = false;
  let beckonT = 0;
  const swingAt = (t: number) => Math.max(0, (t % BECKON.every) - (BECKON.every - BECKON.swing)) / BECKON.swing;
  const nudge = () => {
    learned = true;
    drive = NUDGE.turn;
  };
  const driveWheel = (dt: number) => {
    if (drive <= 0) return;
    if (hatch.phase !== "closed" || interact.gripping) return void (drive = 0);
    const step = Math.min(drive, dt * NUDGE.speed);
    drive -= step;
    if (Math.abs(spinWheel(step)) < step * 0.5) drive = 0;
  };

  const throwHeld = () => {
    const b = grabber.throw(aim().clone(), character.up);
    if (!b) return;
    sound.whoosh(0.3);
    const l = physics.loose.find((x) => x.body === b);
    if (l?.kind === "rock") kicked = { body: b, from: a(b.position.clone().normalize()), t: 0 };
  };

  let flare = 0;
  let chimeIn = 0;
  let skimDust = 0;
  const touched = new Set<Body>();
  let glintBeat = -1;
  let glintOn: Body | null = null;
  let tags = 0;
  const moonletAimed = () => {
    if (riding) return false;
    const dir = aim();
    const to = physics.moonletBody.position.clone().sub(camera.position);
    const along = to.dot(dir);
    if (along <= 0 || along > MOONLET_SIGHT) return false;
    if (to.clone().addScaledVector(dir, -along).length() > MOONLET.radius * 1.6) return false;
    const block = world.raycast(camera.position, dir, along, (b) => solid(b) && b !== physics.moonletBody);
    return !block || block.distance > along - MOONLET.radius * 1.6;
  };
  const tagMoonlet = () => {
    tags++;
    flare = 1;
    const at = physics.moonletBody.position;
    sound.knock(at);
    sound.jug(4 + (tags % 3), at);
    dust.emit(a(at), a(at.clone().normalize()), 10, 1.5, 0.5, [0.04, 0.08]);
    knockMoonlet(moonlet, a(at.clone().sub(camera.position).normalize().multiplyScalar(0.8)));
    pocket.unlock(FIND.orbit);
  };
  const intercept = (source: Source) => {
    sound.unlock();
    if (mode !== "play") return true;
    if (grabber.held) {
      if (source !== "key") throwHeld();
      return true;
    }
    if (interact.hovered) return false;
    if (moonletAimed()) {
      tagMoonlet();
      return true;
    }
    return plantFlag();
  };
  const plantKey = (e: KeyboardEvent) => {
    if ((e.code !== "KeyE" && e.code !== "Enter") || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !ctx.current() || !look.locked) return;
    if (grabber.held || interact.hovered || interact.gripping) return;
    if (e.target instanceof Element && e.target.closest("input, textarea, select, button, [contenteditable], [role=dialog]")) return;
    if (moonletAimed()) {
      tagMoonlet();
      e.preventDefault();
      return;
    }
    if (plantFlag()) e.preventDefault();
  };
  window.addEventListener("keydown", plantKey);
  ctx.own(() => window.removeEventListener("keydown", plantKey));

  const grab = (body: Body, point: THREE.Vector3, pose?: HoldPose) => {
    if (grabber.held) return;
    character.eye(world.alpha, eye);
    if (grabber.grab(body, point, eye, pose)) {
      sound.kick(1);
      touched.add(body);
    }
  };

  physics.loose.forEach((l, i) => ctx.register(looseTarget(l, i, grabber, () => character.eye(world.alpha, eye), grab)));
  [
    ctx.register({
      id: "flag",
      object: flag.planted.group,
      enabled: () => (!!flagMark || !!rideFlag) && !grabber.held,
      act: () => {
        flagMark = null;
        rideFlag = null;
        restoreFlag();
        sound.kick(2);
        dirty = true;
      },
    }),
    ctx.register({
      id: "dust",
      object: view.mound,
      assist: 0.8,
      enabled: () => !grabber.held,
      act: () => {
        sound.plant();
        moundVel = reducedMotion ? 0 : -4;
        pocket.give("moon-dust");
      },
    }),
    ctx.register({
      id: "mast",
      object: hatchView.post,
      enabled: () => !grabber.held && !onMast(),
      act: () => {
        if (!flagMark && !rideFlag && mode === "play") {
          flagMark = { pos: mastFlag, fwd: mastAway };
          flagDrop = 0;
          restoreFlag();
          sound.latch();
          dirty = true;
          complete("flag");
          pocket.unlock(FIND.mast);
          return;
        }
        mastRing = 1;
        sound.clang(0.35);
      },
    }),
    ctx.register({
      id: "wheel",
      object: hatchView.wheel,
      enabled: () => hatch.phase === "closed",
      act: nudge,
      grip: {
        motion: { kind: "turn", axis: v(hatchUp), center: hatchView.wheel.getWorldPosition(new THREE.Vector3()), arm: 0.15 },
        start: () => {
          wheelKick = 1;
          sound.creak(hatchAt);
          dust.emit(addScaled(hatchBase, hatchUp, 0.5), hatchUp, 5, 0.4, 0.3);
          gripFrom = hatch.wheel;
          gripAt = time;
        },
        move: (angle) => {
          learned = true;
          return -spinWheel(-angle);
        },
        end: () => {
          if (Math.abs(hatch.wheel - gripFrom) < 0.05 && time - gripAt < NUDGE.tap) nudge();
        },
      },
    }),
  ];

  const lockEye = new THREE.Vector3();
  const sight = () => camera.getWorldPosition(lockEye);
  const hatchLid = hatchView.wheel.parent!;
  hatchLid.updateWorldMatrix(true, false);
  const toSpawn = hatchLid.worldToLocal(ground(SPAWN));
  const lockAngle = Math.atan2(toSpawn.z, toSpawn.x);
  const hatchLock = createLockSite({
    id: "moon-hatch",
    parent: hatchLid,
    at: [Math.cos(lockAngle) * 0.5, 0.26, Math.sin(lockAngle) * 0.5],
    turn: [0, Math.atan2(Math.cos(lockAngle), Math.sin(lockAngle)), 0],
    size: 0.3,
    register: ctx.register,
    eye: sight,
    hovered: () => interact.hovered?.id,
    live: () => mode === "play" && hatch.phase === "closed",
    onRattle: () => (wheelKick = 1),
    calm: reducedMotion,
  });
  const gapAt = -Math.PI / 8;
  pad.group.updateWorldMatrix(true, false);
  const padSpawn = pad.group.worldToLocal(ground(SPAWN));
  const padAt = new THREE.Vector3(Math.cos(gapAt), 0.3, -Math.sin(gapAt));
  const padLock = createLockSite({
    id: "moon-pad",
    parent: pad.group,
    at: [padAt.x, padAt.y, padAt.z],
    turn: [0, Math.atan2(padSpawn.x - padAt.x, padSpawn.z - padAt.z), 0],
    size: 0.34,
    register: ctx.register,
    eye: sight,
    hovered: () => interact.hovered?.id,
    live: () => mode === "play",
    onRattle: () => fizzle(),
    calm: reducedMotion,
  });

  const landLine = (down: boolean) => {
    if (down) {
      stand(footSpot, footFacing, 0);
      safe = { pos: a(footSpot), fwd: footFacing, pitch: 0, hatch: false };
    } else {
      standInLoft(loftEnd, loftOut.clone().negate(), 0);
      safe = loftHere();
    }
    sound.land(3);
  };
  const ride = (down: boolean) => {
    if (grabber.held) return;
    mode = "line";
    sound.creak();
    if (reducedMotion) {
      hud?.fade("#05070f", 1, 200);
      later.push({
        at: time + 0.25,
        run: () => {
          landLine(down);
          mode = "play";
          hud?.fade("#05070f", 0, 300);
        },
      });
      return;
    }
    sound.whoosh(LINE.time * 0.8);
    line = { down, t: 0, from: { pos: camera.position.clone(), quat: camera.quaternion.clone() }, view: null, settle: null, after: 0 };
  };
  [
    ctx.register({ id: "line-top", object: loft.grip, enabled: () => mode === "play" && aloft() && !grabber.held, act: () => ride(true) }),
    ctx.register({ id: "line-foot", object: view.foot.grip, enabled: () => mode === "play" && !aloft() && !grabber.held, act: () => ride(false) }),
  ];
  const finds = createMoonFinds({
    world,
    through: doorArrival,
    card: stars.card,
    stage: view.stage,
    sound,
    register: ctx.register,
    eye: () => camera.getWorldPosition(new THREE.Vector3()),
    hovered: () => interact.hovered?.id,
    calm: reducedMotion,
    playing: () => mode === "play",
    aloft,
    busy: () => !!grabber.held,
    feet: () => character.feet,
    marquee: (on) => stars.marquee(on),
  });
  const neighbor = yield* buildNeighbor({ ctx, scene, world, character, sound, hud: () => hud?.root ?? null, playing: () => mode === "play", busy: () => !!grabber.held, stand });

  const lightTower = (index: number, strength: number) => {
    const t = towers[index];
    t.glow.uniforms.uGlow.value = 1.4 + 0.6 * Math.min(1, strength);
    sound.jug(t.note, t.base);
    seen.add("henge");
    if (!lit[index]) {
      lit[index] = true;
      dirty = true;
      if (lit.every(Boolean)) {
        later.push({ at: time + 0.5, run: () => sound.tune() });
        complete("jugs");
      }
    }
    if (lit.every(Boolean) && !pocket.found(FIND.key)) later.push({ at: time + 1.6, run: () => pocket.give(FIND.key) });
  };

  const byBody = new Map(physics.loose.map((l) => [l.body, l]));
  const offImpact = world.onImpact((imp) => {
    for (const [self, other] of [
      [imp.a, imp.b],
      [imp.b, imp.a],
    ]) {
      const l = byBody.get(self);
      if (!l) continue;
      if (l.kind === "jug" && imp.speed > 0.9) lightTower(l.tower, imp.speed / 4);
      if (l.kind === "rock") {
        if (imp.speed > 1.2) {
          dust.emit(a(imp.point), a(imp.point.clone().normalize()), Math.round(Math.min(12, imp.speed * 3)), imp.speed * 0.3, imp.speed * 0.25);
          sound.kick(imp.speed * 0.6, imp.point);
        }
        if (other === character.body && imp.speed > 1.5) {
          kicks++;
          kicked = { body: self, from: a(self.position.clone().normalize()), t: 0 };
          complete("kick");
        }
      }
      if (other === physics.moonletBody) {
        sound.knock(imp.point);
        if (l.kind === "rock") pocket.unlock(FIND.orbit);
      }
    }
    if ((imp.a === physics.moonletBody && imp.b === character.body) || (imp.b === physics.moonletBody && imp.a === character.body)) pocket.unlock(FIND.orbit);
  });

  const safeHere = (): Here => ({ ...safe, pitch: look.pitch, hatch: hatch.phase === "open" || hatch.phase === "swinging" });

  const startLaunch = () => {
    mode = "launch";
    launchT = 0;
    sound.boing();
    dust.emit(padBase, padUp, 40, 2.5, 1.5);
  };

  const persist = () => {
    storeHere(safeHere());
    if (!dirty) return;
    dirty = false;
    store({ prints: prints.ordered().slice(-SAVED_PRINTS), flag: flagMark, ride: rideFlag, pod: podMark, found: [...found], seen: [...seen], best });
  };

  const onPadZone = (p: THREE.Vector3, rise: number) => angleBetween(a(p.clone().normalize()), padUp) * RADIUS < PAD_ZONE && p.length() < surfaceRadius(padUp) + rise;
  const onPad = () => onPadZone(character.feet, 1.2);

  const padAcross = v(normalize(tangent([0, 1, 0], padUp)));
  const padLive = () => mode === "play" && lockOpen("moon-pad") && ctx.ready("galaxy");

  const padSpring = (dt: number) => {
    const press = character.input.jump && !pressed;
    pressed = character.input.jump;
    if (!padLive() || !onPad()) {
      padCharge = 0;
      padHop = false;
      return;
    }
    if (padHop && !character.grounded && press) {
      complete("pad");
      startLaunch();
      return;
    }
    if (!character.grounded) return;
    padHop = false;
    padCharge += dt;
    if (padCharge < PAD_WIND) return;
    padCharge = 0;
    padHop = true;
    padHops++;
    const g = -world.gravityAt(character.body.position).dot(character.up);
    const hop = Math.sqrt(2 * g * PAD_HOP);
    character.launch(character.body.velocity.clone().addScaledVector(character.up, hop), (2 * hop) / g);
    sound.tick();
  };

  const fizzle = () => {
    if (sputter > 0.3) return;
    sputter = 1;
    sputters++;
    sound.fizzle();
    dust.emit(padBase, padUp, 6, 0.6, 0.4, [0.03, 0.06]);
  };

  const padThrow = () => {
    const open = lockOpen("moon-pad");
    for (const l of physics.loose) {
      const b = l.body;
      if (l.kind !== "rock" || b.held || !onPadZone(b.position, 0.6)) {
        padRocks.delete(b);
        continue;
      }
      if (!open) {
        if (!padRocks.has(b)) fizzle();
        padRocks.add(b);
        continue;
      }
      if (b.velocity.dot(v(padUp)) > 1) continue;
      b.wake();
      const g = -world.gravityAt(b.position).dot(v(padUp));
      b.velocity.copy(v(padUp)).multiplyScalar(Math.sqrt(2 * g * PAD_FLING)).addScaledVector(padAcross, 1.2);
      sound.boing();
      dust.emit(padBase, padUp, 24, 1.8, 1.2);
    }
  };

  const before = (dt: number) => {
    const feet = character.feet;
    const up = a(character.up);
    padSpring(dt);
    padThrow();
    if (character.jumps !== jumped) {
      jumped = character.jumps;
      if (mode === "play" && onPad() && lockOpen("moon-pad") && ctx.ready("galaxy")) {
        complete("pad");
        startLaunch();
      } else if (mode === "play" && onPad() && !lockOpen("moon-pad")) {
        fizzle();
        padLock.padlock.rattle();
      }
      sound.jump();
      if (!aloft()) dust.emit(a(feet), up, 6, 0.8, 0.5);
    }
    if (character.landed !== landed) {
      landed = character.landed;
      if (fallSpeed > 0.6) {
        const k = Math.min(1, fallSpeed / 7);
        if (!aloft()) dust.emit(a(feet), up, Math.round(8 + 30 * k), 0.8 + 2 * k, 0.5 + k);
        sound.land(fallSpeed);
      }
      if (closeAfterClimb && !climbing && character.grounded) {
        closeAfterClimb = false;
        closeTimer = 0.35;
      }
    }
    fallSpeed = character.grounded ? 0 : Math.max(0, -character.body.velocity.dot(character.up));
  };

  let lastStride = 0;
  const underfoot = (): Surface => {
    const g = character.ground;
    if (!g || g.mesh === physics.ground) return "dust";
    if (g.body === physics.moonletBody) return "moonlet";
    if (aloft()) return "wood";
    if (g.mesh || distance(a(g.point), hatchBase) < 3 || g.point.distanceTo(view.pod.group.position) < 3) return "metal";
    return "stone";
  };
  const prev = character.feet;
  const walk = () => {
    const feet = character.feet;
    const moved = feet.distanceTo(prev);
    prev.copy(feet);
    const strides = character.strides;
    if (strides > lastStride && character.grounded && !climbing) sound.step(underfoot(), strides % 2 ? 1 : -1, character.body.velocity.length() / PLAYER.speed);
    lastStride = strides;
    if (!character.grounded || moved > 1) return;
    if (mode === "play" && character.ground?.mesh === physics.ground) safe = { ...safe, pos: a(feet), fwd: a(character.heading()) };
    stride += moved;
    walked += moved;
    if (stride < STRIDE) return;
    stride = 0;
    footSide = -footSide;
    if (character.ground?.mesh !== physics.ground) return;
    const up = a(character.up);
    const fwd = a(character.heading());
    const at = addScaled(a(feet), cross(fwd, up), footSide * 0.16);
    if (lastPrint && distance(at, lastPrint) < STRIDE * 0.6) return;
    lastPrint = at;
    prints.add(at, fwd);
    dirty = true;
    dust.emit(at, up, 2, 0.4, 0.3, [0.04, 0.07]);
  };

  const clamber = () => {
    if (mode !== "play" || climbing) return;
    const center = physics.moonletBody.position;
    const up = character.up;
    const feet = character.feet;
    const off = feet.clone().sub(center);
    const air = !character.grounded;
    if (off.length() - MOONLET.radius <= (air ? CLAMBER.airReach : CLAMBER.reach) && off.dot(up) >= -(air ? CLAMBER.airBelow : CLAMBER.below)) {
      if (time - nearAt > CLAMBER.rest) caughtAt = time;
      nearAt = time;
    }
    if (time - caughtAt > CLAMBER.hold) return;
    if (character.input.jump && character.ground?.body === physics.moonletBody) return void (caughtAt = -Infinity);
    const to = center.clone().addScaledVector(up, MOONLET.radius + 0.05).sub(feet).multiplyScalar(CLAMBER.pull);
    if (to.length() > CLAMBER.speed) to.setLength(CLAMBER.speed);
    character.body.velocity.copy(physics.moonletBody.velocity).add(to);
  };

  const inTube = () => {
    const rel = a(character.feet.sub(v(hatchBase)));
    return { depth: -dot(rel, hatchUp), radial: Math.hypot(...tangent(rel, hatchUp)) };
  };

  const climb = () => {
    const tube = inTube();
    const input = character.input;
    if (mantle > 0) {
      Object.assign(input, { x: 0, z: mantle === 1 ? 0.5 : 0.6, jump: false, run: false });
      character.pitch = mantle === 1 ? CLIMB_PITCH : 0;
      if (mantle === 1 && tube.depth < -0.55) mantle = 2;
      if (mantle === 2 && tube.radial > 1.7) {
        mantle = 0;
        climbing = false;
        character.fly(false);
      }
      return;
    }
    const facing = dot(a(character.heading()), rimOut) > 0.45;
    const reach = mode === "play" && isPassable(hatch) && tube.radial < 0.9 && tube.depth > 0.1 && tube.depth < 15;
    const want = reach && facing && (climbing || input.z !== 0);
    if (want !== climbing) {
      climbing = want;
      character.fly(want);
      rungAt = tube.depth;
    }
    if (!climbing) return;
    const down = look.pitch < -0.35;
    character.pitch = down ? -CLIMB_PITCH : CLIMB_PITCH;
    Object.assign(input, { x: 0, z: input.z * CLIMB_SPEED, jump: false, run: false });
    if (Math.abs(tube.depth - rungAt) > 0.42) {
      rungAt = tube.depth;
      sound.step("rung", footSide, 0.5);
    }
    if (tube.depth < 0.6 && input.z * (down ? -1 : 1) > 0) mantle = 1;
  };

  const homeAt = v(scale(SPAWN, surfaceRadius(SPAWN)));
  const homeStep = (dt: number) => {
    const off = angleBetween(normalize(a(character.feet)), SPAWN) * RADIUS;
    if (off > HOME.radius + 1.5) homeArmed = true;
    const inside = mode === "play" && homeArmed && character.grounded && off < HOME.radius && !aloft();
    if (mode === "home") {
      homeT += dt;
      if (homeT > HOME_RISE && !pendingLeave) {
        persist();
        pendingLeave = { route: "/", h: still("card") };
      }
      return;
    }
    homeCharge = inside ? homeCharge + dt : Math.max(0, homeCharge - dt * 2);
    if (inside && (homeMote -= dt) <= 0) {
      homeMote = 0.12;
      dust.emit(a(character.feet), a(character.up), 3, 0.4, 2.2, [0.03, 0.06]);
    }
    if (inside && homeCharge > 0 && homeCharge - dt <= 0) sound.creak(homeAt);
    if (homeCharge < HOME.wait) return;
    mode = "home";
    homeT = 0;
    homeCharge = HOME.wait;
    sound.boing(homeAt);
    sound.whoosh(HOME_RISE);
    hud?.fade("#05070f", 1, HOME_RISE * 1000);
  };

  const simulate = (dt: number): boolean => {
    const playing = mode === "play";
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    if (playing) controls.read(character.input);
    else Object.assign(character.input, { x: 0, z: 0, run: false, jump: false });
    climb();
    jamCool -= dt;
    if (interact.gripping && interact.hovered?.id === "wheel") {
      spinWheel(character.input.x * dt * 2.4);
      wheelKick = Math.max(wheelKick, 0.3);
      Object.assign(character.input, { x: 0, z: 0, run: false, jump: false });
    } else if (!interact.gripping && drive <= 0 && !lockOpen("moon-hatch")) springBack(hatch, dt);
    driveWheel(dt);
    physics.keep(dt);
    if (grabber.held) {
      character.eye(world.alpha, eye);
      grabber.aim(eye, aim());
    }
    world.step(dt);
    world.sync();
    before(dt);
    walk();

    clamber();
    riding = character.grounded && character.ground?.body === physics.moonletBody;
    if (riding) {
      complete("ride");
      pocket.unlock(FIND.orbit);
    } else if (mode === "play" && character.body.position.distanceTo(physics.moonletBody.position) < MOONLET.radius + TOUCH) pocket.unlock(FIND.orbit);

    const tube = inTube();
    if (mode === "play" && !pendingLeave && isPassable(hatch) && edgeOpen("shaft", "moon") && tube.depth > SHAFT_HANDOFF && tube.radial < 1 && character.body.velocity.dot(character.up) < 0) {
      safe = rimHere();
      const pose = { position: a(character.feet), look: a(camera.getWorldDirection(new THREE.Vector3())), velocity: a(character.body.velocity) };
      if (ctx.cross("shaft", pose, climbing ? "climb" : "fall")) return true;
      character.teleport(character.feet.addScaledVector(v(hatchUp), tube.depth - SHAFT_HANDOFF));
    }
    if (mode === "play" && !pendingLeave && aloft() && (doorArrival || lockOpen("moon-loft")) && loft.door(character.feet.applyMatrix4(loftInverse))) {
      safe = loftHere();
      pendingLeave = { route: "/", h: still("stage-door") };
    }
    if (mode === "launch") launchT += dt;
    homeStep(dt);

    if (kicked) {
      kicked.t += dt;
      const b = kicked.body;
      if ((b.sleeping && kicked.t > 0.3) || kicked.t > 8) {
        const went = angleBetween(kicked.from, a(b.position.clone().normalize())) * RADIUS;
        kicked = null;
        thrown = went;
        if (farEnough(went)) pocket.unlock(FIND.throw);
        if (went >= 1.5) {
          complete("kick");
          const record = went > best + 0.5 && best > 0;
          best = Math.max(best, went);
          dirty = true;
          showSecretMessage(record ? `That one went ${meters(went)}. A new best.` : `That one went ${meters(went)}.`, 4200);
        }
      }
    }

    if (closeTimer > 0) {
      closeTimer -= dt;
      if (closeTimer <= 0) closeHatch(hatch);
    }
    for (const e of stepHatch(hatch, dt)) {
      if (e.type === "unlock") {
        sound.latch(hatchAt);
        sound.creak(hatchAt);
        complete("hatch");
      }
      if (e.type === "slam" && e.strength > 0.6) {
        sound.clang(e.strength, hatchAt);
        dust.emit(addScaled(hatchBase, hatchUp, 0.25), hatchUp, Math.round(e.strength * 8), e.strength * 0.6, e.strength * 0.3);
      }
    }
    physics.setLid(!isPassable(hatch));

    if (flagDrop < 1) flagDrop = Math.min(1, flagDrop + dt / 0.22);
    towers.forEach((t, i) => {
      const rest = lit[i] ? 1.2 : 0.15;
      t.glow.uniforms.uGlow.value += (rest - t.glow.uniforms.uGlow.value) * (1 - Math.exp(-3 * dt));
    });
    moundVel += (-moundSquash * 60 - moundVel * 11) * dt;
    moundSquash += moundVel * dt;
    return false;
  };

  const intro = {
    pos: v(addScaled(scale(SPAWN, RADIUS + 55), startHeading, -70)),
    target: v(addScaled(scale(SPAWN, RADIUS + 26), startHeading, 30)),
    hold: 0.5,
    swoop: 3.3,
  };
  const lookAt = new THREE.Matrix4();

  const fieldOfView = () => {
    const ratio = camera.aspect;
    const tan = (deg: number) => Math.tan((deg * Math.PI) / 360);
    return ratio < 1 ? Math.min(95, (2 * Math.atan(tan(70) / ratio) * 180) / Math.PI) : Math.min(70, (2 * Math.atan(tan(100) / ratio) * 180) / Math.PI);
  };

  const smooth = (e0: number, e1: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return k * k * (3 - 2 * k);
  };
  const ridePod = (dt: number, ride: NonNullable<typeof podRide>) => {
    if (!ride.from) {
      ride.t += dt;
      const T = ride.time;
      const u = Math.min(1, ride.t / T);
      const u2 = u * u;
      const u3 = u2 * u;
      const at = (i: number) => (2 * u3 - 3 * u2 + 1) * ride.start[i] + (u3 - 2 * u2 + u) * T * ride.vel[i] + (u3 - u2) * T * (i === 1 ? -POD_TOUCH : 0);
      const pod = view.pod.group;
      pod.position.copy(podRest).addScaledVector(podRight, at(0)).addScaledVector(podUp, at(1)).addScaledVector(podFwd, at(2));
      pod.quaternion.slerpQuaternions(podTilted, podUpright, smooth(0.15, 0.6, u));
      const grown = podSmall + (1 - podSmall) * smooth(0, POD_GROW, ride.t);
      pod.scale.setScalar(grown);
      view.pod.flame.visible = u > 0.5;
      const eye = POD_SEAT.clone().multiplyScalar(grown).applyQuaternion(pod.quaternion).add(pod.position);
      const inside = pod.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, "YXZ")));
      const chase = pod.position.clone().addScaledVector(podUp, (2.5 + 1.5 * u) * POD_CHASE).addScaledVector(podRight, (2.2 + 1.5 * u) * POD_CHASE).addScaledVector(podFwd, -(1.5 + 1.5 * u) * POD_CHASE);
      const chaseQ = new THREE.Quaternion().setFromRotationMatrix(lookAt.lookAt(chase, pod.position, podUp));
      const b = smooth(1, 2.6, ride.t);
      const out = chase.clone().sub(eye);
      const rise = new THREE.Vector3(0, 1, 0).applyQuaternion(pod.quaternion);
      rise.multiplyScalar(out.dot(rise));
      camera.position.copy(eye).addScaledVector(rise, smooth(1, 1.9, ride.t)).addScaledVector(out.sub(rise), smooth(1.5, 2.6, ride.t));
      camera.quaternion.slerpQuaternions(inside, chaseQ, b);
      camera.near = near * grown;
      camera.fov = ride.fov + (fieldOfView() - ride.fov) * b;
      camera.updateProjectionMatrix();
      if (u < 1) return;
      podMark = { pos: a(podSite), fwd: a(podFwd) };
      dirty = true;
      showPod(podMark);
      view.pod.hinge.rotation.y = 0;
      dust.emit(podMark.pos, podFrame.up, 90, 4.5, 2.2);
      sound.land(9);
      stand(podExit, a(podFwd), -0.1);
      ride.from = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
      return;
    }
    ride.after += dt;
    view.pod.hinge.rotation.y = -1.9 * Math.min(1, ride.after / 0.35);
    character.place(camera, look.pitch, world.alpha, dt, { fov: fieldOfView(), reduced: reducedMotion });
    const k = Math.min(1, Math.max(0, (ride.after - 0.3) / 0.9));
    const e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(ride.from.pos, camera.position.clone(), e);
    camera.quaternion.slerpQuaternions(ride.from.quat, camera.quaternion.clone(), e);
    if (ride.after < 1.2) return;
    podRide = null;
    mode = "play";
    hud?.started();
  };

  const ropeTop = () => card.localToWorld(loft.top.clone());
  const rideLine = (dt: number, r: NonNullable<typeof line>) => {
    if (!r.settle) {
      r.t += dt;
      const { at, up, done } = linePoint({ top: ropeTop(), foot: footAnchor, side: loftSide, topUp: loftUp, footUp }, r.down, r.t);
      const target = r.down ? footAnchor.clone().addScaledVector(v(footFacing), 30) : loftArrive.clone().addScaledVector(loftUp, 1.6);
      const join = Math.min(1, r.t / LINE.join);
      const j = join * join * (3 - 2 * join);
      camera.position.lerpVectors(r.from.pos, at, j);
      r.view = steer(r.view ?? r.from.quat.clone(), target.sub(at).normalize(), up, dt);
      camera.quaternion.slerpQuaternions(r.from.quat, r.view, j);
      camera.fov = fieldOfView();
      camera.updateProjectionMatrix();
      if (!done) return;
      r.settle = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
      landLine(r.down);
      return;
    }
    r.after += dt;
    const k = Math.min(1, r.after / LINE.join);
    const e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(r.settle.pos, camera.position.clone(), e);
    camera.quaternion.slerpQuaternions(r.settle.quat, camera.quaternion.clone(), e);
    if (k < 1) return;
    line = null;
    mode = "play";
  };

  const placeCamera = (dt: number, hurry: boolean) => {
    if (mode === "intro") {
      introT += dt * (hurry ? 4 : 1);
      const u = Math.min(1, Math.max(0, (introT - intro.hold) / intro.swoop));
      const e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const end = character.eye(1, new THREE.Vector3());
      const r = intro.pos.length() + (end.length() - intro.pos.length()) * e;
      camera.position.copy(intro.pos).normalize().lerp(end.clone().normalize(), e).normalize().multiplyScalar(r);
      const target = intro.target.clone().lerp(end.clone().add(v(scale(startHeading, 80))), e);
      camera.quaternion.setFromRotationMatrix(lookAt.lookAt(camera.position, target, v(SPAWN)));
      camera.fov = fieldOfView();
      camera.updateProjectionMatrix();
      if (u >= 1) {
        mode = "play";
        hud?.started();
      }
      return;
    }
    character.place(camera, look.pitch, world.alpha, dt, { fov: fieldOfView(), reduced: reducedMotion });
    if ((mode === "line" && !line?.settle) || (mode === "pod" && !podRide?.from) || mode === "launch" || mode === "descend" || mode === "home") character.hideShadow();
    if (mode === "pod" && podRide) {
      ridePod(dt, podRide);
      return;
    }
    if (mode === "line" && line) {
      rideLine(dt, line);
      return;
    }
    if (mode === "home") camera.position.addScaledVector(character.up, (reducedMotion ? 0 : 3) * homeT * homeT);
    const up = v(padUp);
    if (mode === "launch") camera.position.addScaledVector(up, 0.5 * LAUNCH(reducedMotion) * launchT * launchT);
    if (mode === "descend" && descent) {
      descent.t += dt;
      const k = (1 - Math.min(1, descent.t / descent.time)) ** 2;
      camera.position.addScaledVector(up, descent.alt * k).add(v(scale(descent.side, k)));
      if (descent.t >= descent.time) {
        descent = null;
        mode = "play";
        hud?.started();
        sound.land(4);
        dust.emit(padBase, padUp, 24, 1.6, 1);
      }
    }
  };

  const placeProps = (dt: number) => {
    view.rope.span(ropeTop(), footAnchor);
    view.shoal.update(time, reducedMotion);
    view.moonlet.position.lerpVectors(physics.moonletBody.previous.position, physics.moonletBody.position, world.alpha);
    chimeIn -= dt;
    const near = physics.moonletBody.position.distanceTo(camera.position);
    if (chimeIn <= 0 && near < CHIME_RANGE) {
      const k = 1 - near / CHIME_RANGE;
      chimeIn = 1.4 - 1.1 * k;
      sound.chime(physics.moonletBody.position, k);
    }
    const skim = view.moonlet.position.length() - surfaceRadius(normalize(a(view.moonlet.position)));
    view.moonletShade.place(view.moonlet.position, MOONLET.radius * (0.9 + 0.08 * skim), 0.5 * (1 - smooth(2.2, 7, skim)));
    skimDust -= dt;
    if (skim < 2.4 && skimDust <= 0 && !reducedMotion) {
      skimDust = 0.12;
      const up = normalize(a(view.moonlet.position));
      dust.emit(scale(up, surfaceRadius(up)), up, 3, 0.7, 0.45, [0.03, 0.06]);
    }
    const beat = Math.floor(time / GLINT_EVERY);
    if (beat !== glintBeat) {
      glintBeat = beat;
      const look = camera.getWorldDirection(new THREE.Vector3());
      const seen = physics.loose.filter((l) => {
        if (l.kind !== "rock" || touched.has(l.body)) return false;
        const to = l.body.position.clone().sub(camera.position);
        const d = to.length();
        if (d > GLINT_RANGE || to.dot(look) < d * 0.7) return false;
        const block = world.raycast(camera.position, to.divideScalar(d), d, (b) => solid(b) && b !== l.body);
        return !block || block.distance > d - 0.4;
      });
      glintOn = seen.length ? seen[beat % seen.length].body : null;
    }
    const phase = (time % GLINT_EVERY) / GLINT_EVERY;
    const shine = Math.max(0, Math.sin(Math.min(1, phase * 3) * Math.PI));
    view.glint.visible = !!glintOn && !reducedMotion;
    for (const l of physics.loose) if (l.kind === "rock") ((l.object as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uGlow.value = l.body === glintOn && !reducedMotion ? 0.7 * shine : 0;
    if (glintOn) {
      const d = glintOn.position.distanceTo(camera.position);
      view.glint.position.copy(glintOn.position).addScaledVector(glintOn.position.clone().normalize(), 0.25);
      view.glint.scale.setScalar(0.9 + d * 0.08);
      view.glint.material.opacity = shine;
      view.glint.material.rotation = phase * 2;
    }
    flare = Math.max(0, flare - dt / 1.2);
    (view.moonlet.material as THREE.ShaderMaterial).uniforms.uGlow.value = 0.12 + 1.3 * flare;
    view.moonlet.scale.setScalar(1 + (reducedMotion ? 0 : 0.18 * Math.sin(Math.min(1, (1 - flare) * 1.6) * Math.PI) * flare));
    view.moonlet.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(v(normalize(moonlet.spin)), Math.hypot(...moonlet.spin) * dt));
    view.mound.scale.y = Math.max(0.8, 1 + moundSquash);
    view.sparkles.forEach((s, i) => s.scale.setScalar(reducedMotion ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * 0.8 + i * 2.1)) ** 3));
    const loose = hatch.phase === "closed" && lockOpen("moon-hatch") ? Math.abs(hatch.wheel) / (HATCH_SPEC.spinTurns * Math.PI * 2) : 0;
    wheelKick = Math.max(0, wheelKick - dt * 2.5);
    mastRing = Math.max(0, mastRing - dt * 1.2);
    const rattle = reducedMotion ? 0 : wheelKick * Math.sin(time * 38);
    const showTurn = mode === "play" && hatch.phase === "closed" && lockOpen("moon-hatch") && !learned && !interact.gripping && distance(a(character.feet), hatchBase) < 7;
    const was = swingAt(beckonT);
    beckonT = showTurn ? beckonT + dt : 0;
    const swing = swingAt(beckonT);
    if (showTurn && was < 0.5 && swing >= 0.5) sound.wheel(hatchAt);
    const beckon = Math.sin(swing * Math.PI) ** 2;
    hatchView.wheel.rotation.y = -hatch.wheel + rattle * 0.12 - (reducedMotion ? 0 : beckon * BECKON.turn);
    hatchView.wheelMat.uniforms.uGlow.value = WHEEL_GLOW + beckon * BECKON.glow;
    hatchView.pivot.rotation.z = -hatch.lid - (loose * 0.05 + Math.abs(rattle) * 0.02);
    hatchView.mast.rotation.x = reducedMotion ? 0 : mastRing * 0.08 * Math.sin(time * 14);
    const blink = reducedMotion || onMast() ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * (3.2 + loose * 10))) ** 6;
    const flash = Math.max(blink, mastRing, wheelKick);
    hatchView.bulb.uniforms.uGlow.value = 0.4 + 1.4 * flash;
    (hatchView.halo.material as THREE.SpriteMaterial).opacity = 0.25 + 0.75 * flash;
    view.beaconGroup.visible = edgeOpen("beacon", "moon");
    view.guide.group.visible = view.beaconGroup.visible;
    if (view.guide.group.visible) view.guide.update(time, reducedMotion, found.has("jugs") ? 0.5 : 1);
    view.beaconSweep.rotation.y = view.sweepHome + (reducedMotion ? 0 : (time * Math.PI * 2) / BEACON.sweep.turn);
    for (const beam of [hatchView.beam, pad.beam, view.beacon, view.sweep]) {
      beam.uniforms.uTime.value = time;
      beam.uniforms.uPulse.value = reducedMotion ? 0 : 1;
    }
    const glowHome = Math.min(1, homeCharge / HOME.wait);
    view.home.ring.uniforms.uGlow.value = 0.3 + 1.6 * glowHome + (reducedMotion ? 0 : 0.15 * Math.sin(time * 2));
    view.home.beam.uniforms.uStrength.value = 0.35 + 1.6 * glowHome;
    view.home.beam.uniforms.uTime.value = time;
    view.home.beam.uniforms.uPulse.value = reducedMotion ? 0 : 1;
    hatchView.beam.uniforms.uStrength.value = hatch.phase === "closed" ? 1 : 0.45;
    view.beacon.uniforms.uStrength.value = found.has("jugs") ? 0.6 : 1.4;
    view.sweep.uniforms.uStrength.value = found.has("jugs") ? 0.7 : 1.5;
    const standing = mode === "play" && onPad() && character.grounded;
    const live = lockOpen("moon-pad");
    if (standing && !onPadBefore) {
      if (live) sound.tick();
      else {
        fizzle();
        padLock.padlock.rattle();
      }
    }
    onPadBefore = standing;
    sputter = Math.max(0, sputter - dt / 0.7);
    padPress += ((standing ? 1 : 0) - padPress) * Math.min(1, dt * 12);
    const wind = padCharge / PAD_WIND;
    pad.group.position.copy(padRest).addScaledVector(v(padUp), -0.07 * padPress - 0.08 * wind * wind);
    pad.ring.uniforms.uGlow.value = live ? 0.45 + 0.6 * padPress + 0.6 * wind + (reducedMotion ? 0 : 0.25 * Math.sin(time * (standing ? 9 : 3))) : 0.12 + sputter * (reducedMotion || Math.sin(time * 53) * Math.sin(time * 29) > 0 ? 1.1 : 0.05);
    pad.piece.visible = live;
    if (flagMark) {
      const drop = 1 - (1 - flagDrop) ** 2;
      flag.planted.group.position.copy(flagBase(flagMark)).addScaledVector(v(normalize(flagMark.pos)), 1.4 * (1 - drop));
    }
    if (rideFlag) {
      const drop = 1 - (1 - flagDrop) ** 2;
      const out = v(rideFlag.pos);
      flag.planted.group.position.copy(view.moonlet.position).addScaledVector(out, RIDE_FLAG + 1.4 * (1 - drop));
      flag.planted.group.quaternion.copy(surfaceFrame(rideFlag.pos, rideFlag.fwd));
    }
    if (refusal) {
      refusal.t += dt;
      const r = refusal;
      const g = flag.planted.group;
      g.visible = true;
      const u = Math.min(1, r.t / REFUSAL);
      const drop = Math.min(1, r.t / 0.12);
      const lift = r.kind === "bounce" ? 0.9 * (1 - drop * drop) + (u > 0.17 ? 0.6 * Math.sin(Math.PI * Math.min(1, (u - 0.17) / 0.6)) : 0) : -4.5 * r.t * r.t;
      const right = v(cross(r.fwd, a(r.up)));
      g.position.copy(r.at).addScaledVector(r.up, lift + 0.25);
      g.quaternion.copy(surfaceFrame(a(r.up), r.fwd)).premultiply(new THREE.Quaternion().setFromAxisAngle(right, (r.kind === "bounce" ? -1.4 : -2.5) * Math.max(0, u - 0.15)));
      if (u >= 1) {
        refusal = null;
        restoreFlag();
      }
    }
    flag.held.group.visible = !flagMark && !rideFlag && !refusal && mode === "play" && !grabber.held && !pocket.held();
    const halfW = 0.85 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const small = camera.aspect < 1 ? 0.8 : 1;
    flag.held.group.scale.setScalar(HELD_FLAG * small);
    flag.held.group.position.set(halfW - (camera.aspect < 1 ? 0.42 : 0.25) * small, character.grounded ? -0.6 : -0.63, -0.85);
    flag.held.group.rotation.set(0.1, 0.35, -0.42);
    dust.update(dt);
  };

  const place = () => {
    const feet = a(character.feet);
    if (aloft()) return "loft";
    if (angleBetween(normalize(feet), view.footDir) * RADIUS < 3) return "rope";
    if (distance(feet, hatchBase) < 5) return "hatch";
    if (angleBetween(normalize(feet), padUp) * RADIUS < 3) return "pad";
    if (angleBetween(normalize(feet), normalize(view.signBase)) * RADIUS < 9) return "henge";
    if (angleBetween(normalize(feet), SPAWN) * RADIUS < 4) return "landing";
    return "";
  };

  const writeStatus = () => {
    if (!hud) return;
    const ds = hud.root.dataset;
    const dir = aim();
    const s: Record<string, string | number | boolean> = {
      mode,
      grounded: character.grounded,
      jumps: character.jumps,
      walked: Math.floor(walked),
      hatch: hatch.phase,
      wheel: (Math.abs(hatch.wheel) / (Math.PI * 2)).toFixed(2),
      flag: onMast() ? "mast" : flagMark ? "planted" : rideFlag ? "moonlet" : refusal ? refusal.kind : "held",
      plants,
      refusals,
      refused: refusedOn,
      tags,
      home: mode === "home" ? "rising" : homeCharge > 0 ? homeCharge.toFixed(1) : homeArmed ? "armed" : "",
      prints: prints.count,
      thrown: thrown.toFixed(1),
      kicks,
      riding,
      climb: mantle ? "mantle" : climbing ? "rungs" : "",
      pod: podMark ? "landed" : "",
      armed: mode === "play" && onPad() && character.grounded ? 1 : "",
      hops: padHops,
      sputters,
      ring: pad.piece.visible ? "whole" : "gap",
      beacon: view.beaconGroup.visible ? 1 : "",
      guide: view.guide.group.visible ? view.guide.points.length : "",
      place: place(),
      found: [...found].sort().join(" "),
      look: [dir.x, dir.y, dir.z].map((n) => n.toFixed(2)).join(" "),
      aim: look.centered ? "center" : "cursor",
      pos: a(character.feet).map((n) => n.toFixed(1)).join(" "),
      hover: interact.hovered?.id ?? "",
      held: grabber.held?.name ?? "",
      lit: lit.filter(Boolean).length,
    };
    ds.ready = "1";
    ds.frame = String(frameCount);
    for (const [k, value] of Object.entries(s)) {
      const str = String(value);
      if (ds[k] !== str) ds[k] = str;
    }
  };

  const onKey = (e: KeyboardEvent) => {
    sound.unlock();
    if (e.code === "KeyQ" && !e.repeat && grabber.held) grabber.release();
  };
  ctx.listen("keydown", onKey);
  ctx.listen("pointerdown", sound.unlock);
  ctx.listen("pagehide", persist);

  let touchShown = true;
  const frame = (dt: number) => {
    let left = dt;
    do {
      const h = Math.min(left, SLICE);
      left -= h;
      if (slice(h)) return;
    } while (left > 1e-6);
  };
  const slice = (dt: number): boolean => {
    time += dt;
    frameCount++;
    for (let i = later.length - 1; i >= 0; i--) {
      if (later[i].at > time) continue;
      later[i].run();
      later.splice(i, 1);
    }
    if ((mode === "play") !== touchShown) {
      touchShown = mode === "play";
      touch.show(touchShown);
    }
    if (simulate(dt)) return true;

    if (mode === "play") {
      const at = place();
      if (at === "henge") seen.add("henge");
      if (at === "hatch") seen.add("hatch");
      if (onPad() && character.grounded) seen.add("pad");
    }

    if (mode === "intro") {
      controls.read(introInput);
      introHurry ||= introInput.x !== 0 || introInput.z !== 0 || introInput.jump;
    }
    placeCamera(dt, introHurry);
    if (mode === "launch" && 0.5 * LAUNCH(reducedMotion) * launchT * launchT >= PAD_EXIT) {
      const lift = character.eye(1, eye).sub(character.feet);
      const pose = { position: a(camera.position.clone().sub(lift)), look: a(camera.getWorldDirection(new THREE.Vector3())), velocity: a(v(padUp).multiplyScalar(LAUNCH(reducedMotion) * launchT)) };
      if (ctx.cross("moon-pad", pose, "ride")) return true;
    }
    beacon.frame();
    finds.frame(dt);
    if (neighbor.frame(dt)) return true;
    hatchLock.frame(dt);
    padLock.frame(dt);
    placeProps(dt);
    sky();
    writeStatus();
    saveTimer += dt;
    if (saveTimer > 4) {
      saveTimer = 0;
      persist();
    }
    return false;
  };
  const sky = () => {
    stars.update(time, camera, renderer.getPixelRatio(), Math.min(1, Math.max(0, (260 - camera.position.length()) / 120)));
    dust.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };

  const probe = {
    face(p: number[]) {
      character.eye(1, eye);
      const d = new THREE.Vector3(p[0], p[1], p[2]).sub(eye);
      const up = character.up;
      character.forward.copy(d).projectOnPlane(up).normalize();
      character.yaw = 0;
      look.set(0, Math.atan2(d.dot(up), d.clone().projectOnPlane(up).length()));
    },
    stand(p: number[], toward: number[]) {
      const feet = new THREE.Vector3(p[0], p[1], p[2]);
      stand(feet, a(new THREE.Vector3(toward[0], toward[1], toward[2]).sub(feet)), 0);
    },
    loose: (kind: "rock" | "jug", i: number) => physics.loose.filter((l) => l.kind === kind)[i]?.body.position.toArray(),
    drop(kind: "rock" | "jug", i: number, p: number[]) {
      const b = physics.loose.filter((l) => l.kind === kind)[i].body;
      b.teleport(new THREE.Vector3(p[0], p[1], p[2]), b.quaternion);
      b.wake();
    },
    wheel: () => hatchView.wheel.getWorldPosition(new THREE.Vector3()).toArray(),
    turned: () => hatch.wheel,
    depth: () => inTube().depth,
    cam: () => [...camera.position.toArray(), ...camera.quaternion.toArray(), ...character.feet.toArray(), ...character.body.velocity.toArray()],
    mast: () => [...a(mastBase), ...mastAway],
    screen(p: number[]) {
      const q = new THREE.Vector3(p[0], p[1], p[2]).project(camera);
      return [((q.x + 1) / 2) * renderer.domElement.clientWidth, ((1 - q.y) / 2) * renderer.domElement.clientHeight];
    },
    pod: (h: Handoff) => podIn(h),
    shaft: (h: Handoff) => {
      release("moon-hatch");
      Object.assign(hatch, createHatch("open"));
      physics.setLid(false);
      onRungs(h);
    },
    finds: () => finds.probe(),
    neighbor: () => neighbor.probe(),
    moonlet: () => [...physics.moonletBody.position.toArray(), ...physics.moonletBody.velocity.toArray()],
    guide: () => view.guide.points,
    signBase: () => [...view.signBase],
    card: (p: number[]) => card.localToWorld(new THREE.Vector3(p[0], p[1], p[2])).toArray(),
    cardSize: () => [stars.cardSize.width, stars.cardSize.height],
    prints: () => [prints.mesh, view.trail.mesh],
    surface: () => view.surface,
    glint: () => ({ on: glintOn ? physics.loose.find((l) => l.body === glintOn)?.index ?? -1 : null, shown: view.glint.visible ? view.glint.material.opacity : 0 }),
    loft: () => ({ arrive: loftArrive.toArray(), grip: loft.grip.getWorldPosition(new THREE.Vector3()).toArray(), foot: view.foot.grip.getWorldPosition(new THREE.Vector3()).toArray(), end: loftEnd.toArray(), up: loftUp.toArray() }),
  };
  const onRungs = (h: Handoff) => {
    const pose = absolute(frameOf("shaft", "moon"), h);
    stand(v(pose.position), pose.look, Math.asin(Math.max(-1, Math.min(1, dot(pose.look, normalize(pose.position))))));
    character.body.velocity.copy(v(pose.velocity));
    mode = "play";
    safe = rimHere();
    seen.add("hatch");
    closeAfterClimb = true;
    climbing = h.phase === "climb";
    character.fly(climbing);
    rungAt = inTube().depth;
    hud?.started();
  };
  const enter = (entry: Entry) => {
    look.pitchRange = [-1.5, 1.5];
    if (import.meta.env.DEV) (window as unknown as { __moon: typeof probe }).__moon = probe;
    sound.listen(ear);
    if (entry.kind === "cold") look.set(0, restPitch);
    else if (entry.h.edge === "moon-pad") descend(entry.h);
    else if (entry.h.edge === "pod") podIn(entry.h);
    else if (entry.h.edge === "neighbor-door") {
      neighbor.arrive(entry.h);
      mode = "play";
    } else onRungs(entry.h);
  };

  yield;
  return {
    scene,
    clear: "#05070f",
    feet: () => character.feet,
    enter,
    leave() {
      persist();
      finds.leave();
      neighbor.leave();
      grabber.release();
      character.hideShadow();
      touchShown = true;
      touch.show(true);
      if (import.meta.env.DEV && (window as unknown as { __moon?: unknown }).__moon === probe) delete (window as unknown as { __moon?: unknown }).__moon;
    },
    frame,
    longestFrame: LONGEST_FRAME,
    idle(dt) {
      time += dt;
      neighbor.idle(dt);
      view.shoal.update(time, reducedMotion);
      sky();
    },
    intercept,
    quietCapture: true,
    neighbour(id, ready) {
      if (id !== "galaxy") return;
      stars.far.visible = !ready;
      view.shoal.group.visible = !ready;
    },
    attach(h) {
      hud = h as Hud | null;
      if (hud && mode === "play") hud.started();
    },
    after() {
      if (!pendingLeave || !alive || !hud) return;
      const { route, h } = pendingLeave;
      persist();
      alive = false;
      hud.handoff(route, h);
    },
    pause(hidden) {
      if (hidden) {
        sound.suspend();
        persist();
      } else sound.resume();
    },
    dispose() {
      if (alive) persist();
      alive = false;
      offImpact();
      finds.dispose();
      neighbor.dispose();
      hatchLock.dispose();
      padLock.dispose();
      beacon.dispose();
      grabber.release();
      character.dispose();
      physics.dispose();
      world.clear();
      if (import.meta.env.DEV && (window as unknown as { __moon?: unknown }).__moon === probe) delete (window as unknown as { __moon?: unknown }).__moon;
      dust.dispose();
      prints.dispose();
      view.moonletShade.dispose();
      disposeScene(scene);
    },
  };
}
