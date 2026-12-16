import * as THREE from "three";
import type { Grip, Source, Target } from "../../engine/interact";
import type { Cold, Entry, Place, PlaceContext } from "../../engine/realm";
import { LOOK } from "../../engine/look";
import { widenFov } from "../../engine/view";
import { box, CharacterController, convex, convexObject, Grabber, zone, World, type Body, type Centered } from "../../engine/physics3d";
import type { Handoff } from "../../engine/handoff";
import { absolute, frameOf, placeOn, relative } from "../../engine/portals";
import { addHatchShaftColliders } from "../../engine/props/hatchShaft";
import { createJug } from "../../engine/props/jug";
import { disposeTree } from "../../engine/style";
import { palette } from "../../palette";
import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/message";
import type { Use } from "../../pocket/types";
import { TUBE_PLACE } from "../../pocket/vaultArchive";
import { buildAntechamber, flicker, plaqueSymbols } from "./antechamber";
import { createLooseCrates } from "./crates";
import { buildArchive } from "./archive";
import { VaultAudio } from "./audio";
import { sfx } from "../../engine/sound";
import { createCabinet } from "./cabinet";
import { buildCapsule, buildFreightTube, FREIGHT, freightRide } from "./freight";
import { VaultDoor, type DoorEvent } from "./door";
import { addRooms, wrapDeg } from "./colliders";
import { buildFinds } from "./finds";
import { buildClapRings } from "./clapRings";
import { color, glowTexture, hash } from "./geo";
import {
  ARCADE_ANGLE,
  ARCHIVE,
  aroundArchive,
  CABINET,
  deg,
  DOOR,
  DOOR_FRONT,
  EYE,
  FACE_Z,
  JUGS,
  ANTE,
  SHAFT,
  VERSION_ANGLES,
} from "./layout";
import { DialDrag, lockedAt, openLock, POSITIONS, pull, step, tried, type Lock, type LockEvent } from "./lock";
import { combination } from "./puzzle";
import { createSwitchboard } from "./switchboard";
import { createStone } from "./stone";
import { capsule, createTube } from "./tube";
import { createVersionDoor, OPENING } from "./versionDoors";
import { archiveVersions } from "./versions";
import { edgeOpen } from "../../secrets/keys";
import { lockOpen, release } from "../../pocket/locks";
import { createLockSite } from "../../pocket/lockSite";
import { counterUrl } from "../../utils/counter";

export type Phase = "fall" | "walk" | "ride" | "leaving";

export interface Spot {
  x: number;
  z: number;
  yaw: number;
}

export interface HudState {
  phase: Phase;
  lock: "locked" | "open";
  entered: string;
  dial: number;
  area: "antechamber" | "tunnel" | "archive";
  highfives: string;
  fade: string | null;
  ready: boolean;
}

export interface Shell {
  hud(state: Partial<HudState>): void;
  leave(route: string): void;
  handoff(route: string, h: Handoff): void;
}

declare global {
  interface Window {
    __vault?: VaultTest;
  }
}

async function counted(res: Response) {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { value } = await res.json();
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Bad count ${JSON.stringify(value)}`);
  return value as number;
}

const readHighFives = async () => counted(await fetch(`${counterUrl}/get/highfive`));
const giveHighFive = async () => counted(await fetch(`${counterUrl}/hit/highfive`, { method: "POST" }));

const savedSpot = (): Spot | null => {
  const s = (history.state as { vaultSpot?: Spot } | null)?.vaultSpot;
  return s && [s.x, s.z, s.yaw].every(Number.isFinite) ? s : null;
};

const saveSpot = (spot: Spot | null) => {
  if (location.pathname !== "/vault" || !spot) return;
  history.replaceState({ ...(history.state as object | null), vaultSpot: spot }, "");
};

type V3 = [number, number, number];

const SHAFT_CROSS = 2.9;
const PLAQUE_ASSIST = 0.45;

export interface VaultTest {
  teleport(x: number, z: number, yaw: number, pitch?: number): void;
  facePoint(x: number, y: number, z: number): void;
  point(id: string): V3;
  plaqueSymbols(): [number, number, number, number][];
  doorSpot(route: string): Spot;
  shaftSpot(): Spot;
  where(): { x: number; y: number; z: number; yaw: number };
  putCapsule(): void;
  shaft(h: Handoff): void;
  grip(id: string, amount: number): number | void;
  state(): {
    door: number;
    free: boolean;
    versions: number[];
    cabinet: number;
    tube: boolean;
    switches: { v: number; on: boolean }[];
    lantern: boolean;
    dark: boolean;
    hammer: boolean;
    answer: string;
    stone: boolean;
    capsule: string;
    held: string;
    jugs: { id: string; x: number; z: number; fill: number; tipped: boolean }[];
    crates: { id: string; x: number; y: number; z: number }[];
  };
}

const Y = new THREE.Vector3(0, 1, 0);
const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

export function* buildVault(ctx: PlaceContext, cold: Cold | null): Generator<unknown, Place> {
  const { reduced: calm, camera, look, controls, interact } = ctx;
  const handoffIn = cold?.handoff ?? null;
  if (handoffIn?.edge === "freight") {
    sessionStorage.setItem("vault:solved", "1");
    release("vault-freight");
  }
  let shell: Shell | null = null;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(palette.space, 9, 34);

  const glowTex = glowTexture();
  const audio = new VaultAudio();
  ctx.own(() => audio.destroy());
  const ante = yield* buildAntechamber(glowTex);
  yield;
  const archive = buildArchive(glowTex);
  yield;
  scene.add(ante.group, archive.group);
  scene.add(new THREE.HemisphereLight("#3a4670", "#1c1812", 1.1));
  const doorLight = new THREE.PointLight("#ffd08a", 14, 16, 1.4);
  doorLight.position.set(1.2, 3.9, -2.2);
  const archiveLight = new THREE.PointLight("#ffd9a0", 0, 18, 1.2);
  archiveLight.position.set(ARCHIVE.x, 4.6, ARCHIVE.z + 2);
  scene.add(doorLight, archiveLight);

  const world = new World({ gravity: [zone.plane(new THREE.Vector3(0, -9.8, 0))] });
  addRooms(world);
  addHatchShaftColliders(world, ante.shaft);
  for (const z of [-SHAFT.rail, SHAFT.rail])
    world.add({ shape: box(0.06, ANTE.ceiling, 0.06), kind: "static", position: new THREE.Vector3(SHAFT.rungX, ANTE.ceiling / 2, z), grabbable: false, name: "rail" });

  yield;
  let lock: Lock = sessionStorage.getItem("vault:solved") === "1" ? openLock(combination) : lockedAt(0);
  const drag = new DialDrag();
  let rawDial = 0;
  let answer: "" | "wrong" | "right" = lock.open ? "right" : "";
  let answerT = 0;
  let wrongShown: number[] = [];
  let jammed = false;
  const door = new VaultDoor((e, i) => doorEvent(e, i ?? 0));
  scene.add(door.pivot);
  if (lock.open) door.setOpen();
  door.showTumblers(lock.entered, lock.value);
  yield;

  const versionDoors: { door: ReturnType<typeof createVersionDoor>; angle: number; spot: ReturnType<typeof aroundArchive> }[] = [];
  for (const [i, v] of archiveVersions.entries()) {
    const d = createVersionDoor(v, (s, k) => audio.play(s, k), glowTex);
    const spot = aroundArchive(VERSION_ANGLES[i], ARCHIVE.r);
    d.group.position.set(spot.x, 0, spot.z);
    d.group.rotation.y = spot.facing;
    d.group.updateMatrixWorld(true);
    scene.add(d.group);
    versionDoors.push({ door: d, angle: VERSION_ANGLES[i], spot });
    yield;
  }
  const finds = buildFinds();
  const clapRings = buildClapRings(world);
  scene.add(clapRings.group);
  yield;
  const tube = createTube((s, k) => audio.play(s, k));
  yield;
  const board = createSwitchboard((s, k) => audio.play(s, k), glowTex);
  yield;
  const cabinet = createCabinet((s) => audio.play(s));
  yield;
  const stone = createStone();
  scene.add(stone.group);
  const cab = aroundArchive(ARCADE_ANGLE, ARCHIVE.r);
  cabinet.group.position.set(cab.x, 0, cab.z);
  cabinet.group.rotation.y = cab.facing;
  const freightFrame = frameOf("freight", "vault");
  const shaftFrame = frameOf("shaft", "vault");
  const freight = placeOn(new THREE.Group(), freightFrame);
  const pod = buildCapsule();
  pod.position.set(0, CABINET.y0, -FREIGHT.seat);
  const freightTube = buildFreightTube();
  freightTube.position.z = -FREIGHT.seat;
  freight.add(freightTube, pod);
  scene.add(finds.group, tube.group, board.group, cabinet.group, freight);
  scene.updateMatrixWorld(true);
  const seat = freight.localToWorld(new THREE.Vector3(0, 0, -FREIGHT.seat));
  yield;

  const followers: { body: Body; object: THREE.Object3D; center: THREE.Vector3; gone?: () => boolean }[] = [];
  const follow = (object: THREE.Object3D, { shape, center }: Centered, gone?: () => boolean) => {
    const body = world.add({ shape, kind: "kinematic", position: center.clone().applyMatrix4(object.matrixWorld), quaternion: object.getWorldQuaternion(new THREE.Quaternion()) });
    followers.push({ body, object, center, gone });
  };
  const boxAt = (size: V3, center: V3): Centered => ({ shape: box(...size), center: new THREE.Vector3(...center) });
  const disk = (r: number, z0: number, z1: number) =>
    convex(Array.from({ length: 32 }, (_, i) => new THREE.Vector3(Math.cos(((i % 16) * Math.PI) / 8) * r, Math.sin(((i % 16) * Math.PI) / 8) * r, i < 16 ? z0 : z1)));
  const fq = new THREE.Quaternion();
  const fp = new THREE.Vector3();
  world.onStep((h) => {
    for (const f of followers) {
      f.object.updateWorldMatrix(true, false);
      fp.copy(f.center).applyMatrix4(f.object.matrixWorld);
      f.object.getWorldQuaternion(fq);
      const b = f.body;
      if (f.gone?.()) {
        b.position.set(fp.x, -30, fp.z);
        b.velocity.set(0, 0, 0);
        b.angular.set(0, 0, 0);
        continue;
      }
      b.drive(fp, fq, h);
      b.wake();
    }
  });
  follow(door.body, boxAt([DOOR.r * 2, DOOR.r * 2, DOOR.depth - 0.04], [0, 0, -DOOR.depth / 2 - 0.02]));
  follow(door.body, disk(1.1, -0.04, 0.44));
  follow(door.body, disk(0.42, 0.27, 0.51));
  for (const v of versionDoors) for (const l of v.door.leaves) follow(l.object, boxAt(l.size, l.center), l.gone);
  follow(cabinet.group, boxAt([CABINET.w, CABINET.h, 0.45], [0, CABINET.y0 + CABINET.h / 2, CABINET.front - 0.075]), () => cabinet.progress > 0.6);

  const hammerGroup = finds.hammer;
  const hammerHull = convexObject(hammerGroup, 32);
  const hammerMesh = hammerGroup.children[0] as THREE.Mesh;
  hammerMesh.geometry.computeBoundingBox();
  const hammerBox = hammerMesh.geometry.boundingBox!.clone().expandByScalar(0.05);
  const hammerPick = new THREE.Mesh(new THREE.BoxGeometry(...hammerBox.getSize(new THREE.Vector3()).toArray()), new THREE.MeshBasicMaterial({ visible: false }));
  hammerPick.position.copy(hammerBox.getCenter(new THREE.Vector3())).add(hammerMesh.position);
  hammerGroup.add(hammerPick);
  hammerGroup.visible = false;
  let hammer: Body | null = null;
  const findThings = () => {
    clapRings.update();
    finds.chart.visible = !pocket.has("chart-left") && !pocket.has("chart");
    if (hammer && pocket.has("hammer")) {
      world.unbind(hammerGroup);
      world.remove(hammer);
      hammer = null;
      hammerGroup.visible = false;
    }
    if (hammer || pocket.has("hammer")) return;
    hammer = world.add({ shape: hammerHull.shape, position: hammerHull.center, mass: 1.2, item: "hammer", name: "hammer" });
    world.bind(hammer, hammerGroup);
    hammerGroup.visible = true;
  };

  const capsuleGroup = new THREE.Group();
  capsuleGroup.add(capsule(color("#9aa3b5"), color(palette.turquoise)));
  const capsuleHull = convexObject(capsuleGroup, 24);
  capsuleGroup.visible = false;
  scene.add(capsuleGroup);
  let capsuleBody: Body | null = null;
  const dropCapsule = (at: THREE.Vector3, velocity = new THREE.Vector3()) => {
    capsuleBody = world.add({ shape: capsuleHull.shape, position: at, velocity, mass: 0.5, name: "capsule" });
    world.bind(capsuleBody, capsuleGroup);
    capsuleGroup.visible = true;
    return capsuleBody;
  };
  const stowCapsule = () => {
    if (!capsuleBody) return;
    if (capsuleBody.held) grabber.release();
    world.unbind(capsuleGroup);
    world.remove(capsuleBody);
    capsuleBody = null;
    capsuleGroup.visible = false;
    tube.load();
  };
  const hand = archive.hand;
  const handZ = hand.position.z;
  let slapT = -1;
  let fiving = false;
  const slap = () => {
    slapT = 0;
    audio.play("clap");
    vibrate(20);
    if (fiving) return;
    fiving = true;
    giveHighFive()
      .then(
        (n) => {
          count = n;
          odometer.roll(n);
          pushHud({ highfives: String(n) });
        },
        () => pushHud({ highfives: "failed" }),
      )
      .finally(() => (fiving = false));
  };
  const strike = () => {
    if (pocket.held() !== "hammer") {
      audio.play("thump", 0.35);
      return;
    }
    sessionStorage.setItem("vault:stone", "1");
    audio.play("bang", 0.8);
    shake = Math.max(shake, 0.03);
    const out = stone.outward();
    stone.shatter().forEach((piece, i) => {
      const body = world.add({ shape: box(...piece.size), position: piece.at, mass: 1.5, name: "shard", velocity: out.clone().multiplyScalar(0.8 + hash(i, 3)).add(new THREE.Vector3(hash(i, 4) - 0.5, 0.6, hash(i, 5) - 0.5)) });
      scene.add(piece.mesh);
      world.bind(body, piece.mesh);
    });
    dropCapsule(stone.front(), out.multiplyScalar(1.2));
  };

  const motes = (() => {
    const n = 160;
    const pts = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const inArchive = i % 2 === 1;
      const a = hash(i, 1) * Math.PI * 2;
      const r = Math.sqrt(hash(i, 2)) * (inArchive ? 7.5 : 5.8);
      pts.set([Math.sin(a) * r, 0.3 + hash(i, 3) * 4, (inArchive ? ARCHIVE.z : 0) - Math.cos(a) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const m = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.05, map: glowTex, color: "#ffe3a8", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    scene.add(m);
    return m;
  })();

  const burst = (() => {
    const n = 64;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const mat = new THREE.PointsMaterial({ size: 0.16, map: glowTex, color: "#cfc6b3", transparent: true, opacity: 0, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const dirs = new Float32Array(n * 3);
    const origin = new Float32Array(n * 3);
    let t = -1;
    let life = 1;
    return {
      ring(cx: number, cy: number, cz: number, radius: number, plane: "floor" | "door", speed: number) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + hash(i) * 0.2;
          const s = speed * (0.6 + hash(i, 1) * 0.8);
          if (plane === "floor") {
            origin.set([cx + Math.cos(a) * radius, cy + 0.05, cz + Math.sin(a) * radius], i * 3);
            dirs.set([Math.cos(a) * s, 0.3 + hash(i, 2) * 0.5, Math.sin(a) * s], i * 3);
          } else {
            origin.set([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, cz], i * 3);
            dirs.set([Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6, s * (0.6 + hash(i, 3))], i * 3);
          }
        }
        t = 0;
        life = plane === "floor" ? 1.3 : 2.2;
      },
      update(dt: number) {
        if (t < 0) return;
        t += dt;
        const attr = geo.getAttribute("position") as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const k = (1 - Math.exp(-t * 2.2)) / 2.2;
        for (let i = 0; i < n * 3; i++) arr[i] = origin[i] + dirs[i] * k;
        attr.needsUpdate = true;
        mat.opacity = 0.6 * Math.max(0, 1 - t / life);
        if (t > life) t = -1;
      },
    };
  })();

  let phase: Phase = "walk";
  let shake = 0;
  let archiveLevel = 0;
  let blackout = -1;
  let litLamps = 0;
  let lampTimer = -1;
  let leaving: { route: string; spot: Spot | null; t: number; push: THREE.Vector3 } | null = null;
  let ride: { t: number; up: boolean; from: number; v: number; end: number; eye: THREE.Vector3; rushing: boolean } | null = null;
  let alighting = false;
  let outgoing: { route: string; h: Handoff; spot: Spot } | null = null;
  let sent = false;
  let time = 0;
  let count: number | null = null;
  let counted = false;
  let odometer = archive.placeOdometer(6);
  archive.showOdometer(false);
  let dropGrip = false;
  let wheelTurn = 0;
  let pushed = 0;
  let broken = false;
  let walked = 0;
  let climbed = 0;
  let landed = 0;
  let jumps = 0;
  const hud: HudState = {
    phase,
    lock: lock.open ? "open" : "locked",
    entered: lock.entered.join(","),
    dial: lock.value,
    area: "antechamber",
    highfives: "",
    fade: null,
    ready: false,
  };
  const pushHud = (patch: Partial<HudState>) => {
    const changed: Partial<HudState> = {};
    let any = false;
    for (const [k, v] of Object.entries(patch) as [keyof HudState, never][]) {
      if (hud[k] !== v) {
        (hud as unknown as Record<string, unknown>)[k] = v;
        (changed as Record<string, unknown>)[k] = v;
        any = true;
      }
    }
    if (any) shell?.hud(changed);
  };
  const setPhase = (p: Phase) => {
    phase = p;
    pushHud({ phase: p });
  };
  const notify = (text: string) => showSecretMessage(text, Math.max(2400, text.length * 70));

  const lampCount = archive.sconceFull.length / 3;
  const lightLamp = (i: number) => archive.sconceGlow.base.set(archive.sconceFull.subarray(i * 3, i * 3 + 3), i * 3);
  if (lock.open) {
    for (let i = 0; i < lampCount; i++) lightLamp(i);
    litLamps = lampCount;
    archiveLevel = 1;
  }
  let carried = 0;
  const dim = () => Math.max(carried * 0.5, blackout < 0 ? 1 : blackout > 0.7 ? 0.03 : 1 - (blackout / 0.7) * 0.97);
  const shade = () => {
    const k = archiveLevel * dim();
    archive.material.color.setScalar(0.12 + 0.88 * k);
    archiveLight.intensity = 16 * k;
  };
  shade();

  const vibrate = (pattern: number | number[]) => {
    if (look.input === "touch") navigator.vibrate?.(pattern);
  };
  const lockEvents = (events: LockEvent[]) => {
    for (const e of events) {
      if (e.type === "detent" || e.type === "set") {
        audio.play(e.type === "set" ? "set" : "tick");
        vibrate(e.type === "set" ? 18 : 5);
        if (answer === "wrong") answer = "";
      } else if (e.type === "reset") {
        audio.play("thump", 0.5);
        door.nudge();
        vibrate(25);
      } else if (e.type === "rattle") {
        audio.play("rattle");
        audio.play("bang", 0.5);
        door.rattle();
        answer = "wrong";
        answerT = 0;
        wrongShown = e.tried;
        shake = Math.max(shake, 0.035);
        jammed = true;
        vibrate([30, 40, 30, 40, 30]);
      } else if (e.type === "short") {
        audio.play("thump", 0.8);
        door.nudge();
        answer = "wrong";
        answerT = 0;
        wrongShown = tried(lock);
        shake = Math.max(shake, 0.02);
        jammed = true;
        vibrate(40);
      } else if (e.type === "unlock") {
        answer = "right";
        audio.play("set", 1.2);
        door.showTumblers(lock.entered, lock.value, "right");
        door.unlock();
        shake = Math.max(shake, 0.02);
        dropGrip = true;
        sessionStorage.setItem("vault:solved", "1");
      }
    }
    if (!answer) door.showTumblers(lock.entered, lock.value);
    pushHud({ entered: lock.entered.join(","), dial: lock.value, lock: lock.open ? "open" : "locked" });
  };

  function doorEvent(e: DoorEvent, i: number) {
    if (e === "bolt") {
      audio.play("bolt", 1 + (i % 3) * 0.08);
      shake = Math.max(shake, 0.012);
    } else if (e === "hiss") {
      audio.play("hiss");
      burst.ring(0, DOOR.y, DOOR_FRONT + 0.05, DOOR.r, "door", 1.2);
    } else if (e === "ratchet") audio.play("ratchet");
    else if (e === "swing") {
      audio.play("swing");
      lampTimer = 0.9;
    } else if (e === "settle") {
      audio.play("thud", 0.7);
      shake = Math.max(shake, 0.03);
    }
  }

  const facingIn = (angle: number, r: number): Spot => {
    const p = aroundArchive(angle, r);
    return { x: p.x, z: p.z, yaw: Math.PI - deg(angle) };
  };
  const leaveThrough = (route: string, spot: Spot | null, fade: string, push: THREE.Vector3) => {
    if (leaving) return;
    leaving = { route, spot, t: 0, push };
    setPhase("leaving");
    pushHud({ fade });
  };

  const sendTube = () => {
    if (!tube.loaded) {
      tube.puff();
      return;
    }
    let rule: Use | undefined;
    const off = pocket.onUse("*", (u) => {
      if (u.place === TUBE_PLACE) rule = u.rule;
    });
    pocket.at(TUBE_PLACE, true);
    pocket.use(true);
    off();
    tube.send(rule?.makes ? "express" : "plain", () => {
      pocket.at(TUBE_PLACE, false);
      if (!rule) notify(tube.note());
      else if (rule.makes) notify("Upstairs: LINT! At last. Enclosed with our thanks.");
    });
  };

  const aimRay = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const aimDir = () => {
    aimRay.setFromCamera(look.centered ? ndc.set(0, 0) : ndc.set(look.aim.x, look.aim.y), camera);
    return aimRay.ray.direction.clone();
  };
  const throwHeld = () => {
    if (!grabber.held) return false;
    grabber.throw(aimDir(), character.up);
    return true;
  };
  const intercept = (source: Source) => (source === "key" ? !!grabber.held : throwHeld());

  const center = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const dialCenter = center(door.dial);
  const doorZ = new THREE.Vector3(0, 0, 1);
  const turn = (axis: THREE.Vector3, at: THREE.Vector3, move: (a: number) => number, end?: () => void): Grip => ({ motion: { kind: "turn", axis, center: at }, move, end });
  const hinge = new THREE.Vector3(DOOR.hingeX, DOOR.y, DOOR_FRONT);
  const targets: Target[] = [
    {
      id: "dial",
      label: "Dial",
      object: door.dial,
      enabled: () => !lock.open,
      grip: turn(
        doorZ,
        dialCenter,
        (a) => {
          if (door.busy || lock.open) return 0;
          rawDial -= (a * POSITIONS) / (2 * Math.PI);
          for (const s of drag.moveTo(rawDial)) {
            const [next, events] = step(lock, s);
            lock = next;
            lockEvents(events);
          }
          door.setDial(drag.shown(rawDial));
          return a;
        },
        () => {
          rawDial = drag.detent;
          door.setDial(drag.detent);
        },
      ),
    },
    {
      id: "wheel",
      label: "Wheel",
      object: door.wheel,
      enabled: () => !lock.open,
      grip: turn(
        doorZ,
        dialCenter,
        (a) => {
          if (door.busy || lock.open || dropGrip || jammed) return 0;
          const next = Math.max(-1.5, Math.min(1.5, wheelTurn + a));
          const taken = next - wheelTurn;
          wheelTurn = next;
          door.wheelHeld = -wheelTurn;
          if (Math.abs(wheelTurn) >= 1.2) {
            const [after, events] = pull(lock, combination);
            lock = after;
            lockEvents(events);
          }
          return taken;
        },
        () => {
          wheelTurn = 0;
          jammed = false;
          door.wheelHeld = null;
        },
      ),
    },
    {
      id: "door",
      label: "Vault door",
      object: door.body,
      enabled: () => door.free && !door.open,
      grip: turn(new THREE.Vector3(0, -1, 0), hinge, (a) => door.swing(a)),
    },
    { id: "plaque", label: "Plaque", object: ante.plaque, assist: PLAQUE_ASSIST, nameUnder: true },
    ...clapRings.targets,
    {
      id: "hammer",
      label: "Rock hammer",
      object: hammerGroup,
      enabled: () => !!hammer,
      act: () => void pocket.give("hammer"),
    },
    {
      id: "chart",
      label: "Star chart",
      object: finds.chart,
      enabled: () => !pocket.has("chart-left") && !pocket.has("chart"),
      act: () => void pocket.give("chart-left"),
    },
    {
      id: "lever",
      label: "Lever",
      object: tube.lever,
      enabled: () => tube.idle,
      grip: turn(
        tube.leverAxis.clone().transformDirection(tube.group.matrixWorld),
        center(tube.lever),
        (a) => {
          const taken = tube.pull(a);
          if (tube.pulled && tube.idle && !dropGrip) {
            sendTube();
            dropGrip = true;
          }
          return taken;
        },
        () => tube.letGo(),
      ),
    },
    ...board.switches.map(
      (sw, pos): Target => ({
        id: `switch-${pos}`,
        label: "Switch",
        object: sw.pick,
        grip: turn(
          new THREE.Vector3(1, 0, 0).transformDirection(sw.arm.parent!.matrixWorld),
          center(sw.arm),
          (a) => {
            if (dropGrip) return 0;
            const r = board.throwBy(pos, a);
            if (r.flip === "trip") {
              blackout = 2.8;
              dropGrip = true;
            }
            if (r.flip === "ring") sessionStorage.setItem("vault:board", "1");
            return r.taken;
          },
          () => board.letGo(pos),
        ),
      }),
    ),
    {
      id: "lantern",
      label: "Lantern",
      object: board.lantern.pick,
      enabled: () => board.lanternDown && !pocket.has("lamplight"),
      act: () => {
        if (pocket.give("lamplight")) board.drain();
      },
    },
    {
      id: "hand",
      label: "Hand",
      object: hand,
      enabled: () => archiveLevel > 0.5,
      act: slap,
    },
    {
      id: "stone",
      label: "Stone",
      object: stone.pick,
      enabled: () => !stone.broken,
      act: strike,
    },
    {
      id: "capsule",
      label: "Capsule",
      object: capsuleGroup,
      enabled: () => !!capsuleBody && !capsuleBody.held,
      act: () => {
        const hit = aimRay.intersectObject(capsuleGroup, true)[0];
        grabber.grab(capsuleBody!, hit ? hit.point : capsuleBody!.position.clone(), camera.position);
      },
    },
    {
      id: "capsule-in",
      label: "Capsule",
      object: tube.loadedCapsule,
      enabled: () => tube.loaded && tube.idle,
      act: () => {
        tube.unload();
        const body = dropCapsule(tube.mouth());
        grabber.grab(body, body.position.clone(), camera.position);
      },
    },
    ...versionDoors.map(({ door: d }): Target => {
      const m = d.grip.motion;
      const toWorld = d.group.matrixWorld;
      return {
        id: d.version.route,
        label: `v${d.version.version}`,
        object: d.grip.object,
        grip: {
          motion: m.kind === "turn" ? { kind: "turn", axis: m.axis.clone().transformDirection(toWorld), center: m.center.clone().applyMatrix4(toWorld) } : { kind: "slide", axis: m.axis.clone().transformDirection(toWorld) },
          move: (a) => d.grip.move(a),
          start: () => d.grip.start?.(),
          end: () => d.grip.end?.(),
        },
      };
    }),
    {
      id: "/arcade",
      label: "Arcade",
      object: cabinet.screen,
      grip: {
        motion: { kind: "slide", axis: new THREE.Vector3(0, 0, -1).applyAxisAngle(Y, cab.facing) },
        move(m) {
          if (broken || !lockOpen("vault-freight")) return 0;
          pushed = Math.max(0, pushed + m);
          if (pushed > 0.12) {
            broken = true;
            dropGrip = true;
          }
          return m;
        },
        start() {
          if (!broken && !lockOpen("vault-freight")) freightLock.use();
        },
        end: () => (pushed = 0),
      },
    },
  ];
  targets.forEach((t) => ctx.register(t));
  const lockEye = new THREE.Vector3();
  const freightLock = createLockSite({
    id: "vault-freight",
    parent: cabinet.group,
    at: [CABINET.w * 0.3, CABINET.y0 + CABINET.h * 0.42, CABINET.front + 0.08],
    size: 0.3,
    register: ctx.register,
    eye: () => camera.getWorldPosition(lockEye),
    hovered: () => interact.hovered?.id,
    calm,
  });
  yield;

  let rewind = false;
  const nearDoor = (v: (typeof versionDoors)[number]) => {
    const l = toLocal(v.spot);
    return Math.hypot(l.x, l.z) < 3.2 && archiveLevel > 0.5;
  };
  const offWatch = pocket.onUse("watch", (u) => {
    if (u.place !== "vault:version-door") return;
    const v = versionDoors.find(nearDoor);
    if (!v) return;
    v.door.shut();
    rewind = true;
    audio.play("swing", 0.6);
  });

  const feet = new THREE.Vector3();
  const toLocal = (o: { x: number; z: number; facing: number }) => new THREE.Vector3(feet.x - o.x, 0, feet.z - o.z).applyAxisAngle(Y, -o.facing);

  const FOOT: Spot = { x: 0, z: 0.2, yaw: 0 };
  const arrival = handoffIn?.edge === "freight" ? handoffIn : null;
  const pose = arrival && absolute(freightFrame, arrival);
  const riding = arrival?.phase === "ride";
  const start = riding ? { x: seat.x, z: seat.z } : pose ? { x: pose.position[0], z: pose.position[2] } : ((cold && savedSpot()) ?? FOOT);
  const character = new CharacterController(world, { position: new THREE.Vector3(start.x, pose && !riding ? pose.position[1] : 0, start.z), eye: EYE, speed: 3.2, sprint: 1.6 });
  const rest = pose ? { yaw: Math.atan2(-pose.look[0], -pose.look[2]), pitch: Math.asin(Math.max(-1, Math.min(1, pose.look[1]))) } : { yaw: (start as Spot).yaw, pitch: 0 };
  if (riding) {
    const drop = Math.max(0, arrival!.offset[1]);
    const end = drop > 0 ? Math.min(1.2, (2 * drop) / Math.abs(arrival!.velocity[1])) : 0;
    ride = { t: 0, up: false, from: CABINET.y0 + drop, v: end ? (2 * drop) / end : 0, end, eye: new THREE.Vector3(), rushing: false };
    character.fly(true);
    phase = "ride";
  }
  hud.phase = phase;
  if (lock.open && sessionStorage.getItem("vault:board") === "1") board.restore(pocket.has("lamplight"));
  if (lock.open && sessionStorage.getItem("vault:stone") === "1") {
    stone.shatter();
    tube.load();
  }

  const grabber = new Grabber(world, character.body);
  const jugs = JUGS.map((spot) => ({ spot, jug: createJug(world, scene, { position: new THREE.Vector3(...spot.at), quaternion: new THREE.Quaternion().setFromAxisAngle(Y, hash(spot.at[0], spot.at[2]) * 6.28), fill: spot.fill, capped: spot.capped, name: spot.id }) }));
  const crates = createLooseCrates(world, scene);
  crates.forEach(({ id, mesh, body }) =>
    ctx.register({
      id,
      label: "Crate",
      object: mesh,
      enabled: () => !body.held,
      act: () => {
        const hit = aimRay.intersectObject(mesh)[0];
        grabber.grab(body, hit ? hit.point : body.position.clone(), camera.position);
      },
    }),
  );
  jugs.forEach(({ spot, jug }) =>
    ctx.register({
      id: spot.id,
      label: "Water jug",
      object: jug.object,
      enabled: () => !jug.body.held,
      act: () => {
        const hit = aimRay.intersectObject(jug.object, true)[0];
        grabber.grab(jug.body, hit ? hit.point : jug.body.position.clone(), camera.position);
      },
    }),
  );
  const onDrop = (e: KeyboardEvent) => {
    if (e.code === "KeyE" && !e.repeat) grabber.release();
  };
  ctx.listen("keydown", onDrop);

  const highfives = readHighFives();
  highfives.then(
    (n) => {
      count = n;
      if (String(n).length > odometer.slots) odometer = archive.placeOdometer(String(n).length);
      archive.showOdometer(true);
      pushHud({ highfives: String(n) });
    },
    (err) => {
      console.error("Failed to fetch high fives:", err);
      pushHud({ highfives: "failed" });
    },
  );

  const areaAt = (z: number): HudState["area"] => (z < ARCHIVE.z + ARCHIVE.r ? "archive" : z < FACE_Z ? "tunnel" : "antechamber");
  const heading = new THREE.Vector3();
  const footPose = () => ({ position: feet.toArray() as V3, look: camera.getWorldDirection(new THREE.Vector3()).toArray() as V3, velocity: character.body.velocity.toArray() as V3 });
  const leaveBy = (route: string, h: Handoff, spot: Spot) => {
    if (outgoing) return;
    outgoing = { route, h, spot };
    setPhase("leaving");
  };
  const shaftWalk = (): boolean => {
    heading.set(-Math.sin(look.yaw), 0, -Math.cos(look.yaw));
    const at = Math.hypot(feet.x, feet.z) < SHAFT.r && feet.x > 0.1 && Math.abs(feet.z) < SHAFT.rail && heading.x > 0.55;
    const c = character;
    const climbing = at && phase === "walk" && (c.input.z > 0 || feet.y > 0.25);
    if (climbing !== (c.mode === "fly")) c.fly(climbing);
    if (!climbing) {
      climbed = 0;
      return false;
    }
    c.pitch = look.pitch < -0.35 ? -1.35 : 1.35;
    if (Math.abs(feet.y - climbed) > 0.42) {
      climbed = feet.y;
      audio.play("rung", 0.9 + hash(Math.round(feet.y * 3)) * 0.15);
    }
    if (feet.y > SHAFT.hatch - SHAFT_CROSS && c.body.velocity.y > 0 && edgeOpen("shaft", "vault")) {
      if (ctx.cross("shaft", footPose(), "climb")) return true;
      c.body.velocity.y = Math.min(0, c.body.velocity.y);
    }
    return false;
  };
  const podEye = (out: THREE.Vector3) => pod.localToWorld(out.set(0, FREIGHT.eye, 0));
  const boardPod = () => {
    ride = { t: 0, up: true, from: CABINET.y0, v: 0, end: FREIGHT.cut, eye: camera.position.clone(), rushing: false };
    character.teleport(seat);
    character.body.velocity.set(0, 0, 0);
    character.fly(true);
    setPhase("ride");
    audio.play("hatch");
  };
  const updateRide = (dt: number) => {
    if (!ride) return;
    ride.t += dt;
    if (ride.up) {
      const { y, v } = freightRide(ride.t);
      pod.position.y = y;
      if (ride.t > FREIGHT.board && !ride.rushing) {
        ride.rushing = true;
        audio.play("whoosh");
      }
      if (ride.t >= FREIGHT.cut && !outgoing) {
        const feetAt = pod.getWorldPosition(new THREE.Vector3());
        const look3 = camera.getWorldDirection(new THREE.Vector3());
        leaveBy("/arcade", { edge: "freight", ...relative(freightFrame, { position: feetAt.toArray() as V3, look: look3.toArray() as V3, velocity: [0, v, 0] }), phase: "ride", t: ride.t }, facingIn(ARCADE_ANGLE, 6.2));
      }
      return;
    }
    if (ride.t < ride.end) {
      pod.position.y = ride.from - ride.v * ride.t + (0.5 * ride.v * ride.t * ride.t) / ride.end;
      return;
    }
    pod.position.y = CABINET.y0;
    ride = null;
    character.fly(false);
    broken = true;
    alighting = true;
    audio.play("thud", 0.8);
    setPhase("walk");
  };

  let shoved = 0;
  const shoving = new Set<(typeof versionDoors)[number]>();
  const pressing = (o: { facing: number }, l: THREE.Vector3, front: number, half: number) =>
    phase === "walk" && character.input.z > 0.3 && Math.abs(l.x) < half && l.z < front + 0.6 && l.z > front - 1.2 && Math.cos(look.yaw - o.facing) > 0.6;
  const updateDoors = (dt: number) => {
    for (const v of versionDoors) {
      const l = toLocal(v.spot);
      const push = !!v.door.shove && pressing(v.spot, l, 0, OPENING.w / 2 - 0.1);
      if (push) {
        if (!shoving.has(v)) v.door.grip.start?.();
        shoving.add(v);
        v.door.grip.move(v.door.shove! * dt);
      } else if (shoving.delete(v)) v.door.grip.end?.();
      v.door.update(dt, time);
      if (phase === "walk" && v.door.progress > 0.6 && Math.abs(l.x) < OPENING.w / 2 && l.z < -0.3) {
        leaveThrough(v.door.version.route, facingIn(v.angle, 6.2), v.door.version.beyond, new THREE.Vector3(Math.sin(deg(v.angle)), 0, -Math.cos(deg(v.angle))));
      }
    }
    const lc = toLocal(cab);
    const near = Math.hypot(lc.x, lc.z - 0.8) < 4;
    if (!near) broken = false;
    shoved = pressing(cab, lc, CABINET.front, CABINET.w / 2) ? shoved + dt : 0;
    if (shoved > 0.35 && lockOpen("vault-freight")) broken = true;
    else if (shoved > 0.35 && shoved - dt <= 0.35) freightLock.use();
    freightLock.frame(dt);
    cabinet.update(dt, broken, time);
    const inside = Math.abs(lc.x) < CABINET.w / 2 && lc.z < -0.2;
    if (!inside) alighting = false;
    if (phase === "walk" && !ride && !alighting && cabinet.progress > 0.6 && inside) boardPod();
    const atDoor = phase === "walk" && versionDoors.some(nearDoor);
    if (!atDoor) rewind = false;
    pocket.at("vault:version-door", atDoor && !rewind);
  };

  const lamplight = new THREE.PointLight("#ffd98a", 0, 7, 1.6);
  scene.add(lamplight);
  const update = (dt: number): boolean => {
    time += dt;
    if (dropGrip) {
      dropGrip = false;
      interact.release();
    }
    if (answer === "wrong") {
      answerT += dt;
      if (answerT > 1.6) {
        answer = "";
        door.showTumblers(lock.entered, lock.value);
      } else door.showTumblers(wrongShown, lock.value, Math.floor(answerT * 5) % 2 ? "empty" : "wrong");
    }
    const c = character;
    c.yaw = look.yaw;
    c.pitch = look.pitch;
    if (phase === "walk") controls.read(c.input);
    else Object.assign(c.input, { x: 0, z: 0, run: false, jump: false });
    if (interact.gripping && (interact.hovered?.id === "dial" || interact.hovered?.id === "wheel")) Object.assign(c.input, { x: 0, z: 0, jump: false });
    feet.copy(c.feet);
    findThings();
    if (shaftWalk()) return true;
    grabber.aim(c.eye(1), aimDir());
    world.step(dt);
    world.sync();
    feet.copy(c.feet);
    if (capsuleBody && tube.idle && !tube.loaded && tube.holds(capsuleBody.position)) stowCapsule();
    if (slapT >= 0) {
      slapT += dt;
      const u = Math.min(1, slapT / 0.3);
      hand.position.z = handZ - Math.sin(u * Math.PI) * 0.07;
      hand.rotation.x = -Math.sin(u * Math.PI) * 0.35;
      if (u >= 1) slapT = -1;
    }
    carried += ((pocket.held() === "lamplight" ? 1 : 0) - carried) * (1 - Math.exp(-dt * 4));
    lamplight.intensity = carried * 6;
    lamplight.position.copy(c.feet).y += 1.3;

    if (c.landed !== landed) {
      landed = c.landed;
      if (phase === "fall") {
        audio.play("thud", 1);
        burst.ring(feet.x, 0, feet.z, 0.4, "floor", 1.6);
        shake = 0.05;
        setPhase("walk");
      } else if (time > 0.3) audio.play("thud", 0.45);
    }
    if (c.jumps !== jumps) {
      jumps = c.jumps;
      audio.play("step", 0.8);
    }
    if (c.grounded) {
      walked += c.body.velocity.length() * dt;
      if (walked > 1.15) {
        walked = 0;
        audio.play("step", 0.7);
      }
    }

    dialCenter.copy(center(door.dial));
    door.update(dt);
    burst.update(dt);

    if (lampTimer >= 0) {
      lampTimer -= dt;
      if (lampTimer < 0 && litLamps < lampCount) {
        lightLamp(litLamps);
        litLamps++;
        audio.play("lamp");
        archiveLevel = litLamps / lampCount;
        lampTimer = litLamps < lampCount ? 0.32 : -1;
      }
    }
    if (blackout >= 0) {
      blackout -= dt;
      if (blackout < 0) audio.play("lamp", 0.6);
    }
    shade();
    if (count !== null && !counted && archiveLevel > 0.4) {
      counted = true;
      odometer.roll(count);
    }
    odometer.update(dt, () => audio.play("odometer"));

    flicker(ante.lampGlow, time);
    flicker(ante.capGlow, time * 0.4);
    flicker(archive.sconceGlow, time, dim());
    motes.rotation.y = Math.sin(time * 0.05) * 0.04;
    motes.position.y = Math.sin(time * 0.3) * 0.08;

    updateDoors(dt);
    tube.update(dt);
    board.update(dt, time);

    updateRide(dt);

    c.place(camera, look.pitch, world.alpha, dt, { fov: widenFov(72, camera.aspect), reduced: calm });
    if (ride) {
      const target = podEye(new THREE.Vector3());
      camera.position.copy(ride.up && ride.t < FREIGHT.board ? ride.eye.lerp(target, smooth(ride.t / FREIGHT.board)) : target);
    }
    if (leaving) {
      leaving.t += dt;
      camera.position.addScaledVector(leaving.push, 1.1 * smooth(leaving.t / 0.75));
      if (leaving.t > 0.75) {
        const { route, spot } = leaving;
        leaving.t = -Infinity;
        saveSpot(spot);
        shell?.leave(route);
      }
    }
    shake *= Math.exp(-dt * 7);
    if (shake > 0.001 && !calm) camera.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake));
    camera.updateMatrixWorld();
    interact.update();

    pushHud({ area: areaAt(feet.z) });
    return false;
  };

  const wake = () => audio.wake();
  ctx.listen("pointerdown", wake);
  ctx.listen("keydown", wake);

  let keep = 0;
  const frame = (dt: number) => {
    if (update(Math.min(0.05, dt))) return;
    if (!hud.ready) pushHud({ ready: true });
    keep += dt;
    if (keep > 1) {
      keep = 0;
      saveSpot(spot());
    }
  };

  const points: Record<string, () => THREE.Vector3> = {
    dial: () => door.dial.localToWorld(new THREE.Vector3(0, 0.28, 0.13)),
    hub: () => door.dial.localToWorld(new THREE.Vector3(0, 0, 0.24)),
    wheel: () => door.wheel.localToWorld(new THREE.Vector3(0, 0.8, 0.25)),
    door: () => door.wheel.localToWorld(new THREE.Vector3(0.8, 0, 0.25)),
    lever: () => tube.lever.localToWorld(new THREE.Vector3(0.03, 0.22, 0)),
    plaque: () => center(ante.plaque),
    hammer: () => center(hammerGroup),
    chart: () => center(finds.chart),
    ...clapRings.points,
    lantern: () => center(board.lantern.pick),
    hand: () => center(hand),
    stone: () => center(stone.pick).add(new THREE.Vector3(0, 0.92, 0)),
    capsule: () => (capsuleBody ? capsuleBody.position.clone() : center(tube.loadedCapsule)),
    "/arcade": () => cabinet.group.localToWorld(new THREE.Vector3(0, 1.5, CABINET.front)),
    ...Object.fromEntries(board.switches.map((sw, pos) => [`switch-${pos}`, () => sw.arm.localToWorld(new THREE.Vector3(0, 0.19, 0))])),
    ...Object.fromEntries(jugs.map(({ spot, jug }) => [spot.id, () => jug.body.position.clone().add(new THREE.Vector3(0, 0.3, 0))])),
    ...Object.fromEntries(crates.map(({ id, body }) => [id, () => body.position.clone()])),
    ...Object.fromEntries(versionDoors.map((v) => [v.door.version.route, () => grabPoint(v.door.version.style, v.door.grip.object)])),
  };
  function grabPoint(style: string, o: THREE.Object3D) {
    if (style === "template") return o.localToWorld(new THREE.Vector3(OPENING.w - 0.15, 1.2, 0.03));
    if (style === "blank") return o.localToWorld(new THREE.Vector3(0.4, 1.2, -0.06));
    if (style === "dots") return o.localToWorld(new THREE.Vector3(0.3, 1.2, 0.05));
    if (style === "slap") return center(o);
    return o.localToWorld(new THREE.Vector3(0, 0.45, 0));
  }

  const test: VaultTest = {
    teleport(x: number, z: number, yaw: number, pitch = 0) {
      character.teleport(new THREE.Vector3(x, 0, z));
      character.body.velocity.set(0, 0, 0);
      look.set(yaw, pitch);
      if (phase === "fall") setPhase("walk");
    },
    facePoint(x: number, y: number, z: number) {
      const d = new THREE.Vector3(x, y, z).sub(character.eye(1));
      look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
    },
    point(id: string): V3 {
      return points[id]().toArray() as V3;
    },
    plaqueSymbols() {
      ante.plaque.updateWorldMatrix(true, false);
      return plaqueSymbols().map(([x0, y0, x1, y1]) => {
        const ndc = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => ante.plaque.localToWorld(new THREE.Vector3(x, y, 0)).project(camera));
        return [Math.min(...ndc.map((p) => p.x)), Math.min(...ndc.map((p) => p.y)), Math.max(...ndc.map((p) => p.x)), Math.max(...ndc.map((p) => p.y))];
      });
    },
    doorSpot(route: string) {
      const i = archiveVersions.findIndex((v) => v.route === route);
      const angle = i < 0 ? ARCADE_ANGLE : VERSION_ANGLES[i];
      const p = aroundArchive(angle, ARCHIVE.r - 1.9);
      return { x: p.x, z: p.z, yaw: -deg(angle) };
    },
    shaftSpot() {
      return { x: 0.25, z: 0, yaw: -Math.PI / 2 };
    },
    where() {
      return { x: feet.x, y: feet.y, z: feet.z, yaw: look.yaw };
    },
    shaft: (h) => onRungs(h),
    putCapsule() {
      capsuleBody?.teleport(tube.mouth());
    },
    grip(id: string, amount: number) {
      const g = targets.find((t) => t.id === id)!.grip!;
      g.start?.(new THREE.Vector3());
      const taken = g.move(amount);
      g.end?.(false);
      return taken;
    },
    state() {
      return {
        door: door.angle,
        free: door.free,
        versions: versionDoors.map((v) => v.door.progress),
        cabinet: cabinet.progress,
        tube: tube.idle,
        switches: board.switches.map((sw, pos) => ({ v: sw.v, on: board.isOn(pos) })),
        lantern: board.lanternDown,
        dark: blackout >= 0,
        hammer: !!hammer,
        answer,
        stone: stone.broken,
        capsule: capsuleBody ? "loose" : tube.loaded ? "loaded" : "none",
        held: grabber.held?.name ?? "",
        jugs: jugs.map(({ spot, jug }) => ({ id: spot.id, x: jug.body.position.x, z: jug.body.position.z, fill: jug.fill, tipped: jug.tipped })),
        crates: crates.map(({ id, body }) => ({ id, x: body.position.x, y: body.position.y, z: body.position.z })),
      };
    },
  };

  const spot = (): Spot | null => {
    if (leaving) return leaving.spot;
    if (outgoing) return outgoing.spot;
    if (phase === "fall" || phase === "ride" || character.mode === "fly") return null;
    return { x: feet.x, z: feet.z, yaw: look.yaw };
  };

  function onRungs(h: Handoff) {
    const p = absolute(shaftFrame, h);
    character.teleport(new THREE.Vector3(...p.position));
    character.body.velocity.set(...p.velocity);
    look.set(Math.atan2(-p.look[0], -p.look[2]), Math.asin(Math.max(-1, Math.min(1, p.look[1]))));
    climbed = p.position[1];
    if (h.phase === "climb") {
      character.fly(true);
      setPhase("walk");
    } else {
      character.fly(false);
      setPhase("fall");
    }
  }

  const enter = (entry: Entry) => {
    look.pitchRange = [-LOOK.pitch, LOOK.pitch];
    audio.pause(false);
    if (import.meta.env.DEV) window.__vault = test;
    if (entry.kind === "cold") {
      look.set(rest.yaw, rest.pitch);
      return;
    }
    onRungs(entry.h);
  };

  yield;
  return {
    scene,
    clear: palette.space,
    feet: () => character.feet,
    enter,
    leave() {
      saveSpot(FOOT);
      grabber.release();
      pocket.at("vault:version-door", false);
      audio.pause(true);
      if (import.meta.env.DEV && window.__vault === test) delete window.__vault;
    },
    frame,
    idle(dt) {
      time += dt;
      flicker(ante.lampGlow, time);
      flicker(ante.capGlow, time * 0.4);
    },
    intercept,
    attach(s) {
      shell = s as Shell | null;
      shell?.hud({ ...hud });
    },
    after() {
      if (!outgoing || sent || !shell) return;
      sent = true;
      saveSpot(outgoing.spot);
      shell.handoff(outgoing.route, outgoing.h);
    },
    pause: (hidden) => audio.pause(hidden),
    dispose() {
      freightLock.dispose();
      pocket.at("vault:version-door", false);
      offWatch();
      grabber.release();
      jugs.forEach(({ jug }) => jug.dispose());
      character.dispose();
      world.clear();
      disposeTree(scene);
      glowTex.dispose();
      if (import.meta.env.DEV && window.__vault === test) delete window.__vault;
    },
  };
}
