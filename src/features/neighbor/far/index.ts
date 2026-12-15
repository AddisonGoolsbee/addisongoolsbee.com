import { Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { createEffect, createRoot, on } from "solid-js";
import { createWorldAudio } from "../../../engine/audio";
import type { Source } from "../../../engine/interact";
import { absolute, frameOf, type EdgeId, type Pose } from "../../../engine/portals";
import { CharacterController, Grabber, World, zone, type Body } from "../../../engine/physics3d";
import { createJug } from "../../../engine/props/jug";
import type { Cold, Entry, Place, PlaceContext } from "../../../engine/realm";
import { disposeTree, hash } from "../../../engine/style";
import { highFivePress } from "../../../secrets/spots/highfives";
import { createChat, type Chat } from "../chat";
import type { Line } from "../dialogue";
import { CROSS_PAST, intoCrate } from "../door";
import { createCalm } from "../house/calm";
import { chimeAt, createChimes, NOTES } from "../house/chimes";
import { POND } from "../house/layout";
import { createNeighbor } from "../house/neighbor";
import { growRoom, onInnerWall } from "../house/room";
import { createHouseSound } from "../house/sound";
import { createPond } from "../house/water";
import { blip } from "../voice";
import { createBubble } from "./bubble";
import { createFarGarden } from "./garden";
import { CRATE, FAR_NEIGHBOR, FAR_SPAWN, PHOTO_WALL, STAGE } from "./layout";
import { GREETING, TIRED } from "./lines";
import { buildCrate, buildSky, growGround } from "./planet";
import type { Act, ActBuild, FarHouse } from "./stage";

export type { Act, ActBuild, FarHouse } from "./stage";

const ACTS = import.meta.glob<{ act: ActBuild }>("./acts/*.ts", { eager: true });
const EDGE = "neighbor-move";
const GREET_AT = 4.5;

export interface FarState {
  level: number;
  claps: number;
  greeted: boolean;
  talking: boolean;
  line: number;
  text: string;
}

declare global {
  interface Window {
    __far?: {
      stand(x: number, y: number, z: number): void;
      face(x: number, y: number, z: number): void;
      feet(): [number, number, number];
      state(): FarState;
      skip(): void;
      neighbor(): [number, number, number];
      crate(): [number, number, number];
    };
  }
}

export function* buildFar(ctx: PlaceContext, _cold: Cold | null): Generator<unknown, Place> {
  const { camera, look, controls, reduced } = ctx;
  const scene = new Scene();
  const world = new World({ gravity: [zone.plane(new Vector3(0, -9.8, 0))] });
  const calm = createCalm();
  const audio = createWorldAudio();
  ctx.own(() => audio.dispose());
  const sound = createHouseSound(audio);
  ctx.own(() => sound.dispose());
  const bubble = createBubble();
  ctx.own(() => bubble.remove());
  let time = 0;
  let hud: HTMLElement | null = null;

  scene.add(buildSky());
  yield;
  scene.add(...(yield* growGround(world)));
  yield;
  scene.add(buildCrate(world));
  yield;
  const room = yield* growRoom(world, "half");
  scene.add(room.group);
  yield;
  const pond = createPond(calm, { onDrip: (p) => sound.drip(p), reduced });
  scene.add(pond.group);
  const garden = createFarGarden(world);
  scene.add(garden.group);
  yield;
  const chimePos = chimeAt();
  const chimes = createChimes({ onRing: (f, g) => sound.chime(f, g, chimePos) });
  scene.add(chimes.group);
  const neighbor = createNeighbor(world, { at: FAR_NEIGHBOR, earmuffs: true });
  scene.add(neighbor.group);
  yield;

  const character = new CharacterController(world, { position: FAR_SPAWN.clone(), forward: new Vector3(0, 0, -1), speed: 2.8, shadow: scene });
  const grabber = new Grabber(world, character.body);
  const jug = createJug(world, scene, { position: new Vector3(4.2, 0, -3.1), fill: 0.4, capped: true, name: "far-jug", sleeping: true });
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
  const head = () => neighbor.head.getWorldPosition(headAt);
  let listening = true;
  const disturb = () => {
    if (!listening) return;
    const now = time;
    const a = hash(now, 1, 5) * Math.PI * 2;
    const r = Math.sqrt(hash(now, 2, 5)) * POND.radius * 0.6;
    calm.clap(now, POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r);
    chimes.kick(now, 0.3 + 0.4 * calm.level);
    neighbor.flinch(now);
    sound.tsk(now, head());
    sound.rattle(head());
  };
  ctx.own(
    createRoot((dispose) => {
      createEffect(on(highFivePress, () => ctx.current() && disturb(), { defer: true }));
      return dispose;
    }),
  );

  let chat: Chat | null = null;
  let chatEnd: (() => void) | undefined;
  let greeted = false;
  let tired = 0;
  const say = (lines: Line[], end?: () => void) => {
    chatEnd?.();
    chatEnd = end;
    chat = createChat(lines, {
      blip: (ch, mood, loud) => blip(ch, mood, loud),
      act: () => {},
      end: () => {
        chat = null;
        const done = chatEnd;
        chatEnd = undefined;
        done?.();
      },
    });
  };

  const photo = onInnerWall("half", PHOTO_WALL.angle, PHOTO_WALL.off);
  const house: FarHouse = {
    ctx,
    scene,
    world,
    player: character,
    stage: { position: new Vector3(STAGE.x, 0, STAGE.z), front: STAGE.front.clone(), radius: STAGE.radius },
    wall: { position: new Vector3(photo.x, PHOTO_WALL.height, photo.z), normal: new Vector3(Math.sin(photo.yaw), 0, Math.cos(photo.yaw)) },
    ripple: (x, z, amp) => calm.ripple(x, z, time, amp),
    cues: {
      drip: (at) => {
        const p = at ?? pond.landing;
        calm.ripple(p.x, p.z, time, 0.012);
        sound.drip(p);
      },
      chime: (note, gain = 0.05) => chimes.strike(time, Math.max(0, Math.min(NOTES.length - 1, Math.round(note))), gain),
      rattle: (at) => sound.rattle(at ?? head()),
      shh: (at) => {
        neighbor.shush(time);
        sound.shh(at ?? head());
      },
    },
    neighbor,
    time: () => time,
    hud: () => hud,
    listen: (on) => {
      listening = on;
    },
    say,
    talking: () => !!chat,
  };

  const acts: Act[] = [];
  for (const m of Object.values(ACTS)) {
    const a = yield* m.act(house);
    if (a) acts.push(a);
  }

  ctx.register({ id: "far-chimes", object: chimes.pick, label: "Wind chimes", act: () => chimes.kick(time, 0.5) });
  ctx.register({
    id: "far-neighbor",
    object: neighbor.group,
    act: () => {
      if (acts.some((a) => a.talk?.())) return;
      if (chat) return chat.skip();
      say(TIRED[tired++ % TIRED.length]);
    },
  });
  ctx.register({ id: "far-jug", label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => grab(jug.body, jug.object) });

  const dir = new Vector3();
  const eye = new Vector3();
  const anchor = new Vector3();
  const pose = (): Pose => ({ position: character.feet.toArray(), look: camera.getWorldDirection(dir).toArray(), velocity: character.body.velocity.toArray() });

  const animate = (dt: number) => {
    calm.step(dt, time);
    pond.frame(time, room.lamp);
    garden.frame(time, calm.level);
    chimes.frame(time, dt, calm.level);
    neighbor.frame(time, dt, camera.position, calm.level);
    sound.frame(time, calm.level * 0.6);
  };

  const talk = (dt: number) => {
    const near = character.feet.distanceTo(neighbor.group.position) < GREET_AT;
    if (!greeted && near && !chat) {
      greeted = true;
      if (!acts.some((a) => a.greet?.())) say(GREETING);
    }
    if (!chat) return bubble.hide();
    chat.step(dt);
    if (!chat) return bubble.hide();
    if (character.feet.distanceTo(neighbor.group.position) > 9) {
      chat = null;
      return bubble.hide();
    }
    anchor.copy(head()).setY(anchor.y + 0.55).project(camera);
    const x = Math.min(innerWidth - 24, Math.max(24, ((anchor.x + 1) / 2) * innerWidth));
    const y = Math.min(innerHeight - 24, Math.max(110, ((1 - anchor.y) / 2) * innerHeight));
    bubble.show(x, y, chat.text, anchor.z < 1 && Math.abs(anchor.x) < 1.2 && Math.abs(anchor.y) < 1.2);
  };

  const status = () => {
    if (!hud) return;
    const d = hud.dataset;
    d.far = "1";
    d.agitation = calm.level.toFixed(2);
    d.claps = String(calm.claps);
    d.greeted = greeted ? "1" : "0";
    d.talk = chat ? String(chat.index) : "";
  };

  const probe: NonNullable<Window["__far"]> = {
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
    state: () => ({ level: calm.level, claps: calm.claps, greeted, talking: !!chat, line: chat?.index ?? -1, text: chat?.text ?? "" }),
    skip: () => chat?.skip(),
    neighbor: () => head().toArray() as [number, number, number],
    crate: () => [0, 1, CRATE.door],
  };

  const enter = (entry: Entry) => {
    look.pitchRange = [-1.45, 1.45];
    if (entry.kind === "cross") {
      const p = absolute(frameOf(entry.h.edge as EdgeId, ctx.id), entry.h);
      character.teleport(new Vector3(...p.position));
      character.body.velocity.set(...p.velocity);
      look.set(Math.atan2(-p.look[0], -p.look[2]), Math.asin(Math.max(-1, Math.min(1, p.look[1]))));
    } else {
      character.teleport(FAR_SPAWN.clone());
      character.body.velocity.set(0, 0, 0);
      look.set(0, 0.05);
    }
    audio.listen(() => ({ pos: camera.position, right: dir.set(1, 0, 0).applyQuaternion(camera.quaternion) }));
    sound.set(true);
    for (const a of acts) a.enter?.();
    if (import.meta.env.DEV) window.__far = probe;
  };

  yield;
  return {
    scene,
    clear: "#0a0e1f",
    feet: () => character.feet,
    enter,
    leave() {
      grabber.release();
      sound.set(false);
      chat = null;
      bubble.hide();
      for (const a of acts) a.leave?.();
      if (import.meta.env.DEV && window.__far === probe) delete window.__far;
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
      if (intoCrate(feet, c.body.velocity)) {
        if (ctx.cross(EDGE, pose())) return;
        c.teleport(feet.setZ(CRATE.door + CROSS_PAST));
        c.body.velocity.set(0, 0, 0);
      }
      c.place(camera, look.pitch, world.alpha, dt, { reduced });
      animate(dt);
      talk(dt);
      for (const a of acts) a.frame?.(dt);
      status();
    },
    idle(dt) {
      time += dt;
      animate(dt);
      for (const a of acts) a.idle?.(dt);
    },
    intercept(source: Source) {
      if (acts.some((a) => a.intercept?.(source))) return true;
      if (!grabber.held) return false;
      if (source === "key") {
        if (!grabber.place()) grabber.release();
        return true;
      }
      grabber.throw(aimDir(), character.up);
      return true;
    },
    attach(h) {
      hud = (h as { root: HTMLElement } | null)?.root ?? null;
      for (const a of acts) a.attach?.();
      status();
    },
    dispose() {
      for (const a of acts) a.dispose();
      jug.dispose();
      character.dispose();
      world.clear();
      disposeTree(scene);
      if (import.meta.env.DEV && window.__far === probe) delete window.__far;
    },
  };
}
