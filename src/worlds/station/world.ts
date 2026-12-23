import * as THREE from "three";
import { aimPlane, box, sphere, zone, World as Physics, type Body, type Zone } from "../../engine/physics3d";
import type { Handoff } from "../../engine/handoff";
import type { Interact } from "../../engine/interact";
import { absolute, frameOf, relative, type Pose } from "../../engine/portals";
import type { Cold, Entry, Place, PlaceContext } from "../../engine/realm";
import { REACH } from "../../engine/reach";
import { pocket } from "../../pocket";
import { createAirlockView } from "./airlockView";
import { createCollar, LEAF_SIZE, UNDOCK_AT } from "./collar";
import { dockPath } from "./dock";
import { bayDoor, CELL_CRATE } from "./bayView";
import { createCubeView } from "./cubeView";
import { CHAIN, createCrew, VENDING_PLACE } from "./crew";
import { createDeckView, MISSING_STAR, SCOPE_EYE } from "./deckView";
import { disposeTree, shared } from "./geo";
import { DOWN, faceOnPlate, visit, type Face, type Tour } from "./gravity";
import { createHubView, LOCKER_CODE } from "./hubView";
import { areaAt, BAY, CUBE, CUBE_CENTER, GARDEN_DOOR, SPAWN, type Area, type V3 } from "./layout";
import { browserSeed, gardenRegion, mountGarden } from "../garden/mount";
import { createLodger, createLodgerView, feed, stepLodger } from "./lodger";
import { createGrowView } from "./growView";
import { createJugs } from "./jugs";
import { jugMouth } from "../inside/mouth";
import { restoreLoose, snapLoose, type Loose } from "./loose";
import { createNookView } from "./nookView";
import { CROSS, HATCH_H, HATCH_W, TUBE } from "./passage";
import { Player } from "./player";
import { ITEM, PLACE, UNLOCK } from "./pocket";
import { capacity, createGrid, drawn, LOADS, type Load } from "./power";
import { Props, type Prop } from "./props";
import { buildRooms } from "./rooms";
import { mountHidden } from "./hidden";
import { loadProgress, storeProgress } from "./save";
import type { Collider } from "./shell";
import { StationSound, TAPE } from "./sound";
import { heard } from "../../features/jukebox/songs";
import { BEACONS, COLLAR, buildExterior, buildExteriorPod } from "./exterior";
import { createLabHatch } from "./labHatch";
import { edgeOpen } from "../../secrets/keys";
import { growMoonBelow, moonMatrix } from "./moonBelow";
import { createPodRig, HANDOFF, RELEASE, SEAT_EYE, SEAT_PITCH, SEAT_YAW, SETTLE } from "./podRide";
import { buildScopeField, buildStars, SCOPE_LAYER } from "./space";
import { Targets, type Target } from "./targets";
import { createTinker, partMesh, PARTS, SNAP, type Part } from "./tinker";
import { createUvView } from "./uvView";
import { SIGHT } from "../ringline/routes";
import { buildSight } from "../ringline/sight";

const SATELLITE = "satellite";
const SATELLITE_LAPS = 3;

export type Mode = "intro" | "play" | "scope" | "launch";

export interface HudState {
  mode: Mode;
  area: Area;
  hover: string;
  held: string | null;
  airlock: string;
  pressure: string;
  floor: string;
  power: string;
  grounded: boolean;
  zeroG: boolean;
  walked: number;
  crouched: boolean;
  paused: boolean;
  frame: number;
  ready: boolean;
}

export interface StationApi {
  sound: StationSound;
  leaveScope(): void;
  throwHeld(): void;
  drop(): void;
}

export interface Hud {
  root: HTMLElement;
  connect(api: StationApi): void;
  state(patch: Partial<HudState>): void;
  intro(on: boolean): void;
  leave(route: string, handoff: Handoff): void;
}

declare global {
  interface Window {
    __station?: StationTest;
  }
}

const VISIBLE: Record<Area, Area[]> = {
  airlock: ["airlock", "spine"],
  spine: ["airlock", "spine", "hub", "duct"],
  duct: ["duct", "spine", "nook"],
  nook: ["nook", "duct"],
  hub: ["hub", "spine", "cube", "bay", "deck"],
  cube: ["cube", "hub"],
  bay: ["bay", "hub"],
  deck: ["deck", "hub"],
};

const G = 9.8;
const region = (min: V3, max: V3) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
const SEAT_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(SEAT_PITCH, SEAT_YAW, 0, "YXZ"));
const yawOf = (d: V3) => Math.atan2(-d[0], -d[2]);
const SOCKET = new THREE.Vector3(0, 0.75, -18.55);
const LODGER_HOME: V3 = [18, 4, -16];
const SHIP = new THREE.Box3(new THREE.Vector3(-1.5, -0.1, 8.3), new THREE.Vector3(1.5, 2.6, 11.2));
const DECK = [new THREE.Box3(new THREE.Vector3(-4.5, 0.8, -37.1), new THREE.Vector3(4.5, 3.2, -36.9)), new THREE.Box3(new THREE.Vector3(-3, -0.1, -35), new THREE.Vector3(3, 0.05, -31))];
const spawnYaw = () => SPAWN.yaw + (innerWidth < innerHeight * 0.8 ? 0.7 : 0.25);

export type StationTest = {
  skipIntro(): void;
  place(p: number[], yaw: number, pitch: number): void;
  face(at: string | number[]): void;
  use(id: string): void;
  view(): { yaw: number; pitch: number };
  state(): { dial: { flash: number }; nudge: number } & Record<string, unknown>;
} & Record<string, unknown>;

export function* buildStation(ctx: PlaceContext, cold: Cold | null): Generator<unknown, Place> {
  const calm = ctx.reduced;
  const sound = new StationSound();
  ctx.own(() => sound.close());
  const { camera, look, controls, touch } = ctx;
  const earRight = new THREE.Vector3();
  sound.listen(() => ({ pos: camera.position, right: earRight.set(1, 0, 0).applyQuaternion(camera.quaternion) }));
  const interact = Object.create(ctx.interact, { register: { value: ctx.register } }) as Interact;
  const scene = new THREE.Scene();
  let hud: Hud | null = null;

  const progress = loadProgress();
  const save = () => storeProgress(progress);
  const grid = createGrid(pocket.found(UNLOCK.uv), pocket.found(UNLOCK.cell));
  for (const l of progress.on) if (l !== "uv" || grid.fuse) grid.on[l] = true;
  while (drawn(grid) > capacity(grid)) grid.on[LOADS.filter((l) => grid.on[l]).pop()!] = false;

  const rooms = buildRooms();
  for (const r of rooms.meshes) scene.add(r.mesh);
  yield;
  const exterior = buildExterior();
  scene.add(exterior);
  const exteriorPod = buildExteriorPod();
  scene.add(exteriorPod);
  yield;
  const moon = yield* growMoonBelow(moonMatrix());
  scene.add(moon.group);
  yield;
  const stars = buildStars();
  scene.add(stars, buildScopeField(SCOPE_EYE, MISSING_STAR));
  moon.group.traverse((m) => m.layers.enable(SCOPE_LAYER));
  stars.layers.enable(SCOPE_LAYER);
  const sight = buildSight(SCOPE_LAYER, SCOPE_EYE);
  scene.add(sight.group);
  yield;
  const leaning = new Set<string>();
  const arrival = cold?.handoff ?? null;
  const fromLamp = arrival?.edge === "headlamp" ? absolute(frameOf("headlamp", "station"), arrival) : null;
  const beacons = BEACONS.map((b) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(b.size, 0), new THREE.MeshBasicMaterial({ color: b.color }));
    m.position.set(...b.pos);
    scene.add(m);
    return { mesh: m, phase: b.phase };
  });

  const hemi = new THREE.HemisphereLight("#8d91a6", "#343849", 1.2);
  scene.add(hemi);
  const lamp = new THREE.PointLight("#fff4e2", 6, 9, 1.4);
  scene.add(lamp);
  const darkSky = new THREE.Color("#6a4c94");
  const darkGround = new THREE.Color("#2a1c3a");
  const litSky = new THREE.Color("#a3a7ba");
  const litGround = new THREE.Color("#3a3e50");
  const darkLamp = new THREE.Color("#ff4d6d");
  const litLamp = new THREE.Color("#fff4e2");

  const gardenBox = gardenRegion(GARDEN_DOOR);
  gardenBox.min.x = 6.55;
  const stationZones: Zone[] = [
    zone.plane(new THREE.Vector3(0, -G, 0), region([-6.5, -1, -38], [6.5, 5.2, 8.5]), { priority: 2 }),
    zone.plane(new THREE.Vector3(0, -G, 0), region([-8.2, -1, -12.6], [-6.5, 3, -9]), { priority: 2 }),
    zone.plane(new THREE.Vector3(0, -G, 0), region([-9.38, -1, -21.4], [-6.5, 3, -18.6]), { priority: 2 }),
    zone.plane(new THREE.Vector3(0, -G, 0), region([6.5, -1, -21.6], [9.38, 3, -18.4]), { priority: 2 }),
    zone.plane(new THREE.Vector3(0, -G, 0), region([-8.8, -1, -34.2], [-6.5, 3, -31.8]), { priority: 2 }),
    zone.plane(new THREE.Vector3(0, -G, 0), gardenBox, { priority: 2 }),
  ];
  const cubeG = new THREE.Vector3(0, 0, 0);
  const cubeZone = zone.plane(cubeG, region(CUBE.min, CUBE.max));
  const moonZone = zone.sphere(new THREE.Vector3(...CUBE_CENTER), 1.5, { g: G, range: 5.5, priority: 1, name: "pocket moon" });
  const physics = new Physics({ gravity: [...stationZones, cubeZone] });

  const addStatic = (c: Collider) =>
    physics.add({
      shape: box(c.half[0] * 2, c.half[1] * 2, c.half[2] * 2),
      kind: "static",
      position: new THREE.Vector3(...c.center),
      quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw),
      friction: 0.7,
      restitution: 0.15,
    });
  rooms.colliders.forEach(addStatic);
  const kinematic = (size: V3, pos: THREE.Vector3) => physics.add({ shape: box(...size), kind: "kinematic", position: pos.clone() });
  const place = (b: Body, p: THREE.Vector3, dt: number) => {
    b.velocity.subVectors(p, b.position).divideScalar(Math.max(dt, 1e-3));
    b.previous.position.copy(b.position);
    b.position.copy(p);
  };

  const played: Record<string, number> = {};
  const play: StationSound["play"] = (cue, strength, at) => {
    played[cue] = (played[cue] ?? 0) + 1;
    sound.wake();
    sound.play(cue, strength, at);
  };
  let alive = true;
  const docking = arrival?.edge === "station-dock";
  const fromLab = arrival?.edge === "lab" ? absolute(frameOf("lab", "station"), arrival) : null;
  let mode: Mode = cold && !calm && (docking || (!arrival && !progress.seen)) ? "intro" : "play";
  let introT = 0;

  const PLAY_PITCH: [number, number] = [-1.3, 1.3];
  const resume = cold && !arrival && progress.airlock ? progress.spot : null;
  let startYaw = fromLab ? yawOf(fromLab.look) : resume ? resume.yaw : spawnYaw();
  let dock = dockPath(docking ? arrival : null, startYaw);
  let playView = { yaw: startYaw, pitch: 0 };
  const eye = new THREE.Vector3();
  const near = new THREE.Vector3();
  const intercept = (source: Parameters<NonNullable<Place["intercept"]>>[0]) => {
    if (mode !== "play") return true;
    if (!player.grabber.held) return false;
    if (source !== "key") throwHeld();
    return true;
  };
  const offers: Record<string, string[]> = { "fuse-socket": [ITEM.fuse], vending: [CHAIN.token], "cube-cradle": [ITEM.moon], tinker: [ITEM.glowbulb] };
  const offer = (t: Target, items: string[]) => {
    const item = items.find((i) => pocket.has(i));
    if (!item) {
      play("dead", 0.5);
      return;
    }
    pocket.hold(item);
    t.press?.();
    pocket.use(true);
  };
  const withOffer = (t: Target): Target => (offers[t.id] ? { ...t, press: () => offer(t, offers[t.id]) } : t);
  const targets = new Targets(interact, (t) => mode === "play" && t.meshes[0].getWorldPosition(near).distanceTo(eye) < REACH + 3);
  const noted: Record<string, number> = {};
  const airlock = createAirlockView(scene, progress.airlock, {
    play,
    aimed: (id) => aimed(id),
    near: () => mode === "play" && area === "airlock",
    hiss: (l, p) => sound.setHiss(l, p),
    note: (name) => ((noted[name] = (noted[name] ?? 0) + 1), play(name.slice("airlock:".length) as Parameters<typeof play>[0])),
    calm,
    opened: () => {
      progress.airlock = true;
      save();
    },
    relieved: () => pocket.unlock(UNLOCK.relief),
  });
  airlock.targets.forEach((t) => targets.add(withOffer(t)));
  airlock.colliders.forEach(addStatic);
  const airlockLeaves = [kinematic([0.8, 2.2, 0.14], new THREE.Vector3(-0.4, 1.1, 0)), kinematic([0.8, 2.2, 0.14], new THREE.Vector3(0.4, 1.1, 0))];
  yield;

  const hub = createHubView(scene, grid, pocket.found(UNLOCK.locker), {
    play,
    calm,
    changed: (load) => powerChanged(load),
    lockerOpened: () => pocket.unlock(UNLOCK.locker),
    takeFinder: () => {
      play("pickup");
      pocket.give(ITEM.finder);
    },
    hasFinder: () => pocket.has(ITEM.finder),
  });
  hub.targets.forEach((t) => targets.add(withOffer(t)));
  hub.colliders.forEach(addStatic);
  physics.add({ shape: box(1.1, 2.1, 0.55), kind: "static", position: new THREE.Vector3(4.05, 1.05, -24.05), quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 4) });
  yield;

  let floor: Face | null = grid.on.gravity ? "-y" : null;
  const tour: Tour = { visited: [] };
  let moonOn = false;
  let cradled = false;
  let moonBody: Body | null = null;
  const moonCenter = new THREE.Vector3(...CUBE_CENTER);
  const lastOrbit = new THREE.Vector3();
  let orbitWalk = 0;
  let orbited = false;
  const cube = createCubeView(scene, LOCKER_CODE, {
    calm,
    cradle: () => {
      if (pocket.held() === ITEM.moon) cradled = true;
    },
  });
  cube.targets.forEach((t) => targets.add(withOffer(t)));
  const cubeDoor = kinematic([0.12, 2.6, 2.4], cube.door.position);
  yield;

  const nook = createNookView(scene, progress.pried, {
    play,
    takeFuse: () => {
      play("pickup");
      pocket.give(ITEM.fuse);
    },
    takeRation: () => {
      play("pickup");
      pocket.give(ITEM.ration);
    },
    hasFuse: () => pocket.has(ITEM.fuse) || grid.fuse,
    hasRation: () => pocket.has(ITEM.ration) || pocket.found(UNLOCK.fed),
    pried: () => {
      progress.pried = true;
      save();
      physics.remove(panelBody);
      const pos = nook.panel.position.clone().add(new THREE.Vector3(0.25, 0.55, 0));
      scene.remove(nook.panel);
      const loose = props.boxThing([pos.x, pos.y, pos.z], [0.06, 1.1, 1.2], "#b9bcc6", "Panel", 5);
      loose.body.velocity.set(1.6, 0.6, 0.2);
      loose.body.angular.set(0, 0.4, -1.2);
    },
    song: () => playSong(),
  });
  nook.targets.forEach((t) => targets.add(withOffer(t)));
  nook.colliders.forEach(addStatic);
  const panelBody = physics.add({ shape: box(0.12, 1.1, 1.2), kind: "static", position: new THREE.Vector3(-1.29, 0.55, -7) });
  if (progress.pried) physics.remove(panelBody);
  [
    { center: [-7.0, 0.3, -11.5], half: [0.9, 0.3, 0.9] },
    { center: [-3.35, 0.45, -11.8], half: [0.25, 0.45, 0.6] },
    { center: [-4.9, 0.35, -12.22], half: [0.7, 0.35, 0.23] },
  ].forEach((c) => addStatic({ center: c.center as V3, half: c.half as V3, yaw: 0 }));
  yield;

  const crew = createCrew(scene, { play, has: (id) => pocket.has(id), give: (id) => pocket.give(id) });
  crew.targets.forEach((t) => targets.add(withOffer(t)));
  crew.colliders.forEach(addStatic);
  yield;

  const grow = createGrowView(scene, pocket.has(ITEM.glowbulb) || pocket.found(UNLOCK.tinker), {
    play,
    harvest: () => pocket.give(ITEM.glowbulb),
  });
  grow.targets.forEach((t) => targets.add(withOffer(t)));
  grow.colliders.forEach(addStatic);
  yield;

  const tinker = createTinker(scene, pocket.found(UNLOCK.tinker), { play });
  tinker.targets.forEach((t) => targets.add(withOffer(t)));
  const tinkerBody = kinematic([0.6, 1.25, 0.45], tinker.position.clone().setY(0.63));
  yield;

  const deck = createDeckView(scene, {
    play,
    calm,
    scope: () => enterScope(),
    ready: () => ctx.ready("moon"),
    launch: () => edgeOpen("pod", "station") && launch(),
  });
  deck.targets.forEach((t) => targets.add(withOffer(t)));
  const podHatch = kinematic([0.1, 2.2, 1.6], deck.hatch.position);
  const pod = createPodRig(scene);
  let boarded = false;
  const launchFrom = new THREE.Vector3();
  const launchQ = new THREE.Quaternion();
  yield;

  const labHatch = createLabHatch(scene, { play, open: !!fromLab });
  labHatch.targets.forEach((t) => targets.add(t));
  labHatch.colliders.forEach(addStatic);
  const hatchPose = labHatch.pose();
  const labDoor = physics.add({ shape: box(HATCH_W, HATCH_H - 0.04, 0.06), kind: "kinematic", position: hatchPose.position.clone(), quaternion: hatchPose.quaternion.clone() });
  let labArmed = false;
  const collar = createCollar(scene, { play, open: mode === "intro" });
  yield;
  collar.targets.forEach((t) => targets.add(t));
  const collarLeaves = collar.update(0, true).map((p) => kinematic(LEAF_SIZE, p));
  let departure: { route: string; handoff: Handoff } | null = null;
  yield;

  const bayDoorMesh = bayDoor();
  scene.add(bayDoorMesh);
  const bayDoorBody = kinematic([0.16, 2.6, 2.8], new THREE.Vector3(9.45, 1.3, -20));
  let bayOpen = progress.bay ? 1 : 0;
  const uv = createUvView(scene);
  const uvLevel = { value: grid.on.uv ? 1 : 0 };
  const lit = { value: grid.on.lights ? 1 : 0 };

  const props = new Props(physics, scene);
  props.helmetBox([0.8, 0.14, 3.9]);
  props.clipboard([-0.9, 0.02, 1.3]);
  props.boxThing([-3.2, 0.2, -17.0], [0.55, 0.28, 0.3], "#ff4d6d", "Toolbox", 6);
  props.ball([2.6, 0.4, -16.6], "#2fc6b3", "Ball", 0.24, 0.6);
  props.ball([-5.6, 0.3, -11.0], "#ffcf3f", "Squishy ball", 0.16, 0.3);
  props.boxThing([-2.6, 0.08, -29.8], [0.1, 0.13, 0.1], "#f3f2ee", "Mug", 0.3);
  ["#ff4d6d", "#ffcf3f", "#2fc6b3", "#a26bff"].forEach((hex, i) => props.weight([-15.5 + i * 1.2, 0.25, -17.2 - (i % 2) * 0.6], hex));
  props.boxThing([-12.0, 0.45, -22.6], [0.5, 0.9, 0.5], "#5d6680", "Chair", 8);
  props.boxThing([-14.5, 0.07, -21.5], [0.1, 0.13, 0.1], "#ffcf3f", "Mug", 0.3);
  props.boxThing([11.2, 1.4, -19.0], [0.08, 0.42, 0.06], "#ff4d6d", "Wrench", 1.2);
  const crates = props.crates(grid.cell);
  const crate7 = crates.find((c) => c.crate === CELL_CRATE)!;
  let cellReleased = grid.cell;
  let cell: Prop | null = null;
  yield;

  yield;
  const lodger = createLodger(LODGER_HOME);
  const lodgerView = createLodgerView();
  scene.add(lodgerView.group, lodgerView.tentacles);
  const lodgerBody = physics.add({ shape: sphere(0.5), kind: "kinematic", position: new THREE.Vector3(...LODGER_HOME) });
  let pearl: THREE.Mesh | null = null;
  let pearlPending = false;
  const off: (() => void)[] = [];
  off.push(
    pocket.onUse(ITEM.fuse, () => {
      grid.fuse = true;
      hub.showFuse();
    }),
    pocket.onUse(ITEM.ration, () => {
      feed(lodger);
      play("purr");
      pearlPending = true;
    }),
    pocket.onUse(ITEM.finder, () => {
      play("spin");
    }),
    pocket.onUse(CHAIN.token, () => crew.vend()),
    pocket.onUse(ITEM.glowbulb, () => tinker.wake()),
  );

  const player = new Player(physics, new THREE.Vector3(...(fromLab ? fromLab.position : fromLamp ? fromLamp.position : resume ? resume.pos : SPAWN.pos)));
  if (fromLab) player.controller.body.velocity.set(...fromLab.velocity);
  let area: Area = "airlock";
  let walked = 0;
  const lastFeet = player.feet.clone();
  let launchT = 0;
  let shake = 0;
  let frame = 0;
  let time = 0;
  let impactBudget = 0;
  let hudTimer = 0;
  let plateCooldown = 0;
  const aimDir = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const powerChanged = (load: Load) => {
    progress.on = LOADS.filter((l) => grid.on[l]);
    save();
    if (load === "gravity") {
      if (grid.on.gravity) {
        floor = floor ?? "-y";
        play("spin");
      } else {
        floor = null;
        play("whoosh");
      }
      wakeAll();
    }
    if (load === "bay" && grid.on.bay && bayOpen < 0.5) {
      play("rumble");
      progress.bay = true;
      save();
    }
    if (load === "lights") shared.flicker.value = 0.3;
  };

  const wakeAll = () => {
    props.list.forEach((p) => p.body.wake());
    jugs.forEach((j) => j.body.wake());
  };

  const playSong = () => {
    TAPE.steps.forEach((n, i) => window.setTimeout(() => alive && play(i % 3 === 2 ? "chirp" : "beep", 1), (i * TAPE.gap + n * TAPE.lean) * 1000));
    if (sound.awake) heard("tape");
    if (area === "bay" || dist(lodger.pos) < 12) lodger.vel[1] += 0.5;
  };

  const dist = (p: V3) => player.feet.distanceTo(tmp.set(...p));
  const dist3 = (p: V3) => eye.distanceTo(tmp.set(...p));
  const aimed = (id: string) => mode === "play" && interact.hovered?.id.split(":")[0] === id;

  const enterScope = () => {
    mode = "scope";
    playView = { yaw: look.yaw, pitch: look.pitch };
    look.pitchRange = [-0.2, 1.2];
    look.zoom = 5;
    look.set(Math.atan2(-MISSING_STAR.x, -MISSING_STAR.z) + 0.12, Math.asin(MISSING_STAR.y) - 0.03);
    pocket.at(PLACE.telescope, false);
  };
  const leaveScope = () => {
    if (mode !== "scope") return;
    mode = "play";
    look.pitchRange = PLAY_PITCH;
    look.zoom = 1;
    look.set(playView.yaw, playView.pitch);
    pocket.at(PLACE.telescope, false);
  };

  const launch = () => {
    mode = "launch";
    launchT = 0;
    play("launch");
    player.grabber.release();
    launchFrom.copy(camera.position);
    launchQ.copy(camera.quaternion);
  };

  const board = () => {
    boarded = true;
    deck.board();
    pod.board([deck.pod, deck.hatch, exteriorPod]);
    const keep = new Set<THREE.Object3D>([exterior, pod.rig, moon.group, stars, hemi, lamp, ...beacons.map((b) => b.mesh)]);
    for (const child of scene.children) child.visible = keep.has(child);
    moon.group.visible = stars.visible = !galaxy;
    look.pitchRange = [-1.45, 1.2];
    look.set(SEAT_YAW, SEAT_PITCH);
  };

  const ride = (dt: number) => {
    launchT += dt;
    pod.step(launchT);
    if (launchT < SETTLE) {
      const u = launchT / SETTLE;
      const e = u * u * (3 - 2 * u);
      camera.position.lerpVectors(launchFrom, SEAT_EYE, e);
      camera.quaternion.slerpQuaternions(launchQ, SEAT_Q, e);
      return false;
    }
    if (!boarded) board();
    pod.eye(camera.position);
    camera.quaternion.setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, "YXZ")).premultiply(pod.rig.quaternion);
    return launchT >= HANDOFF && ctx.cross("pod", { position: camera.position.toArray(), look: camera.getWorldDirection(tmp).toArray(), velocity: pod.velocity.toArray() }, "ride");
  };

  let suspended = false;
  let touchShown = true;
  const gesture = () => {
    sound.wake();
    if (mode === "intro" && introT > 0.4) endIntro();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as HTMLElement).closest?.("a,button,input,textarea")) return;
    const down = e.type === "keydown";
    if (e.code === "KeyW" || e.code === "ArrowUp") {
      if (down) leaning.add(e.code);
      else leaning.delete(e.code);
    }
    if (!down) return;
    gesture();
    if (!e.repeat && key(e.code)) e.preventDefault();
  };
  ctx.listen("keydown", onKey);
  ctx.listen("keyup", onKey);
  ctx.listen("pointerdown", gesture);
  ctx.listen("contextmenu", (e) => e.preventDefault());

  const throwHeld = () => {
    const b = player.grabber.throw(aimDir.clone(), player.controller.up);
    if (b) play("whoosh", 0.4);
  };

  const propTarget = (p: Prop): Target => ({
    id: `prop-${p.body.id}`,
    label: () => p.label,
    meshes: [p.object],
    enabled: () => !player.grabber.held,
    press: () => {
      player.grabber.grab(p.body, p.body.position.clone(), eye);
      play("pickup");
    },
  });

  const propTargets = new Map<Prop, Target>();
  const addProp = (p: Prop) => propTargets.set(p, targets.add(propTarget(p)));
  const partProps = new Map<Part, Prop>();
  if (!tinker.awake) {
    for (const part of Object.keys(PARTS) as Part[]) {
      const d = PARTS[part];
      const prop = props.add(partMesh(part), { shape: box(...d.size), position: new THREE.Vector3(...d.spawn), mass: d.mass, restitution: 0.3, friction: 0.6, angular: new THREE.Vector3(0, part === "wheel" ? 2.5 : 0, 0) }, d.label, "thing");
      partProps.set(part, prop);
    }
  }
  props.list.forEach(addProp);
  yield;
  const jugs = createJugs(physics, scene);
  const jugBodies = new Set(jugs.map((j) => j.body));
  off.push(mountHidden({ scene, world: physics, character: player.controller, interact, grabber: player.grabber }));
  const loose: Loose[] = [
    ...props.list.map((p, i): Loose => ({ key: `p${i}`, body: p.body, live: () => props.of(p.body) === p })),
    ...jugs.map((j, i): Loose => ({ key: `j${i}`, body: j.body, jug: j, live: () => true })),
  ];
  if (progress.airlock) restoreLoose(loose, progress.loose);
  yield;
  const garden = mountGarden({
    scene,
    world: physics,
    frame: GARDEN_DOOR,
    interact,
    camera,
    eye,
    reduced: calm,
    store: localStorage,
    tz: new Date().getTimezoneOffset(),
    now: Date.now,
    seed: browserSeed,
    grab: (b) => {
      player.grabber.grab(b, b.position.clone(), eye);
      play("pickup");
    },
    held: () => player.grabber.held,
    drop: () => player.grabber.release(),
    outside: (on) => {
      exterior.visible = on || mode === "intro";
    },
  });
  yield;
  const mouth = jugMouth({ jugs, world: physics, controller: player.controller, look, camera, arrival, open: () => edgeOpen("jug", "station") });
  jugs.forEach((j, i) =>
    targets.add({
      id: `jug-${i}`,
      label: () => "Water jug",
      meshes: [j.object],
      enabled: () => !player.grabber.held,
      press: () => {
        player.grabber.grab(j.body, j.body.position.clone(), eye);
        play("pickup");
      },
    }),
  );
  const removeProp = (p: Prop) => {
    if (player.grabber.held === p.body) player.grabber.release();
    targets.remove(propTargets.get(p)!);
    propTargets.delete(p);
    props.remove(p);
  };

  const key = (code: string) => {
    if ((code === "Escape" || code === "KeyE" || code === "Enter") && mode === "scope") {
      leaveScope();
      return true;
    }
    if (code === "KeyE" && player.grabber.held) {
      player.grabber.release();
      return true;
    }
    return false;
  };

  const setVisible = (a: Area) => {
    if (mode === "launch") return;
    const show = VISIBLE[a];
    for (const r of rooms.meshes) r.mesh.visible = (mode !== "intro" || introT >= dock.approach) && show.includes(r.area);
    exterior.visible = mode === "intro";
    collar.ship.visible = mode !== "intro" && (a === "airlock" || a === "spine");
  };

  const endIntro = () => {
    if (mode !== "intro") return;
    mode = "play";
    progress.seen = true;
    save();
    hud?.intro(false);
    collar.shut();
    setVisible(area);
  };
  setVisible(area);

  physics.onImpact((imp) => {
    const other = imp.a === crate7.body ? imp.b : imp.b === crate7.body ? imp.a : null;
    const hitter = other && props.of(other);
    if (hitter && hitter.kind !== "crate" && !cellReleased && imp.speed > 2.6) releaseCell(imp.speed);
    if (imp.speed < 1.1 || impactBudget > 6) return;
    impactBudget++;
    const p = props.of(imp.a) ?? props.of(imp.b);
    if (p?.kind === "weight" || p?.kind === "crate") play("thud", imp.speed / 5, imp.point);
    else if (p) play("clatter", imp.speed / 6, imp.point);
  });

  const releaseCell = (speed: number) => {
    cellReleased = true;
    play("clunk", 1.2);
    play("bolt");
    crate7.object.getObjectByName("latch")!.visible = false;
    const at = crate7.body.position.clone();
    cell = props.cell(at.add(new THREE.Vector3(0, 0.1, 0)), crate7.body.velocity.clone().add(new THREE.Vector3(0, Math.min(2, speed * 0.3), 0)));
    addProp(cell);
  };

  const insertCell = (p: Prop) => {
    removeProp(p);
    cell = null;
    grid.cell = true;
    play("clunk", 1.4);
    play("equal");
    pocket.unlock(UNLOCK.cell);
  };

  let spotT = 0;
  let hadLock = false;
  let wasLocked = false;
  let paused = false;
  let galaxy = false;
  let sent = false;
  let ready = false;
  const hudState: HudState = { mode, area, hover: "", held: null, airlock: airlock.model.state, pressure: "0.00", floor: "-y", power: "0/3", grounded: false, zeroG: false, walked: 0, crouched: false, paused: false, frame: 0, ready: false };
  const pushHud = (patch: Partial<HudState>) => {
    Object.assign(hudState, patch);
    hud?.state(patch);
  };

  const beaconMeshes = new Set<THREE.Object3D>(beacons.map((b) => b.mesh));
  const kept = new Set<THREE.Object3D>([exterior, exteriorPod, garden.root, moon.group, stars, hemi, lamp, ...beaconMeshes]);
  let stowed: Map<THREE.Object3D, boolean> | null = null;
  const stow = (on: boolean) => {
    if (on === !!stowed) return;
    if (on) {
      stowed = new Map();
      for (const c of scene.children) {
        if (kept.has(c)) continue;
        stowed.set(c, c.visible);
        c.visible = false;
      }
      exterior.visible = true;
      return;
    }
    for (const [c, v] of stowed!) c.visible = v;
    stowed = null;
    setVisible(area);
  };
  const viewer = new THREE.Vector3();
  const blink = () => {
    for (const b of beacons) b.mesh.visible = (mode === "intro" || boarded || !!stowed) && (time * 0.8 + b.phase) % 1 < 0.18;
  };
  if (!cold) stow(true);

  const update = (step: number) => {
    if (sent) return;
    if (look.locked && !wasLocked) (document.activeElement as HTMLElement | null)?.blur();
    wasLocked = look.locked;
    if (look.locked) hadLock = true;
    const pause = mode === "play" && hadLock && !look.locked && look.input === "mouse";
    if (pause !== paused) {
      paused = pause;
      sound.pause(pause);
      pushHud({ paused: pause });
    }
    if (paused) return;
    const dt = Math.min(0.05, step);
    time += dt;
    frame++;
    impactBudget = Math.max(0, impactBudget - dt * 12);
    plateCooldown -= dt;

    look.update(dt);

    const c = player.controller;
    const g = physics.gravityAt(c.body.position, tmp).length();
    const zeroG = g < 0.6;
    const playing = mode === "play";
    const free = playing || boarded;
    look.enabled = free || mode === "scope";
    if (suspended !== (mode === "scope")) ctx.suspend((suspended = mode === "scope"));
    if (touchShown !== playing) touch.show((touchShown = playing));
    c.yaw = look.yaw;
    c.pitch = look.pitch;
    if ((c.mode === "fly") !== (playing && zeroG)) c.fly(playing && zeroG);
    if (playing) controls.read(c.input);
    else Object.assign(c.input, { x: 0, z: 0, run: false, jump: false });
    mouth.gate(c.input);
    const feetNow = player.feet;
    const ax = feetNow.x;
    const az = feetNow.z;
    const near = (x0: number, x1: number, z0: number, z1: number) => ax > x0 && ax < x1 && az > z0 && az < z1;
    c.input.crouch = playing && (c.input.crouch || area === "duct" || near(-1.3, -0.35, -8, -6) || near(-5.2, -3.6, -9.7, -8.6));

    for (const [i, leaf] of airlockLeaves.entries()) place(leaf, tmp.set((i ? 0.4 : -0.4) + (i ? 1 : -1) * airlock.model.door * 0.82, 1.1, 0), dt);
    place(cubeDoor, tmp.copy(cube.door.position), dt);
    place(podHatch, tmp.copy(deck.hatch.position), dt);
    const hp = labHatch.pose();
    labDoor.drive(hp.position, hp.quaternion, dt);
    garden.update(dt);
    collar.update(dt, calm).forEach((p, i) => place(collarLeaves[i], p, dt));
    collar.ramp(playing && collar.open && feetNow.z > 5.4 && edgeOpen("station-undock", "station"), dt, calm);
    if (grid.on.bay && bayOpen < 1) bayOpen = Math.min(1, bayOpen + dt / 2.2);
    bayDoorMesh.position.y = (calm ? Math.round(bayOpen) : 1 - (1 - bayOpen) ** 3) * 2.62;
    place(bayDoorBody, tmp.set(9.45, 1.3 + bayDoorMesh.position.y, -20), dt);

    if (moonOn) {
      cubeG.set(0, 0, 0);
    } else if (floor && grid.on.gravity) cubeG.set(...DOWN[floor]).multiplyScalar(G);
    else cubeG.set(0, 0, 0);
    aimPlane(cubeZone, cubeG);

    const lodgerSense = { player: [ax, feetNow.y, az] as V3, playerSpeed: c.body.velocity.length(), dark: lit.value < 0.5, food: pocket.held() === ITEM.ration };
    stepLodger(lodger, lodgerSense, { min: BAY.min, max: BAY.max }, dt);
    place(lodgerBody, tmp.set(...lodger.pos), dt);
    if (pearlPending && lodger.eatT <= 0) {
      pearlPending = false;
      pearl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), new THREE.MeshBasicMaterial({ color: "#fff1c9" }));
      pearl.position.set(lodger.pos[0], lodger.pos[1] - 0.5, lodger.pos[2]);
      scene.add(pearl);
      const pm = pearl;
      targets.add({
        id: "pearl",
        label: () => "Pearl",
        meshes: [pm],
        enabled: () => pm.visible,
        press: () => {
          pm.visible = false;
          play("pickup");
          pocket.give(ITEM.pearl);
          return null;
        },
      });
    }
    if (pearl?.visible) {
      pearl.position.y += Math.sin(time * 1.3) * 0.002;
      pearl.rotation.y += dt;
    }

    for (const p of props.list) {
      if (p.body.held || p.body.sleeping) continue;
      if (p.body.velocity.length() < 1.6 || plateCooldown > 0 || !grid.on.gravity || moonOn) continue;
      const face = faceOnPlate([p.body.position.x, p.body.position.y, p.body.position.z], CUBE_CENTER, 4, 1.0);
      if (face && face !== floor) {
        floor = face;
        plateCooldown = 1;
        cube.flash(face);
        play("whoosh");
        play("spin");
        wakeAll();
      }
    }

    if (cell && cell.body.position.distanceTo(SOCKET) < 0.75 && !cell.body.held) insertCell(cell);
    if (cell && cell.body.held && cell.body.position.distanceTo(SOCKET) < 0.6) insertCell(cell);
    for (const [part, prop] of partProps) {
      if (prop.body.position.distanceTo(tinker.slot(part, tmp)) > SNAP) continue;
      removeProp(prop);
      partProps.delete(part);
      tinker.attach(part);
    }
    place(tinkerBody, tmp.set(tinker.position.x, 0.63, tinker.position.z), dt);

    if (airlock.flow > 0) {
      for (const p of props.list) {
        if (p.body.position.z < 0 || p.body.position.z > 5 || Math.abs(p.body.position.x) > 1.5) continue;
        p.body.applyForce(tmp.set(Math.sin(time * 3 + p.body.id) * 0.6, 0.2, Math.cos(time * 2.3 + p.body.id) * 0.6).multiplyScalar(airlock.flow * 260 * p.body.mass ** 0.3));
      }
    }

    cradled &&= pocket.held() === ITEM.moon && area === "cube";
    if (cradled !== moonOn) {
      moonOn = cradled;
      if (moonOn) {
        physics.zones = [...stationZones, cubeZone, moonZone];
        moonBody = physics.add({ shape: sphere(1.5), kind: "static", position: new THREE.Vector3(...CUBE_CENTER) });
        play("spin");
      } else {
        physics.zones = [...stationZones, cubeZone];
        if (moonBody) physics.remove(moonBody);
        moonBody = null;
        play("whoosh");
      }
      wakeAll();
    }

    if (player.grabber.held) {
      ndc.set(look.centered ? 0 : look.aim.x, look.centered ? 0 : look.aim.y);
      ray.setFromCamera(ndc, camera);
      aimDir.copy(ray.ray.direction);
      player.grabber.aim(eye, aimDir);
    }

    physics.step(dt);
    physics.sync();

    c.eye(physics.alpha, eye);
    const feet = player.feet;
    const depth = labHatch.depth(feet);
    if (depth < TUBE - CROSS - 0.2) labArmed = true;
    const posed = (): Pose => ({ position: feet.toArray(), look: camera.getWorldDirection(tmp).toArray(), velocity: c.body.velocity.toArray() });
    if (playing && labArmed && depth >= TUBE - CROSS && labHatch.across(feet) < HATCH_W / 2 && edgeOpen("lab", "station")) departure = { route: "/lab", handoff: { edge: "lab", ...relative(frameOf("lab", "station"), posed()) } };
    if (playing && collar.open && feet.z > UNDOCK_AT && Math.abs(feet.x) < 0.6 && edgeOpen("station-undock", "station")) {
      if (ctx.cross("station-undock", posed(), "ride")) return;
      c.teleport(feet.setZ(UNDOCK_AT));
      c.body.velocity.set(0, 0, 0);
    }
    if (c.grounded) walked += Math.min(1, feet.distanceTo(lastFeet));
    lastFeet.copy(feet);

    const here = areaAt([eye.x, eye.y - 0.4, eye.z]);
    if (here && here !== area) {
      area = here;
      setVisible(area);
      if (area === "nook") pocket.unlock(UNLOCK.crawlspace);
    }
    spotT += dt;
    if (spotT > 2 && playing && c.grounded && !zeroG && area !== "cube" && area !== "bay" && progress.airlock) {
      spotT = 0;
      const f = player.feet;
      progress.spot = { pos: [+f.x.toFixed(2), +Math.max(0, f.y).toFixed(2), +f.z.toFixed(2)], yaw: +look.yaw.toFixed(3) };
      progress.loose = snapLoose(loose);
      save();
    }
    pocket.at(PLACE.fuse, aimed("fuse-socket"));
    pocket.at(PLACE.lodger, area === "bay" && lodger.mood === "hungry" && dist3(lodger.pos) < 1.6);
    if (moonOn && c.grounded) {
      const u = tmp.subVectors(c.body.position, moonCenter).normalize();
      const step = Math.acos(Math.max(-1, Math.min(1, u.dot(lastOrbit))));
      if (step > 0.01) {
        orbitWalk += step;
        lastOrbit.copy(u);
      }
    } else if (moonOn) lastOrbit.subVectors(c.body.position, moonCenter).normalize();
    else orbitWalk = 0;
    const round = area === "cube" && orbitWalk > Math.PI * 2;
    pocket.at(PLACE.cube, round);
    if (round && !orbited) pocket.use(true);
    orbited = round;
    if (area === "cube" && orbitWalk > Math.PI * 2 * SATELLITE_LAPS && !pocket.found(SATELLITE)) pocket.unlock(SATELLITE);
    pocket.at(PLACE.robot, tinker.assembled && !tinker.awake && aimed("tinker"));
    pocket.at(VENDING_PLACE, aimed("vending"));
    if (area === "cube" && c.grounded && floor && !moonOn && visit(tour, floor)) {
      pocket.give(ITEM.sticker);
    }

    if (mode === "intro") {
      introT += dt;
      if (introT >= dock.approach && introT - dt < dock.approach) setVisible(area);
      dock.place(introT, camera);
      exterior.visible = camera.position.z > COLLAR.outer;
      if (introT >= dock.end) endIntro();
    } else if (mode === "launch") {
      if (ride(dt)) return;
    } else if (mode === "scope") {
      camera.position.copy(SCOPE_EYE);
      camera.quaternion.setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, "YXZ"));
      const aimed = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).angleTo(MISSING_STAR) < 0.03;
      deck.goldStar.visible = pocket.has(ITEM.finder);
      deck.goldStar.scale.setScalar(aimed ? 9 + Math.sin(time * 8) * 2 : 5);
      pocket.at(PLACE.telescope, aimed && !pocket.has(ITEM.star));
      const onLamp = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).angleTo(SIGHT.dir) < SIGHT.aim;
      if (sight.update(dt, onLamp && leaning.size > 0 && edgeOpen("headlamp", "station")) >= 1) departure = { route: "/ringline", handoff: sight.handoff() };
    } else {
      c.place(camera, look.pitch, physics.alpha, dt, { fov: camera.aspect < 0.8 ? 80 : 70, reduced: calm });
      mouth.update(dt);
      deck.goldStar.visible = false;
    }
    shake = mode === "launch" && launchT < RELEASE ? Math.min(0.05, launchT * 0.03) : Math.max(0, shake - dt);
    if (shake > 0 && !calm) camera.position.add(tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake));
    if (mode !== "play") {
      const fov = camera.aspect < 0.8 ? 80 : 70;
      camera.fov = mode === "scope" ? 14 / (1 + sight.pull * sight.pull * 6) : mode === "intro" ? camera.fov + (fov - camera.fov) * Math.min(1, dt * 4) : fov;
      camera.updateProjectionMatrix();
    }
    camera.layers.set(mode === "scope" ? SCOPE_LAYER : 0);

    interact.update();

    lit.value += ((grid.on.lights ? 1 : 0) - lit.value) * (1 - Math.exp(-(calm ? 30 : 2.5) * dt));
    uvLevel.value += ((grid.on.uv ? 1 : 0) - uvLevel.value) * (1 - Math.exp(-3 * dt));
    shared.lit.value = lit.value;
    shared.uv.value = uvLevel.value;
    shared.flicker.value += (1 - shared.flicker.value) * (1 - Math.exp(-4 * dt));
    if (hub.tripping && !calm) shared.flicker.value = 0.55 + Math.random() * 0.45;
    hemi.color.copy(darkSky).lerp(litSky, lit.value);
    hemi.groundColor.copy(darkGround).lerp(litGround, lit.value);
    lamp.color.copy(darkLamp).lerp(litLamp, lit.value);
    lamp.position.copy(mode === "launch" ? camera.position : eye).add(tmp.set(0, 0.9, 0));
    sound.setHum(drawn(grid) / 6);

    airlock.update(dt, time);
    hub.update(dt, time);
    cube.update(dt, floor, grid.on.gravity, moonOn);
    nook.update(dt, time, calm);
    grow.update(dt, time, lit.value, uvLevel.value, calm);
    tinker.update(dt, time, eye, calm);
    crew.update(dt, time, calm);
    deck.update(dt, time, grid.on.shutters);
    labHatch.update(dt);
    moon.update(time);
    uv.update(uvLevel.value, time);
    lodgerView.update(lodger, dt, time, tmp.set(eye.x, eye.y, eye.z), lit.value < 0.5);
    blink();

    const into = mouth.after();
    if (into) {
      progress.loose = snapLoose(loose);
      save();
      departure = { route: "/inside", handoff: into };
    }

    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.1;
      const held = player.grabber.held;
      const heldName = !held ? null : jugBodies.has(held) ? "Water jug" : (props.of(held)?.label ?? null);
      pushHud({
        mode,
        area,
        hover: interact.hovered?.id.split(":")[0] ?? "",
        held: heldName,
        airlock: airlock.model.state,
        pressure: airlock.model.pressure.toFixed(2),
        floor: moonOn ? "moon" : floor ?? "none",
        power: `${drawn(grid)}/${capacity(grid)}`,
        grounded: c.grounded,
        zeroG,
        walked: Math.round(walked * 10) / 10,
        crouched: c.crouched,
        frame,
      });
    }
    if (hud) hud.root.dataset.frame = String(frame);
    if (!ready) {
      ready = true;
      pushHud({ ready: true });
    }
  };

  const test = {
    place(p: number[], yaw: number, pitch: number) {
      player.controller.teleport(new THREE.Vector3(...p));
      look.set(yaw, pitch);
    },
    screenOf(id: string) {
      const t = targets.list.find((x) => x.id === id);
      if (!t) return null;
      const p = new THREE.Vector3();
      new THREE.Box3().setFromObject(t.meshes[0]).getCenter(p);
      p.project(camera);
      const el = ctx.renderer.domElement;
      return { x: (p.x * 0.5 + 0.5) * el.clientWidth, y: (-p.y * 0.5 + 0.5) * el.clientHeight, behind: p.z > 1 };
    },
    face(at: string | number[]) {
      const p = typeof at === "string" ? new THREE.Box3().setFromObject(targets.list.find((x) => x.id === at)!.meshes[0]).getCenter(new THREE.Vector3()) : new THREE.Vector3(...at);
      const d = p.sub(player.controller.eye(1)).normalize();
      look.set(Math.atan2(-d.x, -d.z), Math.asin(d.y));
    },
    skipIntro: endIntro,
    screen(p: number[]) {
      const q = new THREE.Vector3(p[0], p[1], p[2]).project(camera);
      const el = ctx.renderer.domElement;
      return [(q.x * 0.5 + 0.5) * el.clientWidth, (-q.y * 0.5 + 0.5) * el.clientHeight, q.z];
    },
    docked: () => (mode === "intro" ? introT >= dock.approach : null),
    view: () => ({ yaw: look.yaw, pitch: look.pitch }),
    feet: () => player.feet.toArray(),
    ids: () => targets.list.map((t) => t.id),
    at: (id: string) => new THREE.Box3().setFromObject(targets.list.find((x) => x.id === id)!.meshes[0]).getCenter(new THREE.Vector3()).toArray(),
    slot: (part: Part) => tinker.slot(part).toArray(),
    labels: () => Object.fromEntries(targets.list.map((t) => [t.id, t.label()])),
    garden: garden.test,
    state: () => ({ mode, hatch: labHatch.open, collar: collar.open, launch: launchT, crate7: `prop-${crate7.body.id}`, pearlAt: pearl?.position.toArray() ?? null, lever: airlock.model.lever, wheel: airlock.model.wheel, pressure: airlock.model.pressure, cue: airlock.cue, nudge: airlock.nudge, arrows: airlock.arrows, relief: airlock.relief, wheelLit: airlock.wheelLit, dial: airlock.dial, jolt: airlock.jolt, venting: airlock.model.relief > 0, asking: hub.asking, uvOn: grid.on.uv, noted: { ...noted }, played: { ...played }, gripping: interact.gripping, holdDist: player.grabber.distance, held: !!player.grabber.held, cell: cellReleased, cellIn: grid.cell, floor, moon: moonOn, orbit: orbitWalk, grounded: player.controller.grounded, lodger: lodger.mood, pearl: !!pearl?.visible, uv: uvLevel.value, growth: grow.growth, picked: grow.picked, parts: [...partProps.keys()], awake: tinker.awake, jugs: jugs.map((j) => ({ fill: +j.fill.toFixed(3), tipped: j.tipped, spilling: j.spilling, blob: j.blob })) }),
    use(id: string) {
      targets.list.find((x) => x.id === id)?.press?.();
    },
    airlock(pressure: number, wheel: number) {
      Object.assign(airlock.model, { pressure, wheel });
    },
  };

  const api: StationApi = { sound, leaveScope, throwHeld, drop: () => player.grabber.release() };

  const dockIn = (h: Handoff) => {
    mode = calm ? "play" : "intro";
    introT = 0;
    area = "airlock";
    startYaw = spawnYaw();
    dock = dockPath(h, startYaw);
    player.controller.teleport(new THREE.Vector3(...SPAWN.pos));
    player.controller.body.velocity.set(0, 0, 0);
    look.set(startYaw, 0);
    collar.snap(mode === "intro");
  };

  const enter = (entry: Entry) => {
    look.pitchRange = PLAY_PITCH;
    look.enabled = true;
    sound.wake();
    if (entry.kind === "cross") dockIn(entry.h);
    else {
      if (arrival?.edge !== "jug") look.set(startYaw, 0);
      if (fromLab) look.set(startYaw, Math.asin(fromLab.look[1]));
      if (fromLamp) look.set(Math.atan2(-fromLamp.look[0], -fromLamp.look[2]), 0);
    }
    playView = { yaw: look.yaw, pitch: look.pitch };
    stow(false);
    setVisible(area);
    pushHud({ mode, area });
    hud?.intro(mode === "intro");
    if (import.meta.env.DEV) window.__station = test;
  };

  const persist = () => {
    progress.loose = snapLoose(loose);
    save();
  };

  yield;
  return {
    scene,
    clear: "#05070f",
    feet: () => player.feet,
    enter,
    leave() {
      persist();
      player.grabber.release();
      leaning.clear();
      sound.release();
      for (const id of [...Object.values(PLACE), VENDING_PLACE]) pocket.at(id, false);
      if (suspended) ctx.suspend((suspended = false));
      if (!touchShown) touch.show((touchShown = true));
      look.zoom = 1;
      look.enabled = true;
      hud?.intro(false);
      if (import.meta.env.DEV && window.__station === test) delete window.__station;
    },
    frame: update,
    idle(dt) {
      time += dt;
      stow(!areaAt(viewer.copy(camera.position).toArray()) && !SHIP.containsPoint(viewer));
      garden.seen(viewer);
      collar.ramp(collar.open && player.feet.z > 5.4, dt, calm);
      blink();
    },
    windows() {
      if (mode === "intro" || mode === "launch" || boarded) return null;
      const ship = collar.ajar ? [SHIP] : [];
      const out = deck.shutters > 0 ? DECK : [];
      const inner = airlock.model.door > 0;
      if (area === "airlock") return inner ? [...ship, ...out] : ship;
      if (area === "spine") return inner ? [...out, ...ship] : out;
      return area === "hub" || area === "deck" ? out : [];
    },
    intercept,
    neighbour(id, ready) {
      if (id !== "galaxy") return;
      galaxy = ready;
      moon.group.visible = stars.visible = !ready;
    },
    attach(h) {
      hud = h as Hud | null;
      if (!hud) return;
      hud.connect(api);
      hud.state({ ...hudState });
      hud.intro(ctx.current() && mode === "intro");
    },
    after() {
      if (!departure || sent || !hud) return;
      sent = true;
      persist();
      hud.leave(departure.route, departure.handoff);
    },
    pause(hidden) {
      if (hidden) persist();
    },
    dispose() {
      alive = false;
      targets.dispose();
      off.forEach((f) => f());
      for (const id of [...Object.values(PLACE), VENDING_PLACE]) pocket.at(id, false);
      jugs.forEach((j) => j.dispose());
      garden.dispose();
      player.dispose();
      physics.clear();
      disposeTree(scene);
      sound.setHiss(0, 0);
      if (import.meta.env.DEV && window.__station === test) delete window.__station;
    },
  };
}
