import * as THREE from "three";
import { createWorldAudio } from "../../engine/audio";
import type { Interact } from "../../engine/interact";
import { box, sphere, type Body, type World } from "../../engine/physics3d";
import { basis, placeOn, type Frame } from "../../engine/portals";
import { createJug, onSoak, type Jug } from "../../engine/props/jug";
import { createSynth } from "../../engine/rig/synth";
import { pocket } from "../../pocket";
import { nameOf } from "./genome";
import { buildDoor, buildHouse, buildLamp, type Solid } from "./house";
import { materials, Shape } from "./kit";
import { CATWALK, CORRIDOR, DOOR, inPond, NEST, POND, RAIL, ROOM, soilTop, SOIL_CELLS, cellCenter, CELL } from "./layout";
import { createLumes } from "./lumes";
import { ITEM, PLACE, UNLOCK } from "./pocket";
import { buildCutting, buildPlant, buildSeed, lookKey, progress, type Look } from "./plants";
import { load, store, type Store } from "./save";
import { addWater, advance, alive, clockOf, conditions, daylight, isOpen, localHour, sow, type GardenState, type Loose, type Plant, type SimEvent } from "./sim";
import { SPECIES } from "./species";
import { loadProps, storeProps } from "./props";

export interface GardenHost {
  scene: THREE.Scene;
  world: World;
  frame: Frame;
  interact: Interact;
  camera: THREE.Camera;
  eye: THREE.Vector3;
  reduced: boolean;
  store: Store;
  tz: number;
  now(): number;
  seed(): number;
  grab(body: Body): void;
  held(): Body | null;
  drop(): void;
  outside(on: boolean): void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STEP_S = 0.4;
const SAVE_S = 5;
const DOOR_OPEN = 1.55;
const Y = new THREE.Vector3(0, 1, 0);
const face = new THREE.Vector3();
const aimQ = new THREE.Quaternion();

export function gardenRegion(frame: Frame) {
  const root = placeOn(new THREE.Object3D(), frame);
  root.updateMatrixWorld(true);
  const b = new THREE.Box3();
  for (const x of [ROOM.x0 - 0.5, ROOM.x1 + 0.5]) for (const y of [-1, ROOM.ridge + 4.5]) for (const z of [ROOM.z0 - 0.5, 0]) b.expandByPoint(V(x, y, z).applyMatrix4(root.matrixWorld));
  return b;
}

interface PlantView {
  plant: Plant;
  group: THREE.Group;
  sway: THREE.Group;
  solid: THREE.Mesh;
  glow: THREE.Mesh;
  lamps: THREE.Mesh;
  head: THREE.Mesh;
  key: string;
  open: number;
  wilt: number;
  phase: number;
  shoots: THREE.Mesh[];
  fruits: THREE.Mesh[];
  offs: (() => void)[];
}

interface LooseView {
  loose: Loose;
  body: Body;
  mesh: THREE.Mesh;
  off: () => void;
}

export function mountGarden(h: GardenHost) {
  const root = placeOn(new THREE.Group(), h.frame);
  root.name = "garden";
  h.scene.add(root);
  const room = new THREE.Group();
  root.add(room);
  root.updateMatrixWorld(true);
  const toHost = (p: THREE.Vector3) => p.clone().applyMatrix4(root.matrixWorld);
  const inverse = root.matrixWorld.clone().invert();
  const toLocal = (p: THREE.Vector3, out = V()) => out.copy(p).applyMatrix4(inverse);
  const qHost = (q: THREE.Quaternion) => root.quaternion.clone().multiply(q);
  const up = V(...basis(h.frame).up);

  const mats = materials();
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const audio = createWorldAudio();
  const synth = createSynth(audio, 0.35);

  let skew = 0;
  const now = () => h.now() + skew;
  let state: GardenState = load(h.store) ?? sow(now(), h.seed());
  const events: SimEvent[] = advance(state, now(), { tz: h.tz, present: false });

  const house = buildHouse(mats);
  root.add(...house.hall);
  room.add(...house.meshes);
  const bodies: Body[] = [];
  const soil = new Map<Body, Solid>();
  let pond: Body | null = null;
  for (const s of house.solids) {
    const b = h.world.add({ shape: s.shape, kind: "static", position: toHost(s.position), quaternion: qHost(s.quaternion), friction: 0.8, restitution: 0.1 });
    bodies.push(b);
    if (s.tag === "soil") soil.set(b, s);
    if (s.tag === "pond") pond = b;
  }

  const soilShape = new Shape();
  for (const c of SOIL_CELLS) {
    const [x, z] = cellCenter(c);
    const y = (soilTop(x, z) ?? 0) + 0.004;
    const r = CELL / 2;
    soilShape.quad(V(x - r, y, z - r), V(x - r, y, z + r), V(x + r, y, z + r), V(x + r, y, z - r), new THREE.Color(1, 1, 1), 0);
  }
  const soilMesh = new THREE.Mesh(soilShape.geometry(), mats.solid);
  room.add(soilMesh);
  const soilColors = soilMesh.geometry.getAttribute("color") as THREE.BufferAttribute;
  const DRY = new THREE.Color("#8a6748");
  const WET = new THREE.Color("#2b1b12");
  const tint = new THREE.Color();
  const paintSoil = () => {
    state.water.forEach((w, i) => {
      tint.copy(DRY).lerp(WET, Math.min(1, w * 1.25));
      const j = 0.94 + 0.12 * ((i * 7919) % 13) / 13;
      for (let k = 0; k < 6; k++) soilColors.setXYZ(i * 6 + k, tint.r * j, tint.g * j, tint.b * j);
    });
    soilColors.needsUpdate = true;
  };
  paintSoil();

  const unsoak = onSoak(h.world, h.scene, (point, volume, body) => {
    if (body && body === pond) return true;
    if (!body || !soil.has(body)) return false;
    const p = toLocal(point);
    addWater(state, p.x, p.z, volume * 1000);
    soilDirty = true;
    return true;
  });
  let soilDirty = false;

  const doorParts = buildDoor();
  const hinge = new THREE.Group();
  hinge.position.set(-DOOR.width / 2, 0, -0.45);
  root.add(hinge);
  const doorMesh = new THREE.Mesh(doorParts.solid.geometry(), mats.solid);
  const doorLeaf = new THREE.Mesh(doorParts.glow.geometry(), mats.glow);
  hinge.add(doorMesh, doorLeaf);
  const door = { angle: 0, vel: 0, held: false };
  const doorBody = h.world.add({ shape: box(DOOR.width, DOOR.height - 0.04, 0.06), kind: "kinematic", position: V(), quaternion: new THREE.Quaternion() });
  bodies.push(doorBody);
  const doorPose = () => {
    hinge.rotation.y = door.angle;
    hinge.updateMatrixWorld(true);
    return { p: doorMesh.localToWorld(V(DOOR.width / 2, DOOR.height / 2, 0)), q: doorMesh.getWorldQuaternion(new THREE.Quaternion()) };
  };
  const placed = doorPose();
  doorBody.teleport(placed.p, placed.q);
  const hingeAt = toHost(hinge.position);
  let lastGrip = 0;
  let grabbedAt = 0;
  let swung = 0;
  const offs: (() => void)[] = [];
  offs.push(
    h.interact.register({
      id: "garden-door",
      object: doorMesh,
      label: "Door",
      grip: {
        motion: { kind: "turn", axis: up, center: hingeAt },
        start: () => {
          door.held = true;
          door.vel = 0;
          lastGrip = grabbedAt = performance.now();
          swung = 0;
        },
        move: (a) => {
          swung += Math.abs(a);
          const before = door.angle;
          door.angle = Math.min(DOOR_OPEN, Math.max(0, before + a));
          const t = performance.now();
          door.vel = (door.angle - before) / Math.max(0.016, (t - lastGrip) / 1000);
          lastGrip = t;
          if (before < 0.02 && door.angle >= 0.02) synth.noise({ dur: 0.35, gain: 0.05, freq: 380, to: 220, q: 3 });
          return door.angle - before;
        },
        end: () => {
          door.held = false;
          door.vel = swung < 0.03 && performance.now() - grabbedAt < 350 ? (door.angle > DOOR_OPEN / 2 ? -3.2 : 3.2) : Math.max(-3, Math.min(3, door.vel));
        },
      },
    }),
  );

  const lampParts = buildLamp();
  const lamp = new THREE.Group();
  lamp.add(new THREE.Mesh(lampParts.solid.geometry(), mats.solid));
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#fff4d6" });
  lamp.add(new THREE.Mesh(lampParts.glow.geometry(), bulbMat));
  lamp.position.set(0, RAIL.y - 0.1, RAIL.z0);
  room.add(lamp);
  const sun = new THREE.DirectionalLight("#fff1d6", 0);
  const sunTarget = new THREE.Object3D();
  root.add(sun, sunTarget);
  sun.target = sunTarget;
  const glowLight = new THREE.PointLight("#ffd9a0", 0, 16, 1.2);
  root.add(glowLight);
  const night = new THREE.Color("#3a4a8a");
  const dayC = new THREE.Color("#fff1d6");

  const views = new Map<number, PlantView>();
  const looseViews = new Map<number, LooseView>();
  const lumes = createLumes(room, h.reduced);

  const wiltOf = (p: Plant, hour: number) => (p.dead ? 1 : Math.min(1, conditions(state, p, hour).dryness * 1.15 + (1 - p.health) * 0.35));
  const lookOf = (v: PlantView): Look => ({ wilt: v.wilt, open: v.open, cycle: v.plant.bloomT / SPECIES[v.plant.g.sp].cycle });

  const proxy = (size: number) => new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats.hidden);

  const makeView = (p: Plant): PlantView => {
    const group = new THREE.Group();
    group.position.set(p.x, soilTop(p.x, p.z) ?? 0.01, p.z);
    group.rotation.y = (p.g.seed % 628) / 100;
    group.scale.setScalar(SPECIES[p.g.sp].size);
    const sway = new THREE.Group();
    group.add(sway);
    const solid = new THREE.Mesh(new THREE.BufferGeometry(), mats.solid);
    const glow = new THREE.Mesh(new THREE.BufferGeometry(), mats.glow);
    const lamps = new THREE.Mesh(new THREE.BufferGeometry(), lampMat);
    const head = new THREE.Mesh(new THREE.BufferGeometry(), mats.solid);
    sway.add(solid, glow, lamps, head);
    room.add(group);
    const v: PlantView = { plant: p, group, sway, solid, glow, lamps, head, key: "", open: 0, wilt: wiltOf(p, localHour(now(), h.tz)), phase: (p.g.seed % 1000) / 159, shoots: [], fruits: [], offs: [] };
    const sp = SPECIES[p.g.sp];
    v.offs.push(
      h.interact.register({
        id: `garden-plant-${p.id}`,
        object: solid,
        label: () => (p.dead ? "Dead plant" : p.growth < sp.young ? "Seedling" : nameOf(p.g)),
      }),
    );
    for (let i = 0; i < Math.ceil(Math.max(sp.shoots, 1) * 1.5); i++) {
      const m = proxy(0.24);
      const axis = up.clone();
      m.userData.axis = axis;
      sway.add(m);
      v.shoots.push(m);
      let pulled = 0;
      v.offs.push(
        h.interact.register({
          id: `garden-shoot-${p.id}-${i}`,
          object: m,
          enabled: () => i < shootCount(v) && alive(p),
          grip: {
            motion: { kind: "slide", axis },
            start: () => (pulled = 0),
            move: (d) => {
              if (d <= 0) return 0;
              pulled += d;
              if (pulled > 0.11) {
                prune(v, i);
                h.interact.release();
              }
              return d * 0.25;
            },
          },
        }),
      );
    }
    for (let i = 0; i < 3; i++) {
      const m = proxy(0.12);
      sway.add(m);
      v.fruits.push(m);
      v.offs.push(h.interact.register({ id: `garden-fruit-${p.id}-${i}`, object: m, label: () => (p.g.sp === "elder" ? "Golden fruit" : "Lampfruit"), enabled: () => i < v.plant.fruit && alive(p), act: () => pick(v) }));
    }
    if (p.g.sp === "cap")
      v.offs.push(
        h.interact.register({
          id: `garden-cap-${p.id}`,
          object: glow,
          label: "Nightcap",
          enabled: () => alive(p) && p.growth >= SPECIES.cap.grown,
          act: () => {
            pocket.give(ITEM.nightcap);
            p.dead = now();
            synth.tone(520, { dur: 0.18, type: "triangle", gain: 0.05, to: 780 });
          },
        }),
      );
    return v;
  };

  const shootCount = (v: PlantView) => (v.plant.g.sp === "cane" ? (v.plant.shoots > 1 ? v.plant.shoots : 0) : v.plant.shoots);

  const rebuild = (v: PlantView, look: Look) => {
    const b = buildPlant(v.plant, look);
    b.solid.geometry(v.solid.geometry as THREE.BufferGeometry);
    b.glow.geometry(v.glow.geometry as THREE.BufferGeometry);
    b.lamps.geometry(v.lamps.geometry as THREE.BufferGeometry);
    (b.head ?? new Shape()).geometry(v.head.geometry as THREE.BufferGeometry);
    v.head.position.copy(b.headAt);
    v.glow.visible = !b.glow.empty;
    v.lamps.visible = !b.lamps.empty;
    v.head.visible = !!b.head;
    v.shoots.forEach((m, i) => {
      const s = b.shoots[i];
      m.visible = !!s;
      if (!s) return;
      m.position.copy(s.at);
      m.updateMatrixWorld(true);
      (m.userData.axis as THREE.Vector3).copy(s.dir).transformDirection(m.parent!.matrixWorld);
    });
    v.fruits.forEach((m, i) => {
      const f = b.fruits[i];
      m.visible = !!f;
      if (f) m.position.copy(f);
    });
  };

  const dropView = (v: PlantView) => {
    v.offs.forEach((f) => f());
    room.remove(v.group);
    v.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    views.delete(v.plant.id);
  };

  const spawnLoose = (l: Loose, fresh: boolean) => {
    const seed = l.kind === "seed";
    const geo = (seed ? buildSeed(l.g.hue) : buildCutting(l.g.sp)).geometry();
    const mesh = new THREE.Mesh(geo, mats.solid);
    h.scene.add(mesh);
    const at = toHost(V(l.x, l.y + (fresh ? 0.6 : seed ? 0.03 : 0.06), l.z));
    const body = h.world.add({ shape: seed ? sphere(0.03) : box(0.05, 0.3, 0.05), position: at, quaternion: seed ? undefined : qHost(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2)), mass: seed ? 0.02 : 0.15, friction: 0.9, restitution: 0.15, name: seed ? "Seed" : "Cutting" });
    h.world.bind(body, mesh);
    const off = h.interact.register({
      id: `garden-loose-${l.id}`,
      object: mesh,
      label: seed ? "Seed" : "Cutting",
      act: () => {
        if (seed && !pocket.has(ITEM.seed) && !h.held()) {
          state.loose = state.loose.filter((x) => x !== l);
          state.pouch = l.g;
          pocket.give(ITEM.seed);
          synth.tone(1200, { dur: 0.08, gain: 0.04 });
          return;
        }
        h.grab(body);
      },
    });
    looseViews.set(l.id, { loose: l, body, mesh, off });
  };

  const dropLoose = (v: LooseView) => {
    if (h.held() === v.body) h.drop();
    v.off();
    h.world.unbind(v.mesh);
    h.world.remove(v.body);
    h.scene.remove(v.mesh);
    v.mesh.geometry.dispose();
    looseViews.delete(v.loose.id);
  };

  const prune = (v: PlantView, i: number) => {
    const p = v.plant;
    if (i >= shootCount(v)) return;
    const m = v.shoots[i];
    const at = toLocal(m.getWorldPosition(V()));
    p.shoots = Math.max(0, p.shoots - 1);
    p.cuts += 1;
    const l: Loose = { id: state.seq++, kind: "cutting", g: { ...p.g }, x: at.x, y: at.y, z: at.z, t: 0, age: 0 };
    state.loose.push(l);
    spawnLoose(l, false);
    const lv = looseViews.get(l.id)!;
    lv.body.teleport(m.getWorldPosition(V()));
    lv.body.velocity.copy(m.userData.axis as THREE.Vector3).multiplyScalar(0.8);
    synth.noise({ dur: 0.09, gain: 0.08, freq: 2600, q: 1.5 });
    v.key = "";
  };

  const pick = (v: PlantView) => {
    const p = v.plant;
    if (p.fruit <= 0) return;
    p.fruit--;
    pocket.give(p.g.sp === "elder" ? ITEM.oldseed : ITEM.lampfruit);
    synth.tone(660, { dur: 0.2, type: "sine", gain: 0.05, to: 990 });
    v.key = "";
  };

  const jugSpots = [
    { at: V(1.1, 0, -9.0), fill: 1 },
    { at: V(-1.25, 0, -9.3), fill: 0.45 },
  ];
  const savedJugs = loadProps(h.store);
  const jugs: Jug[] = jugSpots.map((s, i) => {
    const saved = savedJugs?.jugs[i];
    const j = createJug(h.world, h.scene, { position: toHost(s.at), fill: saved ? saved[7] : s.fill, capped: false, name: `garden-jug-${i}` });
    if (saved) j.body.teleport(toHost(V(saved[0], saved[1], saved[2])), qHost(new THREE.Quaternion(saved[3], saved[4], saved[5], saved[6])));
    offs.push(h.interact.register({ id: `garden-jug-${i}`, object: j.object, label: "Water jug", enabled: () => !h.held(), act: () => h.grab(j.body) }));
    return j;
  });

  const saveAll = () => {
    store(h.store, state);
    const local = V();
    const q = new THREE.Quaternion();
    const inv = root.quaternion.clone().invert();
    storeProps(h.store, {
      jugs: jugs.map((j) => {
        toLocal(j.body.position, local);
        q.copy(inv).multiply(j.body.quaternion);
        return [local.x, local.y, local.z, q.x, q.y, q.z, q.w, j.fill].map((n) => Math.round(n * 1000) / 1000);
      }),
    });
  };

  const eyeLocal = V();
  const inside = () => {
    const e = eyeLocal;
    const corridor = e.x > -CORRIDOR.half - 0.3 && e.x < CORRIDOR.jog + CORRIDOR.half + 0.3 && e.z < 0.2 && e.z > -CORRIDOR.length - 0.2 && e.y < CORRIDOR.height + 1;
    return corridor || inRoom();
  };
  const inRoom = () => eyeLocal.x > ROOM.x0 - 0.3 && eyeLocal.x < ROOM.x1 + 0.3 && eyeLocal.z > ROOM.z0 - 0.3 && eyeLocal.z < ROOM.z1 - 0.2 && eyeLocal.y < ROOM.ridge + 3;
  const onRoof = () => eyeLocal.y > CATWALK.deck + 1 && Math.abs(eyeLocal.x) < ROOM.x1 + 1 && eyeLocal.z < ROOM.z1 + 1 && eyeLocal.z > ROOM.z0 - 1;
  const onNest = () => eyeLocal.y > NEST[1] + 1.2 && eyeLocal.y < NEST[1] + 2.4 && Math.hypot(eyeLocal.x - NEST[0], eyeLocal.z - NEST[2]) < 1.3;

  let present = false;
  let shown = true;
  let stepT = 0;
  let saveT = 0;
  let time = 0;
  let wasOutside = false;
  let wasRoof = false;
  let fresh = false;
  const hidden = () => {
    if (document.visibilityState === "hidden") saveAll();
  };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", saveAll);

  const handle = (list: SimEvent[]) => {
    for (const e of list) {
      if (e.kind === "sprout" && present) synth.tone(880, { dur: 0.12, type: "triangle", gain: 0.035, to: 1320 });
      if (e.kind === "bloom" && e.first && e.name.includes("+")) pocket.unlock(UNLOCK.hybrid);
      if (e.kind === "bloom" && e.first && e.name === "elder") pocket.unlock(UNLOCK.oldwood);
      if (e.kind === "mist" && present) lumes.mist();
    }
  };
  handle(events);

  const reconcile = () => {
    const ids = new Set(state.plants.map((p) => p.id));
    for (const v of [...views.values()]) if (!ids.has(v.plant.id)) dropView(v);
    for (const p of state.plants) {
      const v = views.get(p.id);
      if (!v) views.set(p.id, makeView(p));
      else v.plant = p;
    }
    const lids = new Set(state.loose.map((l) => l.id));
    for (const v of [...looseViews.values()]) if (!lids.has(v.loose.id)) dropLoose(v);
    for (const l of state.loose) if (!looseViews.has(l.id)) spawnLoose(l, fresh);
    fresh = true;
  };
  reconcile();

  const syncLoose = () => {
    const local = V();
    for (const v of looseViews.values()) {
      toLocal(v.body.position, local);
      v.loose.x = local.x;
      v.loose.y = local.y - (v.loose.kind === "seed" ? 0.03 : 0.02);
      v.loose.z = local.z;
    }
  };

  const pondJugs = () => {
    const mouth = V();
    for (const j of jugs) {
      toLocal(mouth.set(0, 0.3, 0).applyQuaternion(j.body.quaternion).add(j.body.position), mouth);
      if (j.capped || j.fill >= 1 || !inPond(mouth.x, mouth.z) || mouth.y > POND.level + 0.08) continue;
      j.fill = Math.min(1, j.fill + 0.02);
      j.body.wake();
      if (Math.random() < 0.15) synth.tone(180 + Math.random() * 120, { dur: 0.06, gain: 0.03, type: "sine" });
    }
  };

  const plantSeed = (at: THREE.Vector3) => {
    const g = state.pouch;
    if (!g) return;
    const { x, z } = toLocal(at);
    const top = soilTop(x, z);
    if (top === null) return;
    state.pouch = null;
    pocket.take(ITEM.seed);
    const l: Loose = { id: state.seq++, kind: "seed", g, x, y: top, z, t: 0, age: 0 };
    state.loose.push(l);
    spawnLoose(l, false);
    synth.tone(420, { dur: 0.1, gain: 0.04, to: 300 });
  };
  offs.push(
    pocket.onUse(ITEM.seed, () => {
      const at = h.interact.hovered?.id === "garden-soil" ? h.interact.point?.clone() : null;
      if (at) window.setTimeout(() => plantSeed(at), 0);
    }),
  );
  const soilTarget = h.interact.register({ id: "garden-soil", object: soilMesh });
  offs.push(soilTarget);

  const hourNow = () => localHour(now(), h.tz);

  const viewer = V();
  const seen = (at: THREE.Vector3) => {
    const p = toLocal(at, viewer);
    const near = Math.abs(p.x) < ROOM.x1 + 6 && p.z < ROOM.z1 + 6 && p.z > ROOM.z0 - 6;
    if (near === shown) return;
    shown = near;
    room.visible = near;
    if (near) return;
    // Dimmed, not hidden: a change in light count recompiles every lit program in the station.
    sun.intensity = 0;
    glowLight.intensity = 0;
  };

  return {
    root,
    seen,
    update(dt: number) {
      time += dt;
      toLocal(h.eye, eyeLocal);
      present = inside();
      seen(h.eye);
      const roof = onRoof();
      if (roof && !wasRoof) pocket.unlock(UNLOCK.roof);
      if (onNest()) pocket.unlock(UNLOCK.nest);
      wasRoof = roof;
      const out = roof || inRoom();
      if (out !== wasOutside) {
        wasOutside = out;
        h.outside(out);
      }

      if (!door.held && door.vel !== 0) {
        door.angle += door.vel * dt;
        door.vel *= Math.exp(-2.2 * dt);
        if (door.angle <= 0 || door.angle >= DOOR_OPEN) {
          door.angle = Math.min(DOOR_OPEN, Math.max(0, door.angle));
          if (Math.abs(door.vel) > 0.4) synth.noise({ dur: 0.12, gain: 0.07, freq: 160, q: 1 });
          door.vel = 0;
        }
        if (Math.abs(door.vel) < 0.02) door.vel = 0;
      }
      const pose = doorPose();
      doorBody.drive(pose.p, pose.q, Math.max(dt, 1 / 120));

      stepT += dt;
      if (stepT >= STEP_S) {
        stepT = 0;
        syncLoose();
        handle(advance(state, now(), { tz: h.tz, present }));
        reconcile();
        const hour = hourNow();
        for (const v of views.values()) v.wilt = wiltOf(v.plant, hour);
        soilDirty = true;
        pondJugs();
      }
      if (soilDirty && shown) {
        soilDirty = false;
        paintSoil();
      }
      saveT += dt;
      if (saveT >= SAVE_S) {
        saveT = 0;
        saveAll();
      }
      pocket.at(PLACE.soil, h.interact.hovered?.id === "garden-soil");

      if (!shown) return;
      const hour = hourNow();
      const light = daylight(hour);
      const day = light > 0.3;
      const lz = day ? RAIL.z0 + (RAIL.z1 - RAIL.z0) * Math.min(1, Math.max(0, (hour - 6) / 14)) : RAIL.z1;
      lamp.position.z += (lz - lamp.position.z) * Math.min(1, dt * 0.8);
      bulbMat.color.copy(night).lerp(dayC, light);
      sun.intensity = 0.25 + 1.6 * light;
      sun.color.copy(night).lerp(dayC, light);
      sun.position.copy(lamp.position).add(V(0, 2, 0));
      sunTarget.position.set(0, 0, lamp.position.z);
      glowLight.position.copy(lamp.position).add(V(0, -0.6, 0));
      glowLight.intensity = 3 * light;
      lampMat.color.setScalar(1.1 - light * 0.75);

      let budget = 3;
      const lit: THREE.Vector3[] = [];
      for (const v of views.values()) {
        const p = v.plant;
        const sp = SPECIES[p.g.sp];
        const ready = p.growth >= sp.bloom && (p.g.sp !== "elder" || state.care.length >= 7);
        const want = alive(p) && ready && isOpen(clockOf(p.g), hour) && p.health > 0.35 ? 1 : 0;
        v.open += (want - v.open) * Math.min(1, dt * (h.reduced ? 10 : 0.6));
        if (want && progress(p).bloom) lit.push(v.group.position.clone().setY(v.group.position.y + Math.max(0.3, 0.5 * sp.spread)));
        const look = lookOf(v);
        const key = lookKey(p, look);
        if (key !== v.key && budget > 0) {
          budget--;
          v.key = key;
          rebuild(v, look);
        }
        if (!h.reduced) {
          const amp = p.dead ? 0 : 0.025 + 0.02 * Math.min(1, sp.spread);
          v.sway.rotation.z = Math.sin(time * 1.1 + v.phase) * amp;
          v.sway.rotation.x = Math.sin(time * 0.83 + v.phase * 1.7) * amp * 0.7;
        }
        if (v.head.visible) {
          face.subVectors(lamp.position, v.group.position).normalize().applyAxisAngle(Y, -v.group.rotation.y);
          if (!day || p.dead) face.set(0, 1, 0).lerp(face, p.dead ? 0 : 0.25).normalize();
          aimQ.setFromUnitVectors(Y, face);
          v.head.quaternion.slerp(aimQ, Math.min(1, dt * (h.reduced ? 20 : 0.8)));
        }
      }
      lumes.update(dt, time, light < 0.3 ? lit : []);
    },
    test: {
      state: () => state,
      skip(ms: number) {
        skew += ms;
        stepT = STEP_S;
      },
      hostOf: (p: [number, number, number]) => toHost(V(...p)).toArray(),
      eye: () => toLocal(h.eye).toArray(),
      shoot: (id: number, i: number) => views.get(id)?.shoots[i]?.getWorldPosition(V()).toArray() ?? null,
      localOf: (p: [number, number, number]) => toLocal(V(...p)).toArray(),
      water: (x: number, z: number) => state.water[SOIL_CELLS.findIndex((c) => { const [cx, cz] = cellCenter(c); return Math.abs(cx - x) < CELL / 2 && Math.abs(cz - z) < CELL / 2; })] ?? -1,
      jugs: () => jugs.map((j) => ({ body: j.body.id, fill: j.fill, at: toLocal(j.body.position).toArray() })),
      tip(i: number, p: [number, number, number]) {
        jugs[i].body.teleport(toHost(V(...p)), qHost(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 2.2)));
      },
      door: () => door.angle,
      openDoor: (a: number) => {
        door.angle = a;
      },
      shown: () => shown,
      present: () => present,
      views: () => views.size,
      reset() {
        state = sow(now(), h.seed());
        reconcile();
      },
    },
    dispose() {
      saveAll();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", saveAll);
      offs.forEach((f) => f());
      for (const v of [...views.values()]) dropView(v);
      for (const v of [...looseViews.values()]) dropLoose(v);
      jugs.forEach((j) => j.dispose());
      unsoak();
      bodies.forEach((b) => h.world.remove(b));
      lumes.dispose();
      h.scene.remove(root);
      root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      mats.all.forEach((m) => m.dispose());
      lampMat.dispose();
      bulbMat.dispose();
      sun.dispose();
      glowLight.dispose();
      synth.dispose();
      audio.dispose();
      pocket.at(PLACE.soil, false);
    },
  };
}

export type Garden = ReturnType<typeof mountGarden>;

export function browserSeed() {
  const parts = [navigator.language, navigator.hardwareConcurrency, screen.width, screen.height, Intl.DateTimeFormat().resolvedOptions().timeZone, Date.now()].join("|");
  let x = 2166136261;
  for (let i = 0; i < parts.length; i++) x = Math.imul(x ^ parts.charCodeAt(i), 16777619);
  return x | 0;
}
