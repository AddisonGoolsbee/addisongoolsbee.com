import * as THREE from "three";
import { CharacterController, Grabber, TriMesh, World, box, planet, sphere, uniform, type Body } from "../../../engine/physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../../../engine/look";
import { createInteract } from "../../../engine/interact";
import { holdAudio } from "../../../engine/audio";
import { sfx } from "../../../engine/sound";
import { createRenderer, disposeShared, disposeTree, fit, moonlight } from "../../../engine/style";
import type { Handoff } from "../../../engine/handoff";
import { absolute, frameOf, relative, type V3 } from "../../../engine/portals";
import { pocket } from "../../../pocket";
import { carryPocket } from "../../../pocket/hand";
import { BOOT_DELAY, ITEM, PLACE } from "../pocket";
import type { ArcadeShowcase } from "../types";
import { buildCabinet, cabinetParts, CABINET_CENTER, CABINET_SIZE, SCREEN, tickBulbs, type Cabinet } from "./cabinet";
import { buildWing } from "./wing";
import { buildFarSide } from "./far";
import { SPOT_LURES } from "./layout";
import { edgeOpen } from "../../../secrets/keys";
import { lockOpen, release } from "../../../pocket/locks";
import { createLockSite } from "../../../pocket/lockSite";
import { buildClaw } from "./claw";
import { placeJugs } from "./jugs";
import { createRocking } from "./rocking";
import { createFreight } from "./freight";
import { approach, fly, type Approach } from "./landing";
import { beacon, buildPlanet } from "./planet";
import { RAIL_H, RESET_OUT, RESET_TRAVEL, buildBoard, buildDoor, buildDust, buildIsland, buildSign, buildSky } from "./props";
import { FLOOR_R, LANDING, PLANET, RAIL_SEGMENTS, SHELTER, inGap, planetCenter } from "./site";
import { createRoomSound } from "./sfx";
import { stepSpring, type Spring } from "./spring";
import { gameStation, type Station } from "./stations";
import { dotTexture, glowTexture } from "./textures";
import { cssMatrix, quadMatrix, screenSize, type Quad } from "./screen";

export interface RoomOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  stations: Station[];
  facing: number;
  inside: number;
  calm: boolean;
  scores: Record<string, number | null>;
  dates: Record<string, string | null>;
  showcases: Record<string, ArcadeShowcase | undefined>;
  veiled: ReadonlySet<string>;
  attract: ReadonlySet<string>;
  arrival: Handoff | null;
  onActivate(i: number): void;
  onUnveil(id: string): void;
  onReset(): void;
  onClaw(on: boolean): void;
  onTries(n: number): void;
  handoff(route: string, h: Handoff): void;
  rendered(): void;
}

export type Room = ReturnType<typeof createRoom>;

const FOV = 70;
const ENTER_SECONDS = 1.15;
const LEAVE_SECONDS = 0.6;
const CLAW_FOV = 30;
const SPAWN = new THREE.Vector3(0, 0, 0.8);
const SPAWN_NARROW = new THREE.Vector3(0, 0, 2.2);
const NARROW = 0.8;
const TOKEN_LIFE = 4;
const UNVEIL_RANGE = 16;
const DISC_TOP = new THREE.Vector3(0, 1.2, 0);
const UP = new THREE.Vector3(0, 1, 0);
const SLUG_CABINET = "forage";
const CARTRIDGE_CABINET = "jugs";
const KILL_SCREEN_SECONDS = 9;
const ROW_OFFSET = 0.58;
const ROW_GAP = 0.29;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const stationKey = (s: Station) => (s.kind === "game" ? s.game.meta.id : s.kind);
const CORNERS = [
  [-0.5, 0.5],
  [0.5, 0.5],
  [0.5, -0.5],
  [-0.5, -0.5],
] as const;
const HELD_FPS = 20;
const ATTRACT = { budget: 2, fps: 24, calm: 2, range: 14 };

export function createRoom(o: RoomOptions) {
  const renderer = createRenderer(o.canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 2000);
  const hand = carryPocket(scene, camera);
  const kit = { glow: glowTexture(), dot: dotTexture(), parts: cabinetParts() };
  const sound = createRoomSound();
  moonlight(scene, { sun: 2.1, sky: 1.6 });

  const shelter = new THREE.Box3(new THREE.Vector3(...SHELTER.min), new THREE.Vector3(...SHELTER.max));
  const physics = new World({
    gravity: [
      uniform(new THREE.Vector3(0, -9.81, 0), shelter, SHELTER.falloff),
      planet(new THREE.Vector3(...planetCenter()), PLANET.radius + PLANET.ground, 9.81, PLANET.radius * 4, "berry", undefined, shelter, SHELTER.falloff),
    ],
  });
  const under = new THREE.DirectionalLight("#c4d4ff", 1.5);
  under.position.set(0.3, -1, 0.2);
  scene.add(under);
  const floor = new THREE.CircleGeometry(FLOOR_R, 48).rotateX(-Math.PI / 2);
  physics.addMesh(TriMesh.fromGeometry(floor, undefined, { friction: 0.8 }));
  floor.dispose();
  for (let k = 0; k < RAIL_SEGMENTS; k++) {
    const a = ((k + 0.5) / RAIL_SEGMENTS) * Math.PI * 2;
    if (inGap(a)) continue;
    physics.add({
      shape: box(((FLOOR_R * Math.PI * 2) / RAIL_SEGMENTS) * 1.05, RAIL_H, 0.08),
      kind: "static",
      position: new THREE.Vector3(Math.sin(a) * (FLOOR_R - 0.06), RAIL_H / 2, -Math.cos(a) * (FLOOR_R - 0.06)),
      quaternion: new THREE.Quaternion().setFromAxisAngle(UP, -a),
      friction: 0.4,
    });
  }

  const look = new Look();
  type Dolly = { mode: "rest" } | { mode: "in" | "out"; station: number; t: number } | { mode: "held"; station: number };
  let dolly: Dolly = o.inside >= 0 ? { mode: "held", station: o.inside } : { mode: "rest" };
  let busy = false;
  let clawing: { t: number; dir: 1 | -1 } | null = null;
  let tries = 0;
  const walking = () => dolly.mode === "rest" && !busy && !clawing;
  const aimRay = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const aimDir = () => {
    aimRay.setFromCamera(look.centered ? ndc.set(0, 0) : ndc.set(look.aim.x, look.aim.y), camera);
    return aimRay.ray.direction.clone();
  };
  const interact = createInteract({ root: o.root, surface: o.canvas, camera, look, intercept: () => throwHeld(), quietCapture: () => true });

  const world = new THREE.Group();
  const pools = new THREE.Group();
  const cabinets = new Map<number, Cabinet>();
  let door: ReturnType<typeof buildDoor> | null = null;
  let board: ReturnType<typeof buildBoard> | null = null;

  const solid = (node: THREE.Object3D, size: [number, number, number], at: [number, number, number]) =>
    physics.add({ shape: box(...size), kind: "static", position: node.localToWorld(new THREE.Vector3(...at)), quaternion: node.quaternion.clone(), friction: 0.6 });

  const annex = new THREE.Group();
  const nodes = o.stations.map((station, i) => {
    const node = new THREE.Group();
    node.position.set(...station.place.at);
    if (station.place.quat) node.quaternion.fromArray(station.place.quat);
    else node.rotation.y = station.place.yaw;
    node.updateMatrixWorld(true);
    let pool: THREE.Mesh;
    if (station.kind === "game") {
      const cab = buildCabinet(station.game.meta, kit, o.veiled.has(station.game.meta.id), o.attract.has(station.game.meta.id));
      cab.setShowcase(o.showcases[station.game.meta.id]);
      cabinets.set(i, cab);
      node.add(cab.group);
      pool = cab.pool;
      if (station.place.zone !== "rotunda") solid(node, CABINET_SIZE, CABINET_CENTER);
      if (station.place.zone === "planet" && !o.veiled.has(station.game.meta.id)) {
        const mark = beacon(station.game.meta.accent);
        mark.position.set(0, 2.6, 0.9);
        node.add(mark);
      }
    } else if (station.kind === "door") {
      door = buildDoor(kit);
      node.add(door.group);
      pool = door.pool;
      for (const x of [-0.62, 0.62]) solid(node, [0.16, 2.3, 0.22], [x, 1.15, 0]);
      solid(node, [1.42, 0.18, 0.26], [0, 2.38, 0]);
    } else {
      board = buildBoard(kit);
      node.add(board.group);
      pool = board.pool;
      for (const x of [-0.7, 0.7]) solid(node, [0.08, 1, 0.08], [x, 0.5, 0]);
      solid(node, [1.8, 1.36, 0.1], [0, 1.62, 0]);
    }
    const spot = new THREE.Group();
    spot.position.copy(node.position);
    spot.quaternion.copy(node.quaternion);
    spot.add(pool);
    pools.add(spot);
    (station.place.zone === "rotunda" ? world : annex).add(node);
    return node;
  });
  world.updateMatrixWorld(true);
  annex.updateMatrixWorld(true);
  const wing = buildWing(physics);

  const sign = buildSign();
  sign.sign.position.set(0, 3.95, -6.2);
  world.add(sign.sign);

  const claw = buildClaw({ physics, interact, world, scene, kit, sound, walking, enter: () => enterClaw() });
  const freightAnchor = new THREE.Group();
  const freight = createFreight({
    physics,
    world,
    scene,
    lock: freightAnchor,
    open: () => lockOpen("arcade-freight"),
    rattle: () => {
      freightLock.padlock.rattle();
      sfx("locked.rattle");
    },
  });
  const lockEye = new THREE.Vector3();
  const launchLock = door
    ? createLockSite({
        id: "arcade-launch",
        parent: door.group,
        at: [0.62, 1.25, 0.16],
        size: 0.3,
        register: (t) => interact.register(t),
        eye: () => camera.getWorldPosition(lockEye),
        hovered: () => interact.hovered?.id,
        calm: o.calm,
      })
    : null;
  const freightLock = createLockSite({
    id: "arcade-freight",
    parent: freightAnchor,
    size: 0.3,
    register: (t) => interact.register(t),
    eye: () => camera.getWorldPosition(lockEye),
    hovered: () => interact.hovered?.id,
    calm: o.calm,
  });
  world.updateMatrixWorld(true);

  const reflection = world.clone();
  reflection.scale.y = -1;
  reflection.traverse((obj) => (obj.renderOrder = -1));
  const rotunda = o.stations.flatMap((s, i) => (s.place.zone === "rotunda" ? [i] : []));
  const mirrored = new Map(rotunda.map((i, k) => [i, reflection.children[k]]));
  for (const [i, mirror] of mirrored) cabinets.get(i)?.mirror(mirror.children[0]);
  const rocking = createRocking({
    physics,
    interact,
    scene,
    sound,
    walking,
    feet: () => character.feet,
    cabinets: [...cabinets].filter(([i]) => mirrored.has(i)).map(([i, cab]) => {
      const station = o.stations[i] as Extract<Station, { kind: "game" }>;
      const id = station.game.meta.id;
      return { index: i, id, title: station.game.meta.title, node: nodes[i], mirror: mirrored.get(i)!, cab, slug: id === SLUG_CABINET, cartridge: id === CARTRIDGE_CABINET };
    }),
  });
  const onNode = (i: number, x: number, z: number) => new THREE.Vector3(x, 0, z).applyQuaternion(nodes[i].quaternion).add(nodes[i].position);
  const jugs = placeJugs({
    physics,
    scene,
    interact,
    walking,
    grab: (body, object) => {
      aimDir();
      const hit = aimRay.intersectObject(object, true)[0];
      grabber.grab(body, hit ? hit.point : body.position.clone(), camera.position);
    },
    row: [-1, 0, 1].map((k) => onNode(gameStation(o.stations, CARTRIDGE_CABINET), ROW_OFFSET, 0.045 + k * ROW_GAP)),
    stool: claw.stool,
    lures: SPOT_LURES,
  });
  for (let i = 0; i < 60; i++) physics.fixedStep();
  const sky = buildSky(kit);
  const dust = buildDust(kit);
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.007, 14),
    new THREE.MeshLambertMaterial({ color: "#ffcf3f", emissive: "#6b4a00", flatShading: true }),
  );
  coin.visible = false;
  const planetBody = buildPlanet(physics);
  scene.add(planetBody.group, buildFarSide(physics, kit.glow), buildIsland(), world, reflection, annex, wing.group, pools, sky.group, dust, coin);

  const scores = { ...o.scores };
  const dates = { ...o.dates };
  const paintScores = () =>
    board?.setScores(
      o.stations.flatMap((s, i) =>
        s.kind === "game" && !cabinets.get(i)!.veiled
          ? [{ title: s.game.meta.title, accent: s.game.meta.accent, unit: s.game.meta.unit, best: scores[s.game.meta.id], date: dates[s.game.meta.id] }]
          : [],
      ),
    );
  paintScores();

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const fromPos = new THREE.Vector3();
  const fromQuat = new THREE.Quaternion();
  const goalPos = new THREE.Vector3();
  const goalQuat = new THREE.Quaternion();
  const goalLook = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const here = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  const controls = new Controls();
  const aspect = () => o.canvas.parentElement!.clientWidth / Math.max(1, o.canvas.parentElement!.clientHeight);
  const spawn = () => (aspect() < NARROW ? SPAWN_NARROW : SPAWN);
  const character = new CharacterController(physics, { position: spawn() });
  const grabber = new Grabber(physics, character.body);
  const throwHeld = () => {
    if (!grabber.held) return false;
    grabber.throw(aimDir(), UP);
    return true;
  };
  const onDrop = (e: KeyboardEvent) => {
    if (e.code === "KeyE" && !e.repeat) grabber.release();
  };
  window.addEventListener("keydown", onDrop);
  const lookToward = (target: THREE.Vector3) => {
    const d = target.clone().sub(character.eye(1));
    const right = new THREE.Vector3().crossVectors(character.forward, character.up);
    const f = d.dot(character.forward);
    const r = d.dot(right);
    look.set(Math.atan2(-r, f), Math.atan2(d.dot(character.up), Math.hypot(f, r)));
  };
  const face = (i: number) => lookToward(nodes[i].localToWorld(tmp.set(0, 1.35, 0)));
  const upOf = (i: number) => new THREE.Vector3(0, 1, 0).applyQuaternion(nodes[i].quaternion);
  const standBefore = (i: number, distance: number, side = 0) => {
    const node = nodes[i];
    character.teleport(node.localToWorld(new THREE.Vector3(side, 0, distance)), upOf(i));
    face(i);
  };
  face(Math.max(0, o.facing));

  const touch = createTouchControls(o.root, controls);
  const binding = bindLook(o.canvas, look, { controls, claim: touch.claim });

  const offs: (() => void)[] = [];
  o.stations.forEach((station, i) => {
    const node = nodes[i];
    if (station.kind === "game") {
      const front = () => node.worldToLocal(here.copy(character.feet)).z > 0.2;
      offs.push(interact.register({ id: station.game.meta.id, object: cabinets.get(i)!.group, label: station.game.meta.title, act: () => o.onActivate(i), enabled: () => walking() && front() && !cabinets.get(i)!.veiled }));
      offs.push(
        interact.register({
          id: `locked:${i}`,
          object: cabinets.get(i)!.group,
          label: "Locked",
          act: () => {
            cabinets.get(i)!.rattle(time);
            sfx("locked.sputter");
          },
          enabled: () => walking() && front() && cabinets.get(i)!.veiled,
        }),
      );
    } else if (station.kind === "board") {
      offs.push(
        interact.register({
          id: "board",
          object: board!.group,
          label: "High scores",
          act: () => {
            tapped = time;
            sound.tick();
            o.onActivate(i);
          },
          enabled: walking,
        }),
      );
      const reset = board!.reset;
      let travel = 0;
      let fired = false;
      const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(node.quaternion);
      const press = (next: number) => {
        travel = next;
        reset.position.z = RESET_OUT - travel;
      };
      offs.push(
        interact.register({
          id: "reset",
          object: reset,
          label: "Reset",
          enabled: walking,
          grip: {
            motion: { kind: "slide", axis },
            move: (amount) => {
              const before = travel;
              press(Math.max(0, Math.min(RESET_TRAVEL, travel + amount)));
              if (!fired && travel >= RESET_TRAVEL * 0.9) {
                fired = true;
                sound.tick();
                o.onReset();
              }
              return travel - before;
            },
            end: () => {
              press(0);
              fired = false;
            },
          },
        }),
      );
    } else {
      offs.push(interact.register({ id: "door", object: door!.group, label: "Launch", enabled: walking, act: () => (launchOpen() ? launch() : refuseDoor()) }));
    }
  });

  let resolveEnter: (() => void) | null = null;
  if (o.inside >= 0) standBefore(o.inside, 1.4);

  const toward = lookToward;
  const toFoot = () => {
    const foot = new THREE.Vector3(...LANDING.origin);
    character.teleport(foot, foot.clone().sub(new THREE.Vector3(...planetCenter())).normalize());
    toward(DISC_TOP);
  };
  let landing: Approach | null = null;
  let riding = false;
  let outgoing: { route: string; h: Handoff; sent: boolean } | null = null;
  const arrival = o.inside >= 0 ? null : o.arrival;
  if (arrival?.edge === "freight") {
    release("arcade-freight");
    const pose = absolute(freight.frame, arrival);
    character.teleport(freight.seat(), UP);
    character.fly(true);
    riding = true;
    look.set(Math.atan2(-pose.look[0], -pose.look[2]), Math.asin(THREE.MathUtils.clamp(pose.look[1], -1, 1)));
    freight.arrive(arrival);
    sound.whoosh(false);
  } else if (arrival?.edge === "home-berry" || arrival?.edge === "berry-land") {
    toFoot();
    if (!o.calm) landing = approach(arrival, character.eye(1));
  }

  let time = 0;
  let tapped = -9;
  let raf = 0;
  let last = 0;
  let frames = 0;
  let hovered = -1;
  const bounce: Spring[] = o.stations.map(() => ({ x: 0, v: 0 }));
  const focusLevel = o.stations.map(() => 0);
  const coinFrom = new THREE.Vector3();
  const coinTo = new THREE.Vector3();
  const doorIndex = o.stations.findIndex((s) => s.kind === "door");
  const launch = () => {
    if (outgoing) return;
    const pose = { position: character.feet.toArray() as V3, look: camera.getWorldDirection(here).toArray() as V3, velocity: character.body.velocity.toArray() as V3 };
    leave("/galaxy", { edge: "berry-launch", ...relative(frameOf("berry-launch", "arcade"), pose) });
  };
  let refusedAt = -Infinity;
  const launchOpen = () => lockOpen("arcade-launch") && edgeOpen("berry-launch", "arcade");
  const refuseDoor = () => {
    if (time - refusedAt < 0.8) return;
    refusedAt = time;
    if (edgeOpen("berry-launch", "arcade")) {
      launchLock?.padlock.rattle();
      sfx("locked.rattle");
      return;
    }
    door?.refuse(time);
    sfx("locked.clunk");
  };
  let doorSide = 1;
  let token: { body: Body; mesh: THREE.Mesh; age: number } | null = null;
  let thrown = 0;
  let bootAt = -1;
  const offBoot = pocket.onUse(ITEM.bootleg, (ctx) => {
    if (ctx.place === PLACE.cabinet) bootAt = time + BOOT_DELAY / 1000;
  });

  const viewSize = () => ({ width: Math.max(1, o.canvas.clientWidth), height: Math.max(1, o.canvas.clientHeight) });
  let mounted: { el: HTMLElement; station: number; fill: boolean; width: number; height: number; matrix: string } | null = null;
  const corner = new THREE.Vector3();
  const quad: [number, number][] = CORNERS.map(() => [0, 0]);
  const sizeScreen = () => {
    if (!mounted) return;
    const size = screenSize(viewSize(), mounted.fill);
    if (size.width === mounted.width && size.height === mounted.height) return;
    mounted.width = size.width;
    mounted.height = size.height;
    mounted.el.style.width = `${size.width}px`;
    mounted.el.style.height = `${size.height}px`;
  };
  const trackScreen = () => {
    if (!mounted) return;
    const cab = cabinets.get(mounted.station)!;
    const view = viewSize();
    let front = true;
    CORNERS.forEach(([x, y], k) => {
      cab.screen.localToWorld(corner.set(x * SCREEN.width, y * SCREEN.height, 0));
      corner.applyMatrix4(camera.matrixWorldInverse);
      if (corner.z > -camera.near) front = false;
      corner.applyMatrix4(camera.projectionMatrix);
      quad[k][0] = ((corner.x + 1) / 2) * view.width;
      quad[k][1] = ((1 - corner.y) / 2) * view.height;
    });
    const matrix = mounted.fill && covered ? "none" : front ? cssMatrix(quadMatrix(mounted.width, mounted.height, quad as unknown as Quad)) : "";
    if (matrix === mounted.matrix) return;
    mounted.matrix = matrix;
    mounted.el.style.visibility = front || matrix === "none" ? "visible" : "hidden";
    if (matrix) mounted.el.style.transform = matrix;
  };

  function screenPose(i: number) {
    const node = nodes[i];
    const station = o.stations[i];
    if (station.kind === "game") {
      const cab = cabinets.get(i)!;
      node.localToWorld(goalLook.copy(cab.screen.position));
      tmp.copy(cab.screenNormal).applyQuaternion(node.quaternion);
      const vf = (camera.fov * Math.PI) / 180;
      const view = viewSize();
      const d = (SCREEN.height * view.height) / (2 * Math.tan(vf / 2) * screenSize(view).height);
      goalPos.copy(goalLook).addScaledVector(tmp, d);
    } else {
      node.localToWorld(goalLook.set(0, 1.25, 0));
      tmp.set(0, 0, 1).applyQuaternion(node.quaternion);
      goalPos.copy(goalLook).addScaledVector(tmp, 0.6);
    }
    goalQuat.setFromRotationMatrix(matrix.lookAt(goalPos, goalLook, upOf(i)));
  }

  const leave = (route: string, h: Handoff) => {
    outgoing = { route, h, sent: false };
    grabber.release();
  };

  function walk(dt: number) {
    busy = !!landing || riding || !!outgoing || paused;
    if (busy) character.input = { x: 0, z: 0, run: false, jump: false };
    else controls.read(character.input);
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    grabber.aim(character.eye(1), aimDir());
    physics.step(dt);
    const feet = character.feet;
    const dock = freight.update(dt, feet);
    freightLock.frame(dt);
    launchLock?.frame(dt);
    if (dock.boarding && !busy) {
      grabber.release();
      freight.board(camera.position);
      character.teleport(freight.seat(), UP);
      character.body.velocity.set(0, 0, 0);
      character.fly(true);
      riding = true;
      sound.whoosh(true);
    }
    if (riding && !freight.riding && !dock.leaving) {
      character.fly(false);
      riding = false;
    }
    if (dock.leaving && !outgoing) leave("/vault", freight.handoff(camera.getWorldDirection(tmp), dock.leaving));
    if (doorIndex >= 0) {
      const local = nodes[doorIndex].worldToLocal(tmp.copy(feet));
      const side = local.z > 0 ? 1 : -1;
      if (side < 0 && doorSide > 0 && Math.abs(local.x) < 0.5 && Math.abs(local.z) < 0.6 && !outgoing) {
        if (launchOpen()) launch();
        else refuseDoor();
      }
      doorSide = side;
    }
    if (token) {
      token.age += dt;
      if (token.age > TOKEN_LIFE) {
        physics.remove(token.body);
        scene.remove(token.mesh);
        disposeTree(token.mesh);
        token = null;
      }
    }
  }

  function update(dt: number) {
    time += dt;
    if (clawing) {
      character.input = { x: 0, z: 0, run: false, jump: false };
      physics.step(dt);
      physics.sync();
      clawing.t = Math.min(1, clawing.t + dt / (clawing.dir > 0 ? ENTER_SECONDS * 0.7 : LEAVE_SECONDS));
      claw.view(goalPos, goalLook);
      goalQuat.setFromRotationMatrix(matrix.lookAt(goalPos, goalLook, UP));
      const k = easeInOut(clawing.dir > 0 ? clawing.t : 1 - clawing.t);
      camera.position.lerpVectors(restPos, goalPos, k);
      camera.quaternion.slerpQuaternions(restQuat, goalQuat, k);
      camera.fov = THREE.MathUtils.lerp(FOV, CLAW_FOV, k);
      camera.updateProjectionMatrix();
      if (clawing.dir < 0 && clawing.t >= 1) {
        clawing = null;
        binding.suspend(false);
        touch.show(true);
      }
    } else if (dolly.mode === "rest") {
      walk(dt);
      physics.sync();
      character.place(camera, look.pitch, physics.alpha, dt, { fov: FOV, reduced: o.calm });
      freight.camera(camera, here.copy(camera.position));
      if (landing) {
        landing.t += dt;
        fly(landing, camera.position);
        camera.up.copy(character.up);
        camera.lookAt(DISC_TOP);
        camera.updateMatrixWorld();
        if (landing.t >= landing.seconds) {
          landing = null;
          toward(DISC_TOP);
          binding.suspend(false);
          touch.show(true);
        }
      }
    } else {
      physics.sync();
      if (dolly.mode === "in" || dolly.mode === "out") {
        dolly.t = Math.min(1, dolly.t + dt / (dolly.mode === "in" ? ENTER_SECONDS : LEAVE_SECONDS));
        screenPose(dolly.station);
        const k = easeInOut(dolly.mode === "in" ? dolly.t : 1 - dolly.t);
        pos.lerpVectors(fromPos, goalPos, k);
        quat.slerpQuaternions(fromQuat, goalQuat, k);
        camera.position.copy(pos);
        camera.quaternion.copy(quat);
        if (dolly.t >= 1) {
          if (dolly.mode === "in") {
            dolly = { mode: "held", station: dolly.station };
            resolveEnter?.();
            resolveEnter = null;
          } else {
            dolly = { mode: "rest" };
            binding.suspend(false);
          }
        }
      } else {
        screenPose(dolly.station);
        camera.position.copy(goalPos);
        camera.quaternion.copy(goalQuat);
      }
    }
    camera.updateMatrixWorld();
    interact.update();
    const id = interact.hovered?.id ?? "";
    const hit = dolly.mode === "rest" ? nodes.findIndex((_, i) => stationKey(o.stations[i]) === id || id.startsWith(`${stationKey(o.stations[i])}:`) || (o.stations[i].kind === "board" && id === "reset")) : -1;
    pocket.at(PLACE.cabinet, hit >= 0 && o.stations[hit].kind === "game");
    pocket.at(PLACE.claw, claw.near(character.feet) && id.startsWith("claw"));
    rocking.update(dt);
    claw.update(dt);
    const prize = claw.landed();
    if (prize && clawing && clawing.dir > 0) leaveClaw(prize);
    if (claw.tries !== tries) o.onTries((tries = claw.tries));
    board?.group.scale.setScalar(1 + 0.03 * Math.max(0, 1 - (time - tapped) / 0.3));
    if (hit !== hovered) {
      if (hit >= 0 && !o.calm) bounce[hit].v += 1.6;
      if (hit >= 0 && o.stations[hit].kind !== "board") sound.tick();
      hovered = hit;
    }
    o.canvas.dataset.hover = id;

    if (!o.calm) {
      nodes.forEach((node, i) => {
        const b = stepSpring(bounce[i], 0, 170, 9, dt).x * 0.06;
        node.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5);
        mirrored.get(i)?.scale.copy(node.scale);
      });
      dust.rotation.y = time * 0.02;
      dust.position.y = Math.sin(time * 0.3) * 0.1;
    }
    const entering = dolly.mode === "in" ? dolly : null;
    coin.visible = !!entering && entering.t < 0.32 && o.stations[entering.station].kind === "game";
    if (entering && coin.visible) {
      const u = entering.t / 0.32;
      coin.position.lerpVectors(coinFrom, coinTo, u);
      coin.position.y += Math.sin(u * Math.PI) * 0.35;
      coin.rotation.set(Math.PI / 2, look.yaw, u * 14);
    }
    if (token) token.mesh.rotation.y += dt * 6;

    const near = dolly.mode === "rest" ? -1 : dolly.station;
    tickBulbs(time);
    for (const [i, cab] of cabinets) {
      focusLevel[i] += ((i === hovered ? 1 : 0) - focusLevel[i]) * (1 - Math.exp(-dt * 6));
      if (bootAt >= 0 && time >= bootAt) cab.glitch(time + KILL_SCREEN_SECONDS + i * 0.4);
      cab.animate(time, focusLevel[i], i === near ? 1 : 0);
    }
    drawScreens(entering);
    if (bootAt >= 0 && time >= bootAt) {
      bootAt = -1;
      sound.buzz();
    }
    door?.update(time, o.calm ? 2 : 20, edgeOpen("berry-launch", "arcade"));
    sky.update(time);
    planetBody.update(time, o.calm);
    sign.material.opacity = o.calm ? 1 : time < 1.7 ? (time < 0.5 ? 0 : Math.sin(time * 47) > 0.2 ? 1 : 0.15) : 0.92 + 0.08 * Math.sin(time * 9);
  }

  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const screenAt = new Map([...cabinets].map(([i, cab]) => [i, cab.screen.getWorldPosition(new THREE.Vector3())]));
  const due: number[] = [];
  const pending = new Set<number>();
  function drawScreens(entering: { station: number; t: number } | null) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const i of pending) {
      const at = screenAt.get(i)!;
      if (dolly.mode !== "rest" || at.distanceToSquared(camera.position) > UNVEIL_RANGE ** 2 || !frustum.containsPoint(at)) continue;
      pending.delete(i);
      cabinets.get(i)!.unveil(time, o.calm);
      sound.chime();
      o.onUnveil((o.stations[i] as Extract<Station, { kind: "game" }>).game.meta.id);
      paintScores();
    }
    const rate = o.calm ? ATTRACT.calm : ATTRACT.fps;
    due.length = 0;
    for (const [i, cab] of cabinets) {
      const forced = entering?.station === i;
      if ((mounted?.station === i && !forced) || cab.dark) continue;
      const at = screenAt.get(i)!;
      if (!forced && (at.distanceToSquared(camera.position) > ATTRACT.range ** 2 || !frustum.containsPoint(at))) continue;
      if (forced || time - cab.drawnAt >= 1 / (i === hovered ? rate : rate / 2)) due.push(i);
    }
    due.sort((a, b) => (entering?.station === b ? 1 : 0) - (entering?.station === a ? 1 : 0) || cabinets.get(a)!.drawnAt - cabinets.get(b)!.drawnAt);
    for (const i of due.slice(0, ATTRACT.budget)) {
      const station = o.stations[i];
      const best = station.kind === "game" ? scores[station.game.meta.id] : null;
      const mode = entering?.station === i ? "enter" : i === hovered ? "focus" : "idle";
      cabinets.get(i)!.draw(time, mode, best, entering?.station === i ? entering.t : 0);
    }
    screenDraws += Math.min(due.length, ATTRACT.budget);
  }
  let screenDraws = 0;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (last && dolly.mode === "held" && mounted && (covered || now - last < 1000 / HELD_FPS)) return;
    const dt = Math.min(0.25, (now - (last || now)) / 1000);
    last = now;
    update(dt);
    hand.update(dt);
    renderer.render(scene, camera);
    trackScreen();
    if (outgoing && !outgoing.sent) {
      outgoing.sent = true;
      o.handoff(outgoing.route, outgoing.h);
    }
    if (++frames === 1) o.rendered();
    if (frames % 10 === 1) o.canvas.dataset.frames = String(frames);
    o.canvas.dataset.phase = landing ? "land" : riding ? "ride" : "walk";
  };

  const run = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    fit(renderer, camera, o.canvas.parentElement!, FOV);
    sizeScreen();
    update(0);
    renderer.render(scene, camera);
    trackScreen();
  };

  const restPos = new THREE.Vector3();
  const restQuat = new THREE.Quaternion();
  const held = new Set<string>();
  const STEER: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  const steerNow = () => {
    let x = 0;
    let z = 0;
    for (const code of held) {
      x += STEER[code][0];
      z += STEER[code][1];
    }
    claw.steer(Math.sign(x), Math.sign(z));
  };
  function enterClaw() {
    if (clawing || dolly.mode !== "rest") return;
    grabber.release();
    binding.suspend(true);
    controls.clear();
    touch.show(false);
    restPos.copy(camera.position);
    restQuat.copy(camera.quaternion);
    enteredAt = performance.now();
    clawing = { t: o.calm ? 1 : 0, dir: 1 };
    claw.viewing(true);
    const jug = jugs.part("jug-stool")!;
    jug.visible = jug.getWorldPosition(tmp).distanceTo(claw.center) > 1.6;
    hand.suspend(true);
    sound.whoosh(true);
    o.onClaw(true);
  }
  function leaveClaw(prize?: THREE.Vector3) {
    if (!clawing || clawing.dir < 0) return;
    if (prize) {
      lookToward(prize);
      character.yaw = look.yaw;
      character.view(look.pitch, restQuat);
    }
    held.clear();
    steerNow();
    claw.aimAt(null);
    clawing = { t: o.calm ? 1 : 0, dir: -1 };
    claw.viewing(false);
    jugs.part("jug-stool")!.visible = true;
    hand.suspend(false);
    sound.whoosh(false);
    o.onClaw(false);
  }
  const playfield = new THREE.Plane();
  const pointerAt = new THREE.Vector3();
  let downAt: { x: number; y: number } | null = null;
  let enteredAt = 0;
  const aimFrom = (e: PointerEvent) => {
    const rect = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    aimRay.setFromCamera(ndc, camera);
    playfield.set(UP, -claw.floor());
    return aimRay.ray.intersectPlane(playfield, pointerAt);
  };
  const onClawKey = (e: KeyboardEvent) => {
    if (!clawing || clawing.dir < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    const down = e.type === "keydown";
    if (e.code === "Escape" && down) leaveClaw();
    else if (e.code in STEER) {
      if (down) held.add(e.code);
      else held.delete(e.code);
      steerNow();
    } else if (down && !e.repeat && (e.code === "Space" || e.code === "Enter" || e.code === "KeyZ")) claw.drop();
    else return;
    e.preventDefault();
  };
  const onClawMove = (e: PointerEvent) => {
    if (!clawing || clawing.dir < 0 || held.size) return;
    if (e.pointerType !== "mouse" && !downAt) return;
    claw.aimAt(aimFrom(e));
  };
  const onClawDown = (e: PointerEvent) => {
    if (!clawing || clawing.dir < 0 || performance.now() - enteredAt < 250) return;
    downAt = { x: e.clientX, y: e.clientY };
    if (e.pointerType !== "mouse") claw.aimAt(aimFrom(e));
  };
  const onClawUp = (e: PointerEvent) => {
    if (!clawing || clawing.dir < 0 || !downAt) return;
    const tap = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 12;
    downAt = null;
    if (tap) claw.drop();
  };
  window.addEventListener("keydown", onClawKey);
  window.addEventListener("keyup", onClawKey);
  o.canvas.addEventListener("pointermove", onClawMove);
  o.canvas.addEventListener("pointerdown", onClawDown);
  o.canvas.addEventListener("pointerup", onClawUp);

  const onVisibility = () => run();
  let covered = false;
  let paused = false;
  let unhold: (() => void) | null = null;

  const ro = new ResizeObserver(resize);
  ro.observe(o.canvas.parentElement!);
  document.addEventListener("visibilitychange", onVisibility);
  binding.suspend(o.inside >= 0 || !!landing);
  if (landing) touch.show(false);
  resize();
  run();

  const probe = {
    stand(key: string, distance: number, side = 0) {
      const i = o.stations.findIndex((s) => stationKey(s) === key);
      if (i >= 0) standBefore(i, distance, side);
    },
    face(key: string) {
      const i = o.stations.findIndex((s) => stationKey(s) === key);
      if (i >= 0) face(i);
    },
    walk(x: number, z: number) {
      character.teleport(new THREE.Vector3(x, 0, z), UP);
    },
    goto(x: number, y: number, z: number, yaw: number, pitch: number) {
      character.teleport(new THREE.Vector3(x, y, z), UP);
      character.body.velocity.set(0, 0, 0);
      look.set(yaw, pitch);
    },
    feet() {
      return character.feet.toArray();
    },
    press(code: string, down: boolean) {
      controls.press(code, down);
    },
    thrown() {
      return thrown;
    },
    partAt(part: string) {
      const o = claw.part(part) ?? rocking.part(part) ?? jugs.part(part);
      return o ? new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).toArray() : null;
    },
    aim(part: string) {
      const lock = part === freightLock.target ? freightLock.padlock.hit : part === launchLock?.target ? launchLock.padlock.hit : undefined;
      const at = new THREE.Box3().setFromObject((lock ?? claw.part(part) ?? rocking.part(part) ?? jugs.part(part))!).getCenter(new THREE.Vector3());
      const d = at.sub(camera.position);
      look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
    },
    dock() {
      return { ...freight.probe(), seat: freight.seat().toArray() };
    },
    standDock(distance: number) {
      const { origin, forward } = freight.frame;
      character.teleport(new THREE.Vector3(...origin).addScaledVector(new THREE.Vector3(...forward), distance), UP);
      toward(freight.seat().setY(1.2));
    },
    standFoot: toFoot,
    measure(count: number) {
      const gl = renderer.getContext();
      const before = screenDraws;
      let total = 0;
      for (let k = 0; k < count; k++) {
        const t0 = performance.now();
        update(1 / 60);
        hand.update(1 / 60);
        renderer.render(scene, camera);
        gl.finish();
        total += performance.now() - t0;
      }
      return { ms: total / count, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, screens: (screenDraws - before) / count, cabinets: cabinets.size };
    },
    screenOf(x: number, y: number, z: number) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const rect = o.canvas.getBoundingClientRect();
      return [rect.left + ((v.x + 1) / 2) * rect.width, rect.top + ((1 - v.y) / 2) * rect.height];
    },
    places() {
      return o.stations.map((s) => ({ key: stationKey(s), zone: s.place.zone, at: s.place.at }));
    },
    bearing(x: number, y: number, z: number) {
      const d = new THREE.Vector3(x, y, z).sub(character.eye(1));
      const right = new THREE.Vector3().crossVectors(character.forward, character.up);
      const f = d.dot(character.forward);
      const r = d.dot(right);
      const g = new THREE.Vector3(x, y, z).sub(character.feet);
      const reach = Math.hypot(g.dot(character.forward), g.dot(right));
      const roll = Math.asin(THREE.MathUtils.clamp(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).dot(character.up), -1, 1));
      return { yaw: Math.atan2(-r, f), pitch: Math.atan2(d.dot(character.up), Math.hypot(f, r)), look: [look.yaw, look.pitch], distance: d.length(), reach, feet: character.feet.toArray(), up: character.up.toArray(), roll };
    },
    screen() {
      return mounted && { width: mounted.width, height: mounted.height, transform: mounted.matrix, station: stationKey(o.stations[mounted.station]) };
    },
    veils() {
      return [...cabinets].filter(([, c]) => c.veiled).map(([i]) => stationKey(o.stations[i]));
    },
    lookState: () => ({ mode: look.mode, locked: look.locked, locking: look.locking, paused: look.paused, dolly: dolly.mode, held: paused, covered }),
    oddities() {
      return { claw: claw.probe(), ...rocking.probe(), jugs: jugs.probe(), glitching: [...cabinets.values()].some((c) => c.glitching(time)) };
    },
  };

  return {
    probe,
    enter(i: number) {
      binding.suspend(true);
      controls.clear();
      fromPos.copy(camera.position);
      fromQuat.copy(camera.quaternion);
      nodes[i].localToWorld(coinTo.set(0, 0.58, 0.34));
      coinFrom.copy(camera.position).addScaledVector(camera.getWorldDirection(tmp), 0.8);
      coinFrom.y -= 0.45;
      dolly = o.calm ? { mode: "held", station: i } : { mode: "in", station: i, t: 0 };
      sound.coin();
      sound.whoosh(true);
      return new Promise<void>((resolve) => {
        if (o.calm) resolve();
        else resolveEnter = resolve;
      });
    },
    inside(i: number) {
      binding.suspend(true);
      standBefore(i, 1.4);
      dolly = { mode: "held", station: i };
    },
    leaveClaw,
    get clawing() {
      return !!clawing;
    },
    leave() {
      resolveEnter = null;
      if (dolly.mode === "rest") return;
      const station = dolly.station;
      sound.whoosh(false);
      character.place(camera, look.pitch, 1, 0, { fov: FOV, reduced: true });
      screenPose(station);
      fromPos.copy(camera.position);
      fromQuat.copy(camera.quaternion);
      if (o.calm) {
        dolly = { mode: "rest" };
        binding.suspend(false);
      } else dolly = { mode: "out", station, t: 0 };
    },
    coin() {
      sound.chime();
      const i = o.stations.findIndex((s) => s.kind === "board");
      if (i < 0 || o.calm || token) return;
      const node = nodes[i];
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.045, 0.015, 8, 20),
        new THREE.MeshLambertMaterial({ color: "#ffcf3f", emissive: "#6b4a00", flatShading: true }),
      );
      const body = physics.add({ shape: sphere(0.06), position: node.localToWorld(new THREE.Vector3(0, 0.94, 0.25)), mass: 0.05, restitution: 0.4, friction: 0.5 });
      body.velocity.set(1.6, 3.6, -4.2).applyQuaternion(node.quaternion);
      physics.bind(body, mesh);
      scene.add(mesh);
      token = { body, mesh, age: 0 };
      thrown++;
    },
    screen(el: HTMLElement | null, station = -1, fill = false) {
      mounted = el && station >= 0 ? { el, station, fill, width: 0, height: 0, matrix: "-" } : null;
      if (!mounted) return;
      el.style.transformOrigin = "0 0";
      sizeScreen();
      trackScreen();
    },
    hold(on: boolean) {
      paused = on;
      binding.suspend(on);
      controls.clear();
      touch.show(!on);
    },
    cover(on: boolean) {
      covered = on;
      trackScreen();
    },
    playing(on: boolean, hold: boolean) {
      if (on) grabber.release();
      touch.show(!on && !landing);
      hand.suspend(on);
      if (hold && !unhold) unhold = holdAudio();
      else if (!hold && unhold) {
        unhold();
        unhold = null;
      }
      if (on) {
        pocket.at(PLACE.cabinet, false);
        pocket.at(PLACE.claw, false);
      }
    },
    unveil(id: string) {
      const i = o.stations.findIndex((s) => s.kind === "game" && s.game.meta.id === id);
      if (i >= 0 && cabinets.get(i)!.veiled) pending.add(i);
    },
    setShowcase(id: string, showcase: ArcadeShowcase | undefined) {
      for (const [i, cab] of cabinets) {
        const station = o.stations[i];
        if (station.kind === "game" && station.game.meta.id === id) cab.setShowcase(showcase);
      }
    },
    setScore(id: string, best: number | null, date: string | null) {
      scores[id] = best;
      dates[id] = date;
      paintScores();
    },
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      unhold?.();
      freightLock.dispose();
      launchLock?.dispose();
      offs.forEach((off) => off());
      offBoot();
      pocket.at(PLACE.cabinet, false);
      pocket.at(PLACE.claw, false);
      jugs.dispose();
      rocking.dispose();
      claw.dispose();
      freight.dispose();
      window.removeEventListener("keydown", onDrop);
      window.removeEventListener("keydown", onClawKey);
      window.removeEventListener("keyup", onClawKey);
      o.canvas.removeEventListener("pointermove", onClawMove);
      o.canvas.removeEventListener("pointerdown", onClawDown);
      o.canvas.removeEventListener("pointerup", onClawUp);
      interact.dispose();
      hand.dispose();
      binding.dispose();
      touch.dispose();
      character.dispose();
      physics.clear();
      sound.dispose();
      disposeTree(scene);
      kit.glow.dispose();
      kit.dot.dispose();
      disposeShared();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
