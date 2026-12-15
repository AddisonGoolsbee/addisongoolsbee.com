import { Mesh, Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { createEffect, createRoot, on } from "solid-js";
import { createWorldAudio } from "../../../engine/audio";
import type { Source } from "../../../engine/interact";
import { absolute, frameOf, type EdgeId, type Pose } from "../../../engine/portals";
import { CharacterController, Grabber, World, sphere, zone, type Body } from "../../../engine/physics3d";
import { createJug, onSoak } from "../../../engine/props/jug";
import type { Cold, Entry, Place, PlaceContext } from "../../../engine/realm";
import { disposeTree, hash, rock, toon, withOutline } from "../../../engine/style";
import { part } from "../../../engine/style/shapes";
import { countHighFive, highFivePress } from "../../../secrets/spots/highfives";
import { CROSS_PAST, HOUSE_DOOR, outBack, outOfHouse } from "../door";
import { moved } from "../live";
import { createCalm, surface } from "./calm";
import { chimeAt, createChimes } from "./chimes";
import { createEmpty } from "./empty";
import { createEvidence } from "./evidence";
import { growGarden } from "./garden";
import { CAIRN, JUG_AT, POND, SPAWN } from "./layout";
import { createNeighbor } from "./neighbor";
import { growRoom } from "./room";
import { createHouseSound } from "./sound";
import { mix } from "./tint";
import { createPond } from "./water";


interface Hud {
  root: HTMLElement;
}

export interface HouseState {
  level: number;
  claps: number;
  ripples: number;
  fallen: number;
  photos: number;
  swing: number;
  water: number;
}

declare global {
  interface Window {
    __house?: {
      clap(): void;
      stand(x: number, y: number, z: number): void;
      face(x: number, y: number, z: number): void;
      feet(): [number, number, number];
      state(): HouseState;
      screen(x: number, y: number, z: number): { x: number; y: number; visible: boolean };
    };
  }
}

export function* buildHouse(ctx: PlaceContext, _cold: Cold | null): Generator<unknown, Place> {
  const { camera, look, controls, reduced } = ctx;
  const empty = moved();
  const scene = new Scene();
  const world = new World({ gravity: [zone.plane(new Vector3(0, -9.8, 0))] });
  const calm = createCalm();
  const audio = createWorldAudio();
  ctx.own(() => audio.dispose());
  const sound = createHouseSound(audio);
  ctx.own(() => sound.dispose());
  let time = 0;
  let hud: Hud | null = null;

  const room = yield* growRoom(world, empty ? "empty" : "home");
  scene.add(room.group);
  yield;
  const pond = createPond(calm, { onDrip: (p) => sound.drip(p), reduced, still: empty });
  scene.add(pond.group);
  yield;
  const garden = yield* growGarden(world, calm, { onLeafLand: (p, water) => water && calm.ripple(p.x, p.z, time, 0.006), bare: empty });
  scene.add(garden.group);
  yield;
  const chimePos = chimeAt();
  const chimes = empty ? null : createChimes({ onRing: (f, g) => sound.chime(f, g, chimePos) });
  const neighbor = empty ? null : createNeighbor(world);
  if (chimes && neighbor) scene.add(chimes.group, neighbor.group);
  yield;
  const evidence = empty ? null : createEvidence();
  scene.add(evidence ? evidence.group : createEmpty());
  yield;

  const character = new CharacterController(world, { position: SPAWN.clone(), forward: new Vector3(0, 0, -1), speed: 2.8, shadow: scene });
  const grabber = new Grabber(world, character.body);
  const jug = createJug(world, scene, { position: JUG_AT.clone(), fill: 0.85, capped: true, name: "house-jug", sleeping: true });
  const offSoak = onSoak(world, scene, (p) => {
    if (Math.hypot(p.x - POND.x, p.z - POND.z) > POND.radius) return false;
    calm.ripple(p.x, p.z, time, 0.01);
    return true;
  });

  const pebbleMat = toon("#ffffff", { vertexColors: true });
  const pebbles = [0, 1, 2].map((i) => {
    const r = 0.055 + 0.01 * i;
    const mesh = withOutline(new Mesh(part(rock(r, 120 + i, 1, 0.2, 0.7), mix("moonlit-lo", "dusk", 0.3 + 0.15 * i), { jitter: 0.08 }), pebbleMat));
    scene.add(mesh);
    const a = 2.2 + i * 0.7;
    const body = world.add({ shape: sphere(r * 0.8), position: new Vector3(CAIRN.x + Math.cos(a) * 0.85, 0.1, CAIRN.z + Math.sin(a) * 0.85), mass: 0.35, name: `pebble-${i}` });
    world.bind(body, mesh);
    return { body, mesh };
  });
  const loose: { body: Body; size: number; y: number }[] = [{ body: jug.body, size: 1, y: 0 }, ...pebbles.map((p) => ({ body: p.body, size: 0.3, y: 0 }))];
  yield;

  const ray = new Raycaster();
  const ndc = new Vector2();
  const aimDir = (out = new Vector3()) => {
    ndc.set(look.centered ? 0 : look.aim.x, look.centered ? 0 : look.aim.y);
    ray.setFromCamera(ndc, camera);
    return out.copy(ray.ray.direction);
  };
  const grab = (body: Body, object: Object3D) => {
    aimDir();
    const hit = ray.intersectObject(object, true)[0];
    grabber.grab(body, hit ? hit.point : body.position.clone(), camera.position);
  };

  const headAt = new Vector3();
  const head = () => neighbor!.head.getWorldPosition(headAt);
  let swing = 0;
  let swingVel = 0;

  const disturb = () => {
    if (!chimes || !neighbor) return;
    const now = time;
    const a = hash(now, 1, 5) * Math.PI * 2;
    const r = Math.sqrt(hash(now, 2, 5)) * POND.radius * 0.6;
    calm.clap(now, POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r);
    chimes.kick(now, 0.45 + 0.55 * calm.level);
    garden.disturb(now);
    neighbor.flinch(now);
    sound.tsk(now, head());
    sound.rattle(head());
    swingVel += 0.12 * (hash(now, 3, 5) > 0.5 ? 1 : -1);
  };
  const offClaps = createRoot((dispose) => {
    createEffect(on(highFivePress, () => ctx.current() && disturb(), { defer: true }));
    return dispose;
  });
  ctx.own(offClaps);

  if (chimes && neighbor) {
    ctx.register({ id: "house-chimes", object: chimes.pick, label: "Wind chimes", act: () => chimes.kick(time, 0.5) });
    ctx.register({
      id: "house-neighbor",
      object: neighbor.group,
      act: () => {
        neighbor.shush(time);
        sound.shh(head());
      },
    });
  }
  ctx.register({ id: "house-jug", label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => grab(jug.body, jug.object) });
  for (const p of pebbles) ctx.register({ id: p.body.name ?? "pebble", label: "Pebble", object: p.mesh, enabled: () => !p.body.held, act: () => grab(p.body, p.mesh) });

  const eye = new Vector3();
  const dir = new Vector3();
  let wadeT = 0;
  let wading = false;

  const animate = (dt: number, viewer: Vector3) => {
    calm.step(dt, time);
    swingVel += (-4.8 * swing - 0.35 * swingVel) * Math.min(dt, 1 / 30);
    swing += swingVel * Math.min(dt, 1 / 30);
    room.lantern.rotation.set(swing * 0.5, 0, swing);
    pond.frame(time, room.lamp);
    garden.frame(time, dt);
    chimes?.frame(time, dt, calm.level);
    neighbor?.frame(time, dt, viewer, calm.level);
    evidence?.frame(time, dt, calm.level, calm.claps);
    if (!empty) sound.frame(time, calm.level);
  };

  const status = () => {
    const d = hud?.root.dataset;
    if (!d) return;
    d.house = empty ? "empty" : "1";
    d.agitation = calm.level.toFixed(2);
    d.claps = String(calm.claps);
    d.ripples = String(calm.ripples.length);
    d.fallen = String(garden.fallen);
    d.photos = String(evidence?.photos ?? 0);
    d.calm = calm.calm ? "1" : "0";
  };

  const splashes = (dt: number) => {
    for (const l of loose) {
      const p = l.body.position;
      const inside = Math.hypot(p.x - POND.x, p.z - POND.z) < POND.radius;
      if (inside && l.y > POND.water && p.y <= POND.water) {
        const speed = Math.min(6, Math.abs(l.body.velocity.y));
        calm.ripple(p.x, p.z, time, Math.min(0.08, 0.012 + speed * 0.012 * l.size));
        sound.plop(p, l.size);
      }
      l.y = p.y;
    }
    const f = character.feet;
    const inPond = Math.hypot(f.x - POND.x, f.z - POND.z) < POND.radius - 0.1 && f.y < POND.rim;
    if (inPond && !wading && neighbor) {
      neighbor.shush(time);
      sound.shh(head());
    }
    wading = inPond;
    wadeT -= dt;
    if (inPond && Math.hypot(character.body.velocity.x, character.body.velocity.z) > 0.3 && wadeT <= 0) {
      wadeT = 0.45;
      calm.ripple(f.x, f.z, time, 0.022);
    }
  };

  const pose = (): Pose => ({ position: character.feet.toArray(), look: camera.getWorldDirection(dir).toArray(), velocity: character.body.velocity.toArray() });

  const probe: NonNullable<Window["__house"]> = {
    clap: () => void countHighFive(),
    stand: (x, y, z) => {
      grabber.release();
      character.teleport(new Vector3(x, y, z));
      character.body.velocity.set(0, 0, 0);
    },
    face: (x, y, z) => {
      const d = new Vector3(x, y, z).sub(character.eye(1));
      look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
    },
    feet: () => character.feet.toArray() as [number, number, number],
    state: () => ({
      level: calm.level,
      claps: calm.claps,
      ripples: calm.ripples.length,
      fallen: garden.fallen,
      photos: evidence?.photos ?? 0,
      swing: chimes?.swing ?? 0,
      water: Math.abs(surface(calm.ripples, POND.x, POND.z, time, calm.level)),
    }),
    screen: (x, y, z) => {
      const v = new Vector3(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, visible: v.z < 1 };
    },
  };

  const enter = (entry: Entry) => {
    look.pitchRange = [-1.45, 1.45];
    if (entry.kind === "cross") {
      const p = absolute(frameOf(entry.h.edge as EdgeId, ctx.id), entry.h);
      character.teleport(new Vector3(...p.position));
      character.body.velocity.set(...p.velocity);
      look.set(Math.atan2(-p.look[0], -p.look[2]), Math.asin(Math.max(-1, Math.min(1, p.look[1]))));
    } else {
      character.teleport(SPAWN.clone());
      character.body.velocity.set(0, 0, 0);
      look.set(0, -0.08);
    }
    audio.listen(() => ({ pos: camera.position, right: dir.set(1, 0, 0).applyQuaternion(camera.quaternion) }));
    sound.set(true);
    if (import.meta.env.DEV) window.__house = probe;
  };

  yield;
  return {
    scene,
    clear: "#05070f",
    feet: () => character.feet,
    enter,
    leave() {
      grabber.release();
      sound.set(false);
      if (import.meta.env.DEV && window.__house === probe) delete window.__house;
    },
    frame(dt) {
      time += dt;
      const c = character;
      controls.read(c.input);
      c.yaw = look.yaw;
      c.pitch = look.pitch;
      grabber.aim(c.eye(1, eye), aimDir());
      world.step(dt);
      world.sync();
      const feet = c.feet;
      if (outOfHouse(feet, c.body.velocity)) {
        if (ctx.cross("neighbor-door", pose())) return;
        c.teleport(feet.setZ(HOUSE_DOOR.plane + CROSS_PAST));
        c.body.velocity.set(0, 0, 0);
      }
      if (empty && outBack(feet, c.body.velocity)) {
        if (ctx.cross("neighbor-move", pose())) return;
        c.teleport(feet.setZ(-HOUSE_DOOR.plane - CROSS_PAST));
        c.body.velocity.set(0, 0, 0);
      }
      c.place(camera, look.pitch, world.alpha, dt, { reduced });
      splashes(dt);
      animate(dt, camera.position);
      status();
    },
    idle(dt) {
      time += dt;
      animate(dt, camera.position);
    },
    intercept(source: Source) {
      if (!grabber.held) return false;
      if (source === "key") {
        if (!grabber.place()) grabber.release();
        return true;
      }
      grabber.throw(aimDir(), character.up);
      return true;
    },
    attach(h) {
      hud = h as Hud | null;
      status();
    },
    dispose() {
      offSoak();
      jug.dispose();
      character.dispose();
      world.clear();
      disposeTree(scene);
      if (import.meta.env.DEV && window.__house === probe) delete window.__house;
    },
  };
}
