import * as THREE from "three";
import { box, planet, sphere, uniform, World as Physics, type Body, type GravityField } from "../../engine/physics3d";
import { bindLook } from "../../engine/look";
import { pocket } from "../../pocket";
import { createAirlockView } from "./airlockView";
import { bayDoor, CELL_CRATE } from "./bayView";
import { createCubeView } from "./cubeView";
import { CHAIN, createCrew, VENDING_PLACE } from "./crew";
import { createDeckView, MISSING_STAR, SCOPE_EYE } from "./deckView";
import { disposeTree, shared } from "./geo";
import { DOWN, faceOnPlate, FACE_NAME, visit, type Face, type Tour } from "./gravity";
import { createHubView, LOCKER_CODE } from "./hubView";
import { Input } from "./input";
import { ZoomLook } from "./zoomLook";
import { areaAt, BAY, CUBE, CUBE_CENTER, SPAWN, type Area, type V3 } from "./layout";
import { createLodger, createLodgerView, feed, stepLodger } from "./lodger";
import { createNookView } from "./nookView";
import { Player } from "./player";
import { ITEM, PLACE, UNLOCK } from "./pocket";
import { capacity, createGrid, drawn, LOADS, type Load } from "./power";
import { Props, type Prop } from "./props";
import { buildRooms } from "./rooms";
import { loadProgress, storeProgress } from "./save";
import type { Collider } from "./shell";
import { StationSound } from "./sound";
import { BEACONS, buildExterior, buildMoon, buildScopeField, buildStars, SCOPE_LAYER } from "./space";
import { Targets, type Handle, type Hover } from "./targets";
import { createUvView } from "./uvView";

export type Mode = "intro" | "play" | "scope" | "launch";

export interface Prompt {
  label: string;
  verb: string;
  x: number;
  y: number;
}

export interface HudState {
  mode: Mode;
  area: Area;
  prompt: Prompt | null;
  held: string | null;
  airlock: string;
  pressure: string;
  floor: string;
  power: string;
  grounded: boolean;
  zeroG: boolean;
  walked: number;
  crouched: boolean;
  finder: boolean;
  frame: number;
}

export interface StationOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  touch: boolean;
  sound: StationSound;
  hud: {
    ready(): void;
    state(patch: Partial<HudState>): void;
    toast(text: string): void;
    fade(color: string, opacity: number, ms: number): void;
    intro(on: boolean): void;
  };
  navigate(path: string): void;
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
const INTRO_TIME = 5.2;
const SOCKET = new THREE.Vector3(0, 0.75, -18.55);
const LODGER_HOME: V3 = [18, 4, -16];

export function createStation(o: StationOptions) {
  const calm = o.reducedMotion;
  const sound = o.sound;
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor("#05070f");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 3000);

  const progress = loadProgress();
  const save = () => storeProgress(progress);
  const grid = createGrid(pocket.found(UNLOCK.uv), pocket.found(UNLOCK.cell));
  for (const l of progress.on) if (l !== "uv" || grid.fuse) grid.on[l] = true;
  while (drawn(grid) > capacity(grid)) grid.on[LOADS.filter((l) => grid.on[l]).pop()!] = false;

  const rooms = buildRooms();
  for (const r of rooms.meshes) scene.add(r.mesh);
  const exterior = buildExterior();
  scene.add(exterior);
  const moon = buildMoon();
  scene.add(moon);
  const stars = buildStars();
  scene.add(stars, buildScopeField(SCOPE_EYE, MISSING_STAR));
  for (const o of [moon, stars]) o.layers.enable(SCOPE_LAYER);
  const beacons = BEACONS.map((b) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: b.color }));
    m.position.set(...b.pos);
    scene.add(m);
    return { mesh: m, phase: b.phase };
  });

  const hemi = new THREE.HemisphereLight("#8d91a6", "#343849", 1.2);
  scene.add(hemi);
  const lamp = new THREE.PointLight("#fff4e2", 6, 9, 1.4);
  scene.add(lamp);
  const darkSky = new THREE.Color("#4a3070");
  const darkGround = new THREE.Color("#1a1024");
  const litSky = new THREE.Color("#a3a7ba");
  const litGround = new THREE.Color("#3a3e50");
  const darkLamp = new THREE.Color("#ff4d6d");
  const litLamp = new THREE.Color("#fff4e2");

  const stationFields: GravityField[] = [
    uniform(new THREE.Vector3(0, -G, 0), region([-6.5, -1, -38], [6.5, 5.2, 6]), 0.05),
    uniform(new THREE.Vector3(0, -G, 0), region([-8.2, -1, -12.6], [-6.5, 3, -9]), 0.05),
    uniform(new THREE.Vector3(0, -G, 0), region([-9.38, -1, -21.4], [-6.5, 3, -18.6]), 0.05),
    uniform(new THREE.Vector3(0, -G, 0), region([6.5, -1, -21.6], [9.38, 3, -18.4]), 0.05),
    uniform(new THREE.Vector3(0, -G, 0), region([-8.8, -1, -34.2], [-6.5, 3, -31.8]), 0.05),
  ];
  const cubeG = new THREE.Vector3(0, 0, 0);
  const cubeField = uniform(cubeG, region(CUBE.min, CUBE.max), 0.05);
  const moonField = planet(new THREE.Vector3(...CUBE_CENTER), 1.5, G, 9, "pocket moon");
  const physics = new Physics({ gravity: [...stationFields, cubeField] });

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

  const toast = (t: string) => o.hud.toast(t);
  const play = sound.play.bind(sound);
  let alive = true;
  let mode: Mode = calm ? "play" : "intro";
  let introT = 0;

  const targets = new Targets();
  const airlock = createAirlockView(scene, progress.airlock, {
    play,
    toast,
    hiss: (l, p) => sound.setHiss(l, p),
    calm,
    opened: () => {
      progress.airlock = true;
      save();
    },
    relieved: () => pocket.unlock(UNLOCK.relief),
  });
  airlock.targets.forEach((t) => targets.add(t));
  const airlockLeaves = [kinematic([0.8, 2.2, 0.14], new THREE.Vector3(-0.4, 1.1, 0)), kinematic([0.8, 2.2, 0.14], new THREE.Vector3(0.4, 1.1, 0))];

  const hub = createHubView(scene, grid, pocket.found(UNLOCK.locker), {
    play,
    toast,
    calm,
    changed: (load) => powerChanged(load),
    tryFuse: () => {
      if (!pocket.has(ITEM.fuse)) return false;
      pocket.at(PLACE.fuse, true);
      pocket.hold(ITEM.fuse);
      return true;
    },
    lockerOpened: () => pocket.unlock(UNLOCK.locker),
    takeFinder: () => {
      play("pickup");
      pocket.give(ITEM.finder);
    },
    hasFinder: () => pocket.has(ITEM.finder),
  });
  hub.targets.forEach((t) => targets.add(t));
  physics.add({ shape: box(1.1, 2.1, 0.55), kind: "static", position: new THREE.Vector3(4.05, 1.05, -24.05), quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 4) });

  let floor: Face | null = grid.on.gravity ? "-y" : null;
  const tour: Tour = { visited: [] };
  let moonOn = false;
  let moonBody: Body | null = null;
  const cube = createCubeView(scene, LOCKER_CODE, {
    calm,
    tryMoon: () => {
      if (!pocket.has(ITEM.moon)) {
        play("dead");
        toast("An empty cradle, just the size of something round.");
        return false;
      }
      pocket.hold(pocket.held() === ITEM.moon ? null : ITEM.moon);
      return true;
    },
  });
  cube.targets.forEach((t) => targets.add(t));
  const cubeDoor = kinematic([0.12, 2.6, 2.4], cube.door.position);

  const nook = createNookView(scene, progress.pried, {
    play,
    toast,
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
      const loose = props.boxThing([pos.x, pos.y, pos.z], [0.06, 1.1, 1.2], "#b9bcc6", "Loose panel", 5);
      loose.body.velocity.set(1.6, 0.6, 0.2);
      loose.body.angular.set(0, 0.4, -1.2);
    },
    song: () => playSong(),
  });
  nook.targets.forEach((t) => targets.add(t));
  const panelBody = physics.add({ shape: box(0.12, 1.1, 1.2), kind: "static", position: new THREE.Vector3(-1.29, 0.55, -7) });
  if (progress.pried) physics.remove(panelBody);
  [
    { center: [-7.0, 0.3, -11.5], half: [0.9, 0.3, 0.9] },
    { center: [-3.35, 0.45, -11.8], half: [0.25, 0.45, 0.6] },
    { center: [-4.9, 0.35, -12.22], half: [0.7, 0.35, 0.23] },
  ].forEach((c) => addStatic({ center: c.center as V3, half: c.half as V3, yaw: 0 }));

  const crew = createCrew(scene, { play, toast, has: (id) => pocket.has(id), give: (id) => pocket.give(id) });
  crew.targets.forEach((t) => targets.add(t));
  crew.colliders.forEach(addStatic);

  const deck = createDeckView(scene, {
    play,
    calm,
    scope: () => enterScope(),
    launch: () => launch(),
  });
  deck.targets.forEach((t) => targets.add(t));
  const podHatch = kinematic([0.1, 2.2, 1.6], deck.hatch.position);

  const bayDoorMesh = bayDoor();
  scene.add(bayDoorMesh);
  const bayDoorBody = kinematic([0.16, 2.6, 2.8], new THREE.Vector3(9.45, 1.3, -20));
  let bayOpen = progress.bay ? 1 : 0;
  targets.add({
    id: "bay-door",
    label: () => (grid.on.bay || progress.bay ? "Cargo bay door" : "Cargo bay door · no power"),
    verb: () => "Knock",
    meshes: [bayDoorMesh],
    enabled: () => bayOpen < 0.5,
    press: () => {
      play("thud", 0.8);
      if (!grid.on.bay) toast("Sealed. The breaker panel in the hub runs this door.");
      return null;
    },
  });

  const uv = createUvView(scene);
  const uvLevel = { value: grid.on.uv ? 1 : 0 };
  const lit = { value: grid.on.lights ? 1 : 0 };

  const props = new Props(physics, scene);
  props.boxThing([0.8, 0.2, 3.9], [0.3, 0.3, 0.3], "#f3f2ee", "Spare helmet box", 1.2);
  props.boxThing([-0.9, 0.05, 1.3], [0.32, 0.03, 0.42], "#ffcf3f", "Clipboard · 'cycle the lock, then the lever'", 0.4);
  props.boxThing([-3.2, 0.2, -17.0], [0.55, 0.28, 0.3], "#ff4d6d", "Toolbox", 6);
  props.ball([2.6, 0.4, -16.6], "#2fc6b3", "Training ball", 0.24, 0.6);
  props.ball([-5.6, 0.3, -11.0], "#ffcf3f", "Squishy moon ball", 0.16, 0.3);
  props.boxThing([-2.6, 0.08, -29.8], [0.1, 0.13, 0.1], "#f3f2ee", "Mug · 'world's okayest astronaut'", 0.3);
  ["#ff4d6d", "#ffcf3f", "#2fc6b3", "#a26bff"].forEach((hex, i) => props.weight([-15.5 + i * 1.2, 0.25, -17.2 - (i % 2) * 0.6], hex));
  props.boxThing([-12.0, 0.45, -22.6], [0.5, 0.9, 0.5], "#5d6680", "Bolted-down chair · not bolted", 8);
  props.boxThing([-14.5, 0.07, -21.5], [0.1, 0.13, 0.1], "#ffcf3f", "Mug · floats nicely", 0.3);
  const crates = props.crates(grid.cell);
  const crate7 = crates.find((c) => c.crate === CELL_CRATE)!;
  let cellReleased = grid.cell;
  let cell: Prop | null = null;

  const lodger = createLodger(LODGER_HOME);
  const lodgerView = createLodgerView();
  scene.add(lodgerView.group, lodgerView.tentacles);
  const lodgerBody = physics.add({ shape: sphere(0.5), kind: "kinematic", position: new THREE.Vector3(...LODGER_HOME) });
  let pearl: THREE.Mesh | null = null;
  let pearlPending = false;
  targets.add({
    id: "lodger",
    label: () =>
      ({ drift: "The lodger · minding its business", shy: "The lodger · startled", curious: "The lodger · curious about you", hungry: "The lodger · it can smell your pocket", eating: "The lodger · munching", content: "The lodger · content" })[lodger.mood],
    verb: () => (pocket.has(ITEM.ration) ? "Offer the ration" : "Wave"),
    meshes: lodgerView.meshes,
    reach: 4,
    press: () => {
      if (pocket.has(ITEM.ration)) {
        pocket.at(PLACE.lodger, true);
        pocket.hold(ITEM.ration);
      } else {
        play("chirp");
        lodger.vel[1] += 0.8;
      }
      return null;
    },
  });

  const off: (() => void)[] = [];
  off.push(
    pocket.onUse(ITEM.fuse, () => {
      grid.fuse = true;
      hub.showFuse();
      toast("The fuse seats with a click. The DO NOT breaker is live.");
    }),
    pocket.onUse(ITEM.ration, () => {
      feed(lodger);
      play("purr");
      pearlPending = true;
    }),
    pocket.onUse(ITEM.finder, () => {
      play("spin");
      toast("There. Exactly where the card's empty hole says.");
    }),
    pocket.onUse(CHAIN.token, () => crew.vend()),
  );

  const PLAY_PITCH: [number, number] = [-1.3, 1.3];
  const look = new ZoomLook({ yaw: SPAWN.yaw, pitchRange: PLAY_PITCH, reduced: calm });
  let playView = { yaw: SPAWN.yaw, pitch: 0 };
  const player = new Player(physics, new THREE.Vector3(...SPAWN.pos));
  let area: Area = "airlock";
  let walked = 0;
  const lastFeet = player.feet.clone();
  let hover: Hover | null = null;
  let hoverBody: { body: Body; point: THREE.Vector3 } | null = null;
  let mouseHandle: Handle | null = null;
  let keyHandle: Handle | null = null;
  let launchT = 0;
  let shake = 0;
  let frame = 0;
  let time = 0;
  let impactBudget = 0;
  let hudTimer = 0;
  let plateCooldown = 0;
  const eye = new THREE.Vector3();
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

  const wakeAll = () => props.list.forEach((p) => p.body.wake());

  const playSong = () => {
    const notes = [0, 4, 7, 9, 7, 4, 2, 4, 0];
    notes.forEach((n, i) => window.setTimeout(() => alive && play(i % 3 === 2 ? "chirp" : "beep", 1), i * 260 + n * 3));
    if (area === "bay" || dist(lodger.pos) < 12) lodger.vel[1] += 0.5;
    toast("A little looping tune. Somewhere, something chirps along.");
  };

  const dist = (p: V3) => player.feet.distanceTo(tmp.set(...p));

  const enterScope = () => {
    mode = "scope";
    playView = { yaw: look.yaw, pitch: look.pitch };
    look.pitchRange = [-0.2, 1.2];
    look.zoom = 0.25;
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
    o.hud.fade("#fff5dc", 1, 2400);
  };

  const input = new Input(o.root, {
    press: (x, y, touch) => press(x, y, touch),
    drag: (dx, dy, x, y) => mouseHandle?.drag?.(dx, dy, x, y),
    release: () => {
      mouseHandle?.release?.();
      mouseHandle = null;
    },
    key: (code, down, repeat) => key(code, down, repeat),
    gesture: () => {
      sound.wake();
      if (mode === "intro" && introT > 0.4) endIntro();
    },
  });
  const unbindLook = bindLook(o.root, look, { claim: (e) => input.owns(e.pointerId) });

  const pointerHover = (x: number, y: number): { hover: Hover | null; body: { body: Body; point: THREE.Vector3 } | null } => {
    const w = o.root.clientWidth;
    const h = o.root.clientHeight;
    const blockers = rooms.meshes.map((r) => r.mesh);
    const hit = targets.pick(camera, x, y, w, h, blockers);
    ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const held = player.grabber.held;
    const bh = physics.raycast(ray.ray.origin, ray.ray.direction, 2.8, (b) => b.dynamic && b.grabbable && b !== held && b !== player.controller.body);
    const body = bh?.body && props.of(bh.body) ? { body: bh.body, point: bh.point.clone() } : null;
    if (hit && body) return hit.distance <= bh!.distance ? { hover: hit, body: null } : { hover: null, body };
    return { hover: hit, body };
  };

  const aimPoint = () => (o.touch || !input.cursor.inside ? { x: o.root.clientWidth / 2, y: o.root.clientHeight / 2 } : input.cursor);

  const act = (x: number, y: number): Handle | null => {
    if (mode === "scope") return null;
    if (player.grabber.held) {
      throwHeld();
      return null;
    }
    const { hover: h, body } = pointerHover(x, y);
    if (h) {
      sound.wake();
      return h.target.press();
    }
    if (body) {
      player.grabber.grab(body.body, body.point, eye);
      play("pickup");
    }
    return null;
  };

  const press = (x: number, y: number, touch: boolean) => {
    if (mode === "intro") return false;
    const handle = act(touch ? o.root.clientWidth / 2 : x, touch ? o.root.clientHeight / 2 : y);
    if (!handle) return false;
    mouseHandle = handle;
    return true;
  };

  const throwHeld = () => {
    const c = player.controller;
    const b = player.grabber.throw(aimDir.clone(), c.up);
    if (b) play("whoosh", 0.4);
  };

  const key = (code: string, down: boolean, repeat: boolean) => {
    if (!down) {
      if (code === "KeyE" || code === "Enter") {
        keyHandle?.release?.();
        keyHandle = null;
      }
      return false;
    }
    if (repeat) return code === "KeyE" || code === "Space";
    if (code === "Escape" && mode === "scope") {
      leaveScope();
      return true;
    }
    if (code === "KeyE" || code === "Enter") {
      if (mode === "scope") {
        leaveScope();
        return true;
      }
      const p = aimPoint();
      keyHandle = act(p.x, p.y);
      return true;
    }
    if (code === "KeyQ" && player.grabber.held) {
      player.grabber.release();
      return true;
    }
    return code === "Space";
  };

  const resize = () => {
    const w = o.root.clientWidth;
    const h = o.root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(o.root);

  const setVisible = (a: Area) => {
    const show = VISIBLE[a];
    for (const r of rooms.meshes) r.mesh.visible = mode === "intro" ? false : show.includes(r.area);
    exterior.visible = mode === "intro";
    moon.visible = mode === "intro" || a === "deck" || a === "hub";
  };

  const endIntro = () => {
    if (mode !== "intro") return;
    mode = "play";
    o.hud.intro(false);
    o.hud.fade("#05070f", 0, calm ? 0 : 700);
    setVisible(area);
  };
  if (mode === "intro") o.hud.intro(true);
  setVisible(area);

  physics.onImpact((imp) => {
    const crate = imp.a === crate7.body || imp.b === crate7.body;
    if (crate && !cellReleased && imp.speed > 2.6) releaseCell(imp.speed);
    if (imp.speed < 1.1 || impactBudget > 6) return;
    impactBudget++;
    const p = props.of(imp.a) ?? props.of(imp.b);
    if (p?.kind === "weight" || p?.kind === "crate") play("thud", imp.speed / 5);
    else if (p) play("clatter", imp.speed / 6);
  });

  const releaseCell = (speed: number) => {
    cellReleased = true;
    play("clunk", 1.2);
    play("bolt");
    crate7.object.getObjectByName("latch")!.visible = false;
    crate7.label = "Crate 7 · burst open";
    const at = crate7.body.position.clone();
    cell = props.cell(at.add(new THREE.Vector3(0, 0.1, 0)), crate7.body.velocity.clone().add(new THREE.Vector3(0, Math.min(2, speed * 0.3), 0)));
    toast("The latch gives. A fresh fuel cell tumbles out.");
  };

  const insertCell = (p: Prop) => {
    props.remove(p);
    cell = null;
    grid.cell = true;
    play("clunk", 1.4);
    play("equal");
    pocket.unlock(UNLOCK.cell);
    toast("The reactor gulps the cell. Output doubled.");
  };

  const camQ = new THREE.Quaternion();
  const introFrom = new THREE.Vector3(36, 16, 44);
  const introTo = new THREE.Vector3(0, 1.6, 12);
  let raf = 0;
  let last = performance.now();

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    frame++;
    impactBudget = Math.max(0, impactBudget - dt * 12);
    plateCooldown -= dt;

    look.enabled = (mode === "play" || mode === "scope") && !mouseHandle;
    look.update(dt);

    const c = player.controller;
    const g = physics.gravityAt(c.body.position, tmp).length();
    const zeroG = g < 0.6;
    const fwd = (input.held("KeyW") ? 1 : 0) - (input.held("KeyS") ? 1 : 0) - input.stick.y;
    const side = (input.held("KeyD") ? 1 : 0) - (input.held("KeyA") ? 1 : 0) + input.stick.x;
    const playing = mode === "play";
    c.yaw = look.yaw;
    if (playing && zeroG) {
      camera.quaternion.copy(c.view(look.pitch, camQ));
      const dir = new THREE.Vector3();
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const r = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      dir.addScaledVector(f, fwd).addScaledVector(r, side);
      if (input.held("Space")) dir.add(c.up);
      if (input.held("ControlLeft", "KeyC")) dir.sub(c.up);
      player.drift(dir, dt);
      c.input = { x: 0, z: 0, run: false, jump: false };
    } else {
      c.input = playing
        ? { x: Math.max(-1, Math.min(1, side)), z: Math.max(-1, Math.min(1, fwd)), run: input.held("ShiftLeft", "ShiftRight") || Math.hypot(input.stick.x, input.stick.y) > 0.95, jump: input.held("Space") }
        : { x: 0, z: 0, run: false, jump: false };
    }

    const feetNow = player.feet;
    const ax = feetNow.x;
    const az = feetNow.z;
    const near = (x0: number, x1: number, z0: number, z1: number) => ax > x0 && ax < x1 && az > z0 && az < z1;
    const wantCrouch = area === "duct" || near(-1.3, -0.35, -8, -6) || near(-5.2, -3.6, -9.7, -8.6);
    if (wantCrouch !== player.crouched) player.crouch(wantCrouch);

    for (const [i, leaf] of airlockLeaves.entries()) place(leaf, tmp.set((i ? 0.4 : -0.4) + (i ? 1 : -1) * airlock.model.door * 0.82, 1.1, 0), dt);
    place(cubeDoor, tmp.copy(cube.door.position), dt);
    place(podHatch, tmp.copy(deck.hatch.position), dt);
    if (grid.on.bay && bayOpen < 1) bayOpen = Math.min(1, bayOpen + dt / 2.2);
    bayDoorMesh.position.y = (calm ? Math.round(bayOpen) : 1 - (1 - bayOpen) ** 3) * 2.62;
    place(bayDoorBody, tmp.set(9.45, 1.3 + bayDoorMesh.position.y, -20), dt);

    if (moonOn) {
      cubeG.set(0, 0, 0);
    } else if (floor && grid.on.gravity) cubeG.set(...DOWN[floor]).multiplyScalar(G);
    else cubeG.set(0, 0, 0);

    const lodgerSense = { player: [ax, feetNow.y, az] as V3, playerSpeed: c.body.velocity.length(), dark: lit.value < 0.5, food: pocket.has(ITEM.ration) };
    stepLodger(lodger, lodgerSense, { min: BAY.min, max: BAY.max }, dt);
    place(lodgerBody, tmp.set(...lodger.pos), dt);
    if (pearlPending && lodger.eatT <= 0) {
      pearlPending = false;
      lodger.mood = "content";
      pearl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), new THREE.MeshBasicMaterial({ color: "#fff1c9" }));
      pearl.position.set(lodger.pos[0], lodger.pos[1] - 0.5, lodger.pos[2]);
      scene.add(pearl);
      const pm = pearl;
      targets.add({
        id: "pearl",
        label: () => "A glowing pearl",
        verb: () => "Take",
        meshes: [pm],
        enabled: () => pm.visible,
        press: () => {
          pm.visible = false;
          play("pickup");
          pocket.give(ITEM.pearl);
          return null;
        },
      });
      toast("The lodger hums, and leaves something behind.");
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
        toast(`Down is now ${FACE_NAME[face]}.`);
      }
    }

    if (cell && cell.body.position.distanceTo(SOCKET) < 0.75 && !cell.body.held) insertCell(cell);
    if (cell && cell.body.held && cell.body.position.distanceTo(SOCKET) < 0.6) {
      player.grabber.release();
      insertCell(cell);
    }

    if (airlock.flow > 0) {
      for (const p of props.list) {
        if (p.body.position.z < 0 || p.body.position.z > 5 || Math.abs(p.body.position.x) > 1.5) continue;
        p.body.applyForce(tmp.set(Math.sin(time * 3 + p.body.id) * 0.6, 0.2, Math.cos(time * 2.3 + p.body.id) * 0.6).multiplyScalar(airlock.flow * 260 * p.body.mass ** 0.3));
      }
    }

    const moonWant = pocket.held() === ITEM.moon && area === "cube";
    if (moonWant !== moonOn) {
      moonOn = moonWant;
      if (moonOn) {
        physics.fields = [...stationFields, cubeField, moonField];
        moonBody = physics.add({ shape: sphere(1.5), kind: "static", position: new THREE.Vector3(...CUBE_CENTER) });
        play("spin");
        toast("The pocket moon floats up and swells. Everything in here falls toward it.");
      } else {
        physics.fields = [...stationFields, cubeField];
        if (moonBody) physics.remove(moonBody);
        moonBody = null;
        play("whoosh");
      }
      wakeAll();
    }

    const aim = aimPoint();
    if (player.grabber.held) {
      ndc.set((aim.x / o.root.clientWidth) * 2 - 1, -(aim.y / o.root.clientHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      aimDir.copy(ray.ray.direction);
      player.grabber.aim(eye, aimDir);
    }

    physics.step(dt);
    physics.sync();

    keyHandle?.hold?.(dt);
    mouseHandle?.hold?.(0);

    player.eye(physics.alpha, dt, calm, eye);
    const feet = player.feet;
    if (c.grounded) walked += Math.min(1, feet.distanceTo(lastFeet));
    lastFeet.copy(feet);

    const here = areaAt([eye.x, eye.y - 0.4, eye.z]);
    if (here && here !== area) {
      area = here;
      setVisible(area);
      if (area === "nook") pocket.unlock(UNLOCK.crawlspace);
    }
    pocket.at(PLACE.fuse, eye.distanceTo(hub.panelPosition) < 3.2);
    pocket.at(PLACE.lodger, area === "bay" && dist(lodger.pos) < 5);
    pocket.at(PLACE.cube, area === "cube");
    pocket.at(VENDING_PLACE, mode === "play" && crew.facing(eye, camera.getWorldDirection(tmp)));
    if (area === "cube" && c.grounded && floor && !moonOn && visit(tour, floor)) {
      pocket.give(ITEM.sticker);
      toast("You have stood on every side of this room. A sticker drops out of a vent.");
    }

    if (mode === "intro") {
      introT += dt;
      const t = Math.min(1, introT / INTRO_TIME);
      const e = t * t * (3 - 2 * t);
      camera.position.lerpVectors(introFrom, introTo, e);
      camera.position.y += Math.sin(t * Math.PI) * 4;
      camera.lookAt(tmp.set(0, 1.6 - e * 0.2, -6 + e * 8));
      if (introT > INTRO_TIME - 0.6 && introT - dt <= INTRO_TIME - 0.6) o.hud.fade("#05070f", 1, 500);
      if (introT >= INTRO_TIME) endIntro();
    } else if (mode === "scope") {
      camera.position.copy(SCOPE_EYE);
      camera.quaternion.setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, "YXZ"));
      const aimed = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).angleTo(MISSING_STAR) < 0.03;
      deck.goldStar.visible = pocket.has(ITEM.finder);
      deck.goldStar.scale.setScalar(aimed ? 9 + Math.sin(time * 8) * 2 : 5);
      if (aimed && pocket.has(ITEM.finder) && !pocket.has(ITEM.star)) {
        pocket.at(PLACE.telescope, true);
        pocket.hold(ITEM.finder);
      }
    } else {
      camera.position.copy(eye);
      camera.quaternion.copy(c.view(look.pitch, camQ));
      deck.goldStar.visible = false;
    }
    if (mode === "launch") {
      launchT += dt;
      shake = Math.min(0.06, launchT * 0.03);
      if (launchT > 2.6 && alive) {
        alive = false;
        o.navigate("/moon");
        return;
      }
    } else shake = Math.max(0, shake - dt);
    if (shake > 0 && !calm) camera.position.add(tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake));
    camera.fov = mode === "scope" ? 14 : camera.aspect < 0.8 ? 80 : 70;
    camera.layers.set(mode === "scope" ? SCOPE_LAYER : 0);
    camera.updateProjectionMatrix();

    if (mode === "play" && !input.grabbing && !keyHandle) {
      const p = pointerHover(aim.x, aim.y);
      hover = p.hover;
      hoverBody = p.body;
    } else if (mode !== "play") {
      hover = null;
      hoverBody = null;
    }

    lit.value += ((grid.on.lights ? 1 : 0) - lit.value) * (1 - Math.exp(-(calm ? 30 : 2.5) * dt));
    uvLevel.value += ((grid.on.uv ? 1 : 0) - uvLevel.value) * (1 - Math.exp(-3 * dt));
    shared.lit.value = lit.value;
    shared.uv.value = uvLevel.value;
    shared.flicker.value += (1 - shared.flicker.value) * (1 - Math.exp(-4 * dt));
    if (hub.tripping && !calm) shared.flicker.value = 0.55 + Math.random() * 0.45;
    hemi.color.copy(darkSky).lerp(litSky, lit.value);
    hemi.groundColor.copy(darkGround).lerp(litGround, lit.value);
    lamp.color.copy(darkLamp).lerp(litLamp, lit.value);
    lamp.position.copy(eye).add(tmp.set(0, 0.9, 0));
    sound.setHum(drawn(grid) / 6);

    airlock.update(dt, time, camera, o.root.clientWidth, o.root.clientHeight);
    hub.update(dt, time);
    cube.update(dt, floor, grid.on.gravity, moonOn);
    nook.update(dt, time);
    crew.update(dt, time, calm);
    deck.update(dt, time, grid.on.shutters);
    uv.update(uvLevel.value, time);
    lodgerView.update(lodger, dt, time, tmp.set(eye.x, eye.y, eye.z), lit.value < 0.5);
    for (const b of beacons) b.mesh.visible = (time * 0.8 + b.phase) % 1 < 0.18;

    renderer.render(scene, camera);

    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.1;
      const target = hover?.target;
      const label = target ? target.label() : hoverBody ? props.of(hoverBody.body)?.label ?? null : null;
      const heldProp = player.grabber.held ? props.of(player.grabber.held) : null;
      o.hud.state({
        mode,
        area,
        prompt: label && mode === "play" ? { label, verb: target ? target.verb() : "Grab", x: aim.x, y: aim.y } : null,
        held: heldProp?.label ?? null,
        airlock: airlock.model.state,
        pressure: airlock.model.pressure.toFixed(2),
        floor: moonOn ? "moon" : floor ?? "none",
        power: `${drawn(grid)}/${capacity(grid)}`,
        grounded: c.grounded,
        zeroG,
        walked: Math.round(walked * 10) / 10,
        crouched: player.crouched,
        finder: pocket.has(ITEM.finder),
        frame,
      });
    }
    o.root.dataset.frame = String(frame);
  };
  raf = requestAnimationFrame(tick);
  o.hud.ready();

  return {
    leaveScope,
    act: (down: boolean) => {
      if (down) {
        const p = aimPoint();
        keyHandle = act(p.x, p.y);
      } else {
        keyHandle?.release?.();
        keyHandle = null;
      }
    },
    throwHeld,
    drop: () => player.grabber.release(),
    test: {
      place(p: V3, yaw: number, pitch: number) {
        player.controller.teleport(new THREE.Vector3(...p));
        look.set(yaw, pitch);
      },
      screenOf(id: string) {
        const t = targets.list.find((x) => x.id === id);
        if (!t) return null;
        const p = new THREE.Vector3();
        new THREE.Box3().setFromObject(t.meshes[0]).getCenter(p);
        p.project(camera);
        return { x: (p.x * 0.5 + 0.5) * o.root.clientWidth, y: (-p.y * 0.5 + 0.5) * o.root.clientHeight, behind: p.z > 1 };
      },
      skipIntro: endIntro,
      use(id: string) {
        targets.list.find((x) => x.id === id)?.press()?.release?.();
      },
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      unbindLook();
      input.destroy();
      off.forEach((f) => f());
      for (const id of [...Object.values(PLACE), VENDING_PLACE]) pocket.at(id, false);
      player.dispose();
      physics.clear();
      disposeTree(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      sound.setHiss(0, 0);
    },
  };
}

export type Station = ReturnType<typeof createStation>;
