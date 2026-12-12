import * as THREE from "three";
import { CharacterController, Grabber, type Body } from "../../engine/physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../../engine/look";
import { createInteract } from "../../engine/interact";
import { REACH } from "../../engine/reach";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { HATCH_SPEC, closeHatch, createHatch, isPassable, stepHatch, turnWheel } from "./hatch";
import { createMoonlet } from "./moonlet";
import { PLAYER, createMoonPhysics } from "./physics";
import { SAVED_PRINTS, load, store, storeHere, type Here, type Mark } from "./save";
import { cardFonts } from "./scene/card";
import { plant, frame as surfaceFrame } from "./scene/props";
import type { Sound } from "./sound";
import { CARD_DIR, HATCH, HENGE, PAD, RADIUS, SPAWN, SPAWN_HEADING, surfaceRadius } from "./terrain";
import { addScaled, angleBetween, cross, distance, dot, headingTowards, length, normalize, rotateAround, scale, sub, surfacePoint, tangent, type V3 } from "./vec";
import { buildWorld, disposeScene } from "./world";
import { createSky } from "./sky/hop";
import { dissolve, still, type Handoff } from "../../engine/handoff";
import { absolute, basis, frameOf, relative } from "../../engine/portals";
import { createBeaconRide } from "../lighthouse/beacon";

export type Mode = "intro" | "play" | "launch" | "descend" | "pod" | "line";
export type Arrival = { kind: "space" } | { kind: "resume"; here: Here } | { kind: "handoff"; h: Handoff };

export interface Hud {
  toast(text: string, key?: string): void;
  fade(color: string, opacity: number, ms: number): void;
  started(): void;
}

export interface MoonOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  arrival: Arrival;
  sound: Sound;
  hud: Hud;
  navigate(path: string): void;
  handoff(route: string, h: Handoff): void;
}

const PAD_ZONE = 1.3;
const SHAFT_HANDOFF = 3.1;
const PAD_EXIT = 60;
const POD_TILT = 0.7;
const POD_SEAT = new THREE.Vector3(0, 1.15, -0.2);
const POD_TOUCH = 2;
const CLIMB_PITCH = Math.PI / 2;
const CLIMB_SPEED = 0.44;
const ALOFT = 200;
const LINE_TIME = 9;
const LINE_JOIN = 0.8;
const STRIDE = 0.85;
const HELD_FLAG = 0.22;
const GOALS = ["flag", "kick", "ride", "pad", "jugs", "hatch"] as const;
type Goal = (typeof GOALS)[number];

const v = (x: V3) => new THREE.Vector3(x[0], x[1], x[2]);
const a = (x: THREE.Vector3): V3 => [x.x, x.y, x.z];
const meters = (n: number) => `${Math.max(1, Math.round(n))} m`;

export function startMoon(o: MoonOptions) {
  const { root, canvas, reducedMotion, sound, hud } = o;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor("#05070f");
  const view = buildWorld(reducedMotion, root.clientWidth < root.clientHeight ? "tall" : "wide");
  const { scene, camera, sky: stars, hatch: hatchView, pad, flag, towers, dust, prints, loft } = view;
  const hand = carryPocket(scene, camera);

  const hatchUp = normalize(HATCH);
  const hatchBase = scale(hatchUp, surfaceRadius(hatchUp));
  const rimOut = scale(hatchView.hingeDir, -1);
  const arrival = o.arrival;
  const shaftArrival = arrival.kind === "handoff" && arrival.h.edge === "shaft";
  const hatch = createHatch(shaftArrival || (arrival.kind === "resume" && arrival.here.hatch) ? "open" : "closed");
  const moonlet = createMoonlet();
  const physics = createMoonPhysics(view, moonlet);
  const { world } = physics;
  physics.setLid(!isPassable(hatch));
  const padUp = normalize(PAD);
  const padBase = scale(padUp, surfaceRadius(padUp));

  const saved = load();
  saved.prints.forEach((p) => prints.add(p.pos, p.fwd));
  let flagMark: Mark | null = saved.flag;
  let podMark: Mark | null = saved.pod;
  const showPod = (mark: Mark) => {
    plant(view.pod.group, mark.pos, mark.fwd);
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
  const lit = towers.map(() => found.has("jugs"));
  let flagDrop = 1;
  let dirty = false;

  const aspect = Math.max(1, root.clientWidth) / Math.max(1, root.clientHeight);
  const startHeading = aspect < 1 ? headingTowards(SPAWN, CARD_DIR) : SPAWN_HEADING;
  const ground = (dir: V3) => v(scale(normalize(dir), surfaceRadius(normalize(dir))));
  const rimSpot = (arc: number) => surfacePoint(hatchUp, rimOut, arc / RADIUS);

  const look = new Look({ pitchRange: [-1.5, 1.5] });
  const controls = new Controls();
  const touch = createTouchControls(root, controls);
  const binding = bindLook(canvas, look, { controls, claim: touch.claim });
  const character = new CharacterController(world, { position: ground(SPAWN), up: v(SPAWN), forward: v(startHeading), shadow: scene, ...PLAYER });
  const grabber = new Grabber(world, character.body);

  const stand = (feet: THREE.Vector3, fwd: V3, pitch: number, up = feet.clone().normalize()) => {
    character.teleport(feet.clone().addScaledVector(up, 0.02), up);
    character.forward.copy(v(fwd)).projectOnPlane(up).normalize();
    character.yaw = 0;
    look.set(0, pitch);
  };

  let mode: Mode = "intro";
  let descent: { alt: number; side: V3; time: number; t: number } | null = null;
  const podFrame = frameOf("pod", "moon");
  const podUp = v(podFrame.up);
  const podFwd = v(podFrame.forward);
  const podRight = v(basis(podFrame).right);
  const podOut = scale(podFrame.forward, -1);
  const podSite = ground(podFrame.up);
  const podUpright = surfaceFrame(podFrame.up, podOut);
  const podTilted = new THREE.Quaternion().setFromAxisAngle(podRight, -POD_TILT).multiply(podUpright);
  let podRide: { time: number; t: number; after: number; start: V3; vel: V3; look: THREE.Quaternion; from: { pos: THREE.Vector3; quat: THREE.Quaternion } | null } | null = null;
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
    const pose = absolute(frameOf("moon-pad", "moon"), arrival.h);
    const rel = sub(pose.position, padBase);
    const alt = Math.max(0.5, dot(rel, padUp));
    stand(v(padBase), pose.look, Math.asin(Math.max(-1, Math.min(1, dot(pose.look, padUp)))));
    const speed = Math.max(1, -dot(pose.velocity, padUp));
    descent = { alt, side: tangent(rel, padUp), time: reducedMotion ? 0.4 : Math.min(6, Math.max(1.2, (2 * alt) / speed)), t: 0 };
    mode = "descend";
  } else if (arrival.kind === "handoff" && arrival.h.edge === "pod") {
    stand(ground(addScaled(a(podSite), podOut, 1.7)), podOut, -0.1);
    if (reducedMotion) {
      podMark = { pos: a(podSite), fwd: podOut };
      showPod(podMark);
      mode = "play";
    } else {
      const pose = absolute(podFrame, arrival.h);
      const eye = v(pose.position);
      const local = (x: THREE.Vector3): V3 => [x.dot(podRight), x.dot(podUp), x.dot(podFwd)];
      const start = local(eye.clone().sub(POD_SEAT.clone().applyQuaternion(podTilted)).sub(podSite));
      const vel = local(v(pose.velocity));
      const facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, eye.clone().add(v(pose.look)), new THREE.Vector3(0, 1, 0).applyQuaternion(podTilted)));
      const time = Math.min(12, Math.max(3, (1.1 * start[1]) / Math.max(8, -vel[1])));
      podRide = { time, t: 0, after: 0, start, vel, look: podTilted.clone().invert().multiply(facing), from: null };
      mode = "pod";
    }
  } else if (shaftArrival) {
    const pose = absolute(frameOf("shaft", "moon"), arrival.h);
    const feet = v(pose.position);
    stand(feet, pose.look, Math.asin(Math.max(-1, Math.min(1, dot(pose.look, normalize(pose.position))))));
    character.body.velocity.copy(v(pose.velocity));
    mode = "play";
  } else if (arrival.kind === "handoff" && arrival.h.edge === "beacon") {
    mode = "play";
  } else {
    stand(ground(SPAWN), startHeading, 0);
    if (reducedMotion) mode = "play";
  }
  const rimHere = (): Here => ({ pos: scale(rimSpot(2.4), RADIUS), fwd: rimOut, pitch: -0.35, hatch: true });
  const doorArrival = arrival.kind === "handoff" && arrival.h.edge === "stage-door";
  let safe: Here = arrival.kind === "resume" ? arrival.here : shaftArrival ? rimHere() : doorArrival ? loftHere() : { pos: scale(SPAWN, RADIUS), fwd: startHeading, pitch: 0, hatch: false };
  if (shaftArrival) seen.add("hatch");
  const beacon = createBeaconRide({
    world,
    character,
    look,
    base: v(view.signBase),
    up: v(normalize(HENGE)),
    playing: () => mode === "play",
    arrival: arrival.kind === "handoff" && arrival.h.edge === "beacon" ? arrival.h : null,
    fade: hud.fade,
    leave: (h) => o.handoff("/lighthouse", h),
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
  let closeAfterClimb = shaftArrival;
  if (shaftArrival && arrival.h.phase === "climb") {
    climbing = true;
    character.fly(true);
  }
  let pendingLeave: { route: string; h: Handoff } | null = null;
  let line: { down: boolean; t: number; from: { pos: THREE.Vector3; quat: THREE.Quaternion }; settle: { pos: THREE.Vector3; quat: THREE.Quaternion } | null; after: number } | null = null;
  let launchT = 0;
  let wheelKick = 0;
  let padPress = 0;
  let lastPrint: V3 | null = null;
  let onPadBefore = false;
  const padRest = pad.group.position.clone();
  let mastRing = 0;
  let closeTimer = -1;
  let riding = false;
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
  const onMast = () => !!flagMark && distance(flagMark.pos, mastFlag) < 0.3;
  const flagBase = (m: Mark) => {
    if (distance(m.pos, mastFlag) < 0.3) return v(m.pos);
    const up = normalize(m.pos);
    return v(scale(up, surfaceRadius(up)));
  };

  const restoreFlag = () => {
    flag.planted.group.visible = !!flagMark;
    if (flagMark) {
      flag.planted.group.position.copy(flagBase(flagMark));
      flag.planted.group.quaternion.copy(surfaceFrame(normalize(flagMark.pos), flagMark.fwd));
    }
  };
  restoreFlag();

  const plantFlag = () => {
    if (flagMark || mode !== "play" || !character.grounded) return false;
    if (character.ground?.mesh !== physics.ground) return false;
    const hit = world.raycast(camera.position, aim(), REACH, () => false);
    const aimed = hit && hit.mesh === physics.ground && hit.normal.dot(hit.point.clone().normalize()) > 0.8 && hit.point.distanceTo(character.feet) > 0.9;
    const point = aimed ? hit.point : character.feet.addScaledVector(character.heading(), 1.6);
    const up = point.clone().normalize();
    const at = a(point);
    if (distance(at, hatchBase) < 2.6 || angleBetween(normalize(at), padUp) * RADIUS < 2.2 || distance(at, view.moundBase) < 1.5) return false;
    const away = normalize(tangent(a(point.clone().sub(character.feet)), a(up)));
    flagMark = { pos: scale(a(up), surfaceRadius(a(up))), fwd: rotateAround(away, a(up), 0.5) };
    flagDrop = 0;
    restoreFlag();
    dust.emit(flagMark.pos, a(up), 22, 1.4, 1.1);
    sound.plant();
    dirty = true;
    complete("flag");
    return true;
  };

  const spinWheel = (angle: number) => {
    const before = Math.floor(Math.abs(hatch.wheel) / (Math.PI / 2));
    const applied = turnWheel(hatch, angle);
    if (Math.floor(Math.abs(hatch.wheel) / (Math.PI / 2)) !== before) sound.wheel();
    return applied;
  };

  const throwHeld = () => {
    const b = grabber.throw(aim().clone(), character.up);
    if (!b) return;
    sound.whoosh(0.3);
    const l = physics.loose.find((x) => x.body === b);
    if (l?.kind === "rock") kicked = { body: b, from: a(b.position.clone().normalize()), t: 0 };
  };

  const interact = createInteract({
    root,
    surface: canvas,
    camera,
    look,
    intercept: (source) => {
      sound.unlock();
      if (mode !== "play") return true;
      if (grabber.held) {
        if (source !== "key") throwHeld();
        return true;
      }
      if (interact.hovered) return false;
      return plantFlag();
    },
  });

  const grab = (body: Body, point: THREE.Vector3) => {
    if (grabber.held) return;
    character.eye(world.alpha, eye);
    if (grabber.grab(body, point, eye)) sound.kick(1);
  };

  const offTargets: (() => void)[] = [];
  physics.loose.forEach((l, i) =>
    offTargets.push(interact.register({ id: `${l.kind}-${i}`, label: l.kind === "jug" ? "Water jug" : "Rock", object: l.object, enabled: () => !l.body.held && !grabber.held, act: () => grab(l.body, l.body.position.clone()) })),
  );
  offTargets.push(
    interact.register({
      id: "flag",
      label: "Your flag",
      object: flag.planted.group,
      enabled: () => !!flagMark && !grabber.held,
      act: () => {
        flagMark = null;
        restoreFlag();
        sound.kick(2);
        dirty = true;
      },
    }),
    interact.register({
      id: "dust",
      label: "Moon dust",
      object: view.mound,
      enabled: () => !grabber.held,
      act: () => {
        sound.plant();
        moundVel = reducedMotion ? 0 : -4;
        pocket.give("moon-dust");
      },
    }),
    interact.register({
      id: "mast",
      label: "Lamp post",
      object: hatchView.post,
      enabled: () => !grabber.held && !onMast(),
      act: () => {
        if (!flagMark && mode === "play") {
          flagMark = { pos: mastFlag, fwd: mastAway };
          flagDrop = 0;
          restoreFlag();
          sound.latch();
          dirty = true;
          complete("flag");
          return;
        }
        mastRing = 1;
        sound.clang(0.35);
      },
    }),
    interact.register({
      id: "wheel",
      label: "Wheel",
      object: hatchView.wheel,
      enabled: () => hatch.phase === "closed",
      grip: {
        motion: { kind: "turn", axis: v(hatchUp), center: hatchView.wheel.getWorldPosition(new THREE.Vector3()) },
        start: () => {
          wheelKick = 1;
          sound.creak();
          dust.emit(addScaled(hatchBase, hatchUp, 0.5), hatchUp, 5, 0.4, 0.3);
        },
        move: (angle) => -spinWheel(-angle),
      },
    }),
  );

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
      hud.fade("#05070f", 1, 200);
      later.push({
        at: time + 0.25,
        run: () => {
          landLine(down);
          mode = "play";
          hud.fade("#05070f", 0, 300);
        },
      });
      return;
    }
    sound.whoosh(LINE_TIME * 0.8);
    line = { down, t: 0, from: { pos: camera.position.clone(), quat: camera.quaternion.clone() }, settle: null, after: 0 };
  };
  offTargets.push(
    interact.register({ id: "line-top", label: "Fly line", object: loft.grip, enabled: () => mode === "play" && aloft() && !grabber.held, act: () => ride(true) }),
    interact.register({ id: "line-foot", label: "Fly line", object: view.foot.grip, enabled: () => mode === "play" && !aloft() && !grabber.held, act: () => ride(false) }),
  );

  const sky = createSky({
    world,
    owner: physics.fields.owner,
    character,
    scene,
    camera,
    interact,
    reducedMotion,
    sound,
    fade: hud.fade,
    grab,
    face: (yaw, pitch) => look.set(yaw, pitch),
  });

  const lightTower = (index: number, strength: number) => {
    const t = towers[index];
    t.glow.uniforms.uGlow.value = 1.4 + 0.6 * Math.min(1, strength);
    sound.jug(t.note);
    seen.add("henge");
    if (lit[index]) return;
    lit[index] = true;
    dirty = true;
    if (lit.every(Boolean)) {
      later.push({ at: time + 0.5, run: () => sound.tune() });
      complete("jugs");
    }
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
          sound.kick(imp.speed * 0.6);
        }
        if (other === character.body && imp.speed > 1.5) {
          kicks++;
          kicked = { body: self, from: a(self.position.clone().normalize()), t: 0 };
          complete("kick");
        }
      }
      if (other === physics.moonletBody) sound.knock();
    }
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
    store({ prints: prints.ordered().slice(-SAVED_PRINTS), flag: flagMark, pod: podMark, found: [...found], seen: [...seen], best });
  };

  const leave = (path: string) => {
    if (!alive) return;
    persist();
    alive = false;
    o.navigate(path);
  };

  const onPad = () => angleBetween(a(character.feet.normalize()), padUp) * RADIUS < PAD_ZONE && character.feet.length() < surfaceRadius(padUp) + 1.2;

  const before = () => {
    const feet = character.feet;
    const up = a(character.up);
    if (character.jumps !== jumped) {
      jumped = character.jumps;
      if (mode === "play" && onPad()) {
        complete("pad");
        startLaunch();
      }
      sound.jump();
      if (sky.where === "moon" && !aloft()) dust.emit(a(feet), up, 6, 0.8, 0.5);
    }
    if (character.landed !== landed) {
      landed = character.landed;
      if (fallSpeed > 0.6) {
        const k = Math.min(1, fallSpeed / 7);
        if (sky.where === "moon" && !aloft()) dust.emit(a(feet), up, Math.round(8 + 30 * k), 0.8 + 2 * k, 0.5 + k);
        sound.land(fallSpeed);
      }
      if (closeAfterClimb && !climbing && character.grounded) {
        closeAfterClimb = false;
        closeTimer = 0.35;
      }
    }
    fallSpeed = character.grounded ? 0 : Math.max(0, -character.body.velocity.dot(character.up));
  };

  const prev = character.feet;
  const walk = () => {
    const feet = character.feet;
    const moved = feet.distanceTo(prev);
    prev.copy(feet);
    if (!character.grounded || moved > 1) return;
    if (mode === "play" && character.ground?.mesh === physics.ground) safe = { ...safe, pos: a(feet), fwd: a(character.heading()) };
    stride += moved;
    walked += moved;
    if (stride < STRIDE) return;
    stride = 0;
    footSide = -footSide;
    sound.step();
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
      sound.step();
    }
    if (tube.depth < 0.6 && input.z * (down ? -1 : 1) > 0) mantle = 1;
  };

  const simulate = (dt: number) => {
    const playing = mode === "play";
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    if (playing) controls.read(character.input);
    else Object.assign(character.input, { x: 0, z: 0, run: false, jump: false });
    climb();
    if (interact.gripping && interact.hovered?.id === "wheel") {
      spinWheel(character.input.x * dt * 2.4);
      wheelKick = Math.max(wheelKick, 0.3);
      Object.assign(character.input, { x: 0, z: 0, run: false, jump: false });
    }
    if (!aloft()) sky.step(dt);
    physics.keep(dt);
    if (grabber.held) {
      character.eye(world.alpha, eye);
      grabber.aim(eye, aim());
    }
    world.step(dt);
    world.sync();
    before();
    walk();

    riding = character.grounded && character.ground?.body === physics.moonletBody;
    if (riding) complete("ride");

    const tube = inTube();
    if (mode === "play" && !pendingLeave && isPassable(hatch) && tube.depth > SHAFT_HANDOFF && tube.radial < 1 && character.body.velocity.dot(character.up) < 0) {
      safe = rimHere();
      pendingLeave = {
        route: "/vault",
        h: {
          edge: "shaft",
          phase: climbing ? "climb" : "fall",
          ...relative(frameOf("shaft", "moon"), { position: a(character.feet), look: a(camera.getWorldDirection(new THREE.Vector3())), velocity: a(character.body.velocity) }),
        },
      };
    }
    if (mode === "play" && !pendingLeave && aloft() && loft.door(character.feet.applyMatrix4(loftInverse))) {
      safe = loftHere();
      pendingLeave = { route: "/", h: still("stage-door") };
    }
    if (mode === "launch") launchT += dt;

    if (kicked) {
      kicked.t += dt;
      const b = kicked.body;
      if ((b.sleeping && kicked.t > 0.3) || kicked.t > 8) {
        const went = angleBetween(kicked.from, a(b.position.clone().normalize())) * RADIUS;
        kicked = null;
        if (went >= 1.5) {
          complete("kick");
          const record = went > best + 0.5 && best > 0;
          best = Math.max(best, went);
          dirty = true;
          hud.toast(record ? `That one went ${meters(went)}. A new best.` : `That one went ${meters(went)}.`, "kick");
        }
      }
    }

    if (closeTimer > 0) {
      closeTimer -= dt;
      if (closeTimer <= 0) closeHatch(hatch);
    }
    for (const e of stepHatch(hatch, dt)) {
      if (e.type === "unlock") {
        sound.latch();
        sound.creak();
        complete("hatch");
      }
      if (e.type === "slam" && e.strength > 0.6) {
        sound.clang(e.strength);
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
      pod.position.copy(podSite).addScaledVector(podRight, at(0)).addScaledVector(podUp, at(1)).addScaledVector(podFwd, at(2));
      pod.quaternion.slerpQuaternions(podTilted, podUpright, smooth(0.15, 0.6, u));
      view.pod.flame.visible = u > 0.5;
      view.pod.hinge.rotation.y = 0;
      const centre = pod.position.clone().addScaledVector(podUp, 0.9);
      const eye = POD_SEAT.clone().applyQuaternion(pod.quaternion).add(pod.position);
      const inside = pod.quaternion.clone().multiply(ride.look);
      const chase = pod.position.clone().addScaledVector(podUp, 2.5 + 1.5 * u).addScaledVector(podRight, 2.2 + 1.5 * u).add(v(scale(podOut, 1.5 + 1.5 * u)));
      const chaseQ = new THREE.Quaternion().setFromRotationMatrix(lookAt.lookAt(chase, centre, podUp));
      const b = smooth(1, 2.6, ride.t);
      camera.position.lerpVectors(eye, chase, b);
      camera.quaternion.slerpQuaternions(inside, chaseQ, b);
      pod.visible = camera.position.distanceTo(centre) > 1.4;
      camera.fov = fieldOfView();
      camera.updateProjectionMatrix();
      if (u < 1) return;
      podMark = { pos: a(podSite), fwd: podOut };
      dirty = true;
      showPod(podMark);
      view.pod.hinge.rotation.y = 0;
      dust.emit(podMark.pos, podFrame.up, 90, 4.5, 2.2);
      sound.land(9);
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
    hud.started();
  };

  const ropeTop = () => card.localToWorld(loft.top.clone());
  const rideLine = (dt: number, r: NonNullable<typeof line>) => {
    if (!r.settle) {
      r.t += dt;
      const u = Math.min(1, r.t / LINE_TIME);
      const e = u * u * u * (u * (u * 6 - 15) + 10);
      const top = ropeTop();
      const span = top.distanceTo(footAnchor);
      const high = 1.4 / span;
      const low = 1 - 0.4 / span;
      const w = r.down ? high + (low - high) * e : low + (high - low) * e;
      const up = loftUp.clone().lerp(footUp, w).normalize();
      const at = top.clone().lerp(footAnchor, w).addScaledVector(loftSide, 0.35);
      const target = r.down ? footAnchor.clone().addScaledVector(v(footFacing), 30) : loftArrive.clone().addScaledVector(loftUp, 1.6);
      const join = Math.min(1, r.t / LINE_JOIN);
      const j = join * join * (3 - 2 * join);
      camera.position.lerpVectors(r.from.pos, at, j);
      camera.quaternion.slerpQuaternions(r.from.quat, new THREE.Quaternion().setFromRotationMatrix(lookAt.lookAt(at, target, up)), j);
      camera.fov = fieldOfView();
      camera.updateProjectionMatrix();
      if (u < 1) return;
      r.settle = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
      landLine(r.down);
      return;
    }
    r.after += dt;
    const k = Math.min(1, r.after / LINE_JOIN);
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
        hud.started();
      }
      return;
    }
    character.place(camera, look.pitch, world.alpha, dt, { fov: fieldOfView() + sky.kick, reduced: reducedMotion });
    if (mode === "pod" && podRide) {
      ridePod(dt, podRide);
      return;
    }
    if (mode === "line" && line) {
      rideLine(dt, line);
      return;
    }
    const up = v(padUp);
    if (mode === "launch") {
      const accel = reducedMotion ? 40 : 10;
      const alt = 0.5 * accel * launchT * launchT;
      camera.position.addScaledVector(up, alt);
      if (alt >= PAD_EXIT && !pendingLeave)
        pendingLeave = {
          route: "/galaxy",
          h: {
            edge: "moon-pad",
            ...relative(frameOf("moon-pad", "moon"), { position: a(character.feet.addScaledVector(up, alt)), look: a(camera.getWorldDirection(new THREE.Vector3())), velocity: a(up.clone().multiplyScalar(accel * launchT)) }),
          },
        };
    }
    if (mode === "descend" && descent) {
      descent.t += dt;
      const k = (1 - Math.min(1, descent.t / descent.time)) ** 2;
      camera.position.addScaledVector(up, descent.alt * k).add(v(scale(descent.side, k)));
      if (descent.t >= descent.time) {
        descent = null;
        mode = "play";
        hud.started();
        sound.land(4);
        dust.emit(padBase, padUp, 24, 1.6, 1);
      }
    }
  };

  const stationSpin = new THREE.Vector3(0, 1, 0);
  const placeProps = (dt: number) => {
    view.rope.span(ropeTop(), footAnchor);
    if (!reducedMotion) view.station.group.rotateOnAxis(stationSpin, dt * 0.03);
    view.station.lights.forEach((l, i) => (l.material.opacity = reducedMotion ? 1 : 0.25 + 0.75 * Math.max(0, Math.sin(time * 1.7 + i * 1.6)) ** 6));
    view.moonlet.position.lerpVectors(physics.moonletBody.previous.position, physics.moonletBody.position, world.alpha);
    view.moonlet.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(v(normalize(moonlet.spin)), Math.hypot(...moonlet.spin) * dt));
    view.mound.scale.y = Math.max(0.8, 1 + moundSquash);
    view.sparkles.forEach((s, i) => s.scale.setScalar(reducedMotion ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * 0.8 + i * 2.1)) ** 3));
    const loose = hatch.phase === "closed" ? Math.abs(hatch.wheel) / (HATCH_SPEC.spinTurns * Math.PI * 2) : 0;
    wheelKick = Math.max(0, wheelKick - dt * 2.5);
    mastRing = Math.max(0, mastRing - dt * 1.2);
    const rattle = reducedMotion ? 0 : wheelKick * Math.sin(time * 38);
    hatchView.wheel.rotation.y = -hatch.wheel + rattle * 0.12;
    hatchView.pivot.rotation.z = -hatch.lid - (loose * 0.05 + Math.abs(rattle) * 0.02);
    hatchView.mast.rotation.x = reducedMotion ? 0 : mastRing * 0.08 * Math.sin(time * 14);
    const blink = reducedMotion || onMast() ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(time * (3.2 + loose * 10))) ** 6;
    const flash = Math.max(blink, mastRing, wheelKick);
    hatchView.bulb.uniforms.uGlow.value = 0.4 + 1.4 * flash;
    (hatchView.halo.material as THREE.SpriteMaterial).opacity = 0.25 + 0.75 * flash;
    for (const beam of [hatchView.beam, pad.beam, view.beacon]) {
      beam.uniforms.uTime.value = time;
      beam.uniforms.uPulse.value = reducedMotion ? 0 : 1;
    }
    hatchView.beam.uniforms.uStrength.value = hatch.phase === "closed" ? 1 : 0.45;
    view.beacon.uniforms.uStrength.value = found.has("jugs") ? 0.35 : 0.8;
    const standing = mode === "play" && onPad() && character.grounded;
    if (standing && !onPadBefore) sound.tick();
    onPadBefore = standing;
    padPress += ((standing ? 1 : 0) - padPress) * Math.min(1, dt * 12);
    pad.group.position.copy(padRest).addScaledVector(v(padUp), -0.07 * padPress);
    pad.ring.uniforms.uGlow.value = 0.45 + 0.6 * padPress + (reducedMotion ? 0 : 0.25 * Math.sin(time * (standing ? 9 : 3)));
    if (flagMark) {
      const drop = 1 - (1 - flagDrop) ** 2;
      flag.planted.group.position.copy(flagBase(flagMark)).addScaledVector(v(normalize(flagMark.pos)), 1.4 * (1 - drop));
    }
    flag.held.group.visible = !flagMark && mode === "play" && !grabber.held && !pocket.held();
    const halfW = 0.85 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const small = camera.aspect < 1 ? 0.8 : 1;
    flag.held.group.scale.setScalar(HELD_FLAG * small);
    flag.held.group.position.set(Math.min(0.36, halfW - 0.3 * small), character.grounded ? -0.5 : -0.53, -0.85);
    flag.held.group.rotation.set(0.1, 0.35, -0.32);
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

  const place = () => {
    const feet = a(character.feet);
    if (aloft()) return "loft";
    if (sky.where !== "moon") return sky.where;
    if (angleBetween(normalize(feet), view.footDir) * RADIUS < 3) return "rope";
    if (distance(feet, hatchBase) < 5) return "hatch";
    if (angleBetween(normalize(feet), padUp) * RADIUS < 3) return "pad";
    if (angleBetween(normalize(feet), normalize(view.signBase)) * RADIUS < 9) return "henge";
    if (angleBetween(normalize(feet), SPAWN) * RADIUS < 4) return "landing";
    return "";
  };

  const writeStatus = () => {
    const ds = root.dataset;
    const dir = aim();
    const s: Record<string, string | number | boolean> = {
      mode,
      grounded: character.grounded,
      jumps: character.jumps,
      walked: Math.floor(walked),
      hatch: hatch.phase,
      wheel: (Math.abs(hatch.wheel) / (Math.PI * 2)).toFixed(2),
      flag: onMast() ? "mast" : flagMark ? "planted" : "held",
      prints: prints.mesh.count,
      kicks,
      riding,
      climb: mantle ? "mantle" : climbing ? "rungs" : "",
      pod: podMark ? "landed" : "",
      armed: mode === "play" && onPad() && character.grounded ? 1 : "",
      place: place(),
      found: [...found].sort().join(" "),
      look: [dir.x, dir.y, dir.z].map((n) => n.toFixed(2)).join(" "),
      aim: look.centered ? "center" : "cursor",
      pos: a(character.feet).map((n) => n.toFixed(1)).join(" "),
      hover: interact.hovered?.id ?? "",
      held: grabber.held?.name ?? "",
      lit: lit.filter(Boolean).length,
      ...sky.status(),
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
  window.addEventListener("keydown", onKey);
  root.addEventListener("pointerdown", sound.unlock);

  if (mode === "play") hud.started();

  let raf = 0;
  let touchShown = true;
  let last = performance.now();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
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
    simulate(dt);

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
    beacon.frame();
    sky.frame(dt);
    placeProps(dt);
    interact.update();
    const pixel = renderer.getPixelRatio();
    stars.update(time, camera, pixel, Math.min(1, Math.max(0, (260 - camera.position.length()) / 120)));
    dust.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    hand.update(dt);
    renderer.render(scene, camera);
    if (frameCount === 1 && arrival.kind === "handoff") dissolve();
    if (pendingLeave && alive) {
      const { route, h } = pendingLeave;
      persist();
      alive = false;
      o.handoff(route, h);
      return;
    }
    writeStatus();
    saveTimer += dt;
    if (saveTimer > 4) {
      saveTimer = 0;
      persist();
    }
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
    wheel: () => hatchView.wheel.getWorldPosition(new THREE.Vector3()).toArray(),
    turned: () => hatch.wheel,
    mast: () => [...a(mastBase), ...mastAway],
    screen(p: number[]) {
      const q = new THREE.Vector3(p[0], p[1], p[2]).project(camera);
      return [((q.x + 1) / 2) * root.clientWidth, ((1 - q.y) / 2) * root.clientHeight];
    },
    sky: sky.probe,
    loft: () => ({ arrive: loftArrive.toArray(), grip: loft.grip.getWorldPosition(new THREE.Vector3()).toArray(), foot: view.foot.grip.getWorldPosition(new THREE.Vector3()).toArray(), end: loftEnd.toArray(), up: loftUp.toArray() }),
  };
  if (import.meta.env.DEV) (window as unknown as { __moon: typeof probe }).__moon = probe;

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
    dispose() {
      if (alive) persist();
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", persist);
      window.removeEventListener("keydown", onKey);
      root.removeEventListener("pointerdown", sound.unlock);
      ro.disconnect();
      offImpact();
      beacon.dispose();
      offTargets.forEach((off) => off());
      sky.dispose();
      interact.dispose();
      hand.dispose();
      grabber.release();
      character.dispose();
      binding.dispose();
      touch.dispose();
      physics.dispose();
      world.clear();
      if (import.meta.env.DEV) delete (window as unknown as { __moon?: unknown }).__moon;
      dust.dispose();
      prints.dispose();
      disposeScene(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
