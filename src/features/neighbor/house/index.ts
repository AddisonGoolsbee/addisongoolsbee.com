import { Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { createEffect, createRoot, on } from "solid-js";
import { createWorldAudio } from "../../../engine/audio";
import type { Source } from "../../../engine/interact";
import { absolute, frameOf, type EdgeId, type Pose } from "../../../engine/portals";
import { CharacterController, Grabber, World, zone, type Body } from "../../../engine/physics3d";
import type { Cold, Entry, Place, PlaceContext } from "../../../engine/realm";
import { disposeTree, hash } from "../../../engine/style";
import { countHighFive, highFivePress, myHighFives, readHighFives } from "../../../secrets/spots/highfives";
import { createBubble } from "../bubble";
import { createChat, type Chat } from "../chat";
import { readMonth } from "../days";
import { AFTER, WELCOME, type Mood } from "../dialogue";
import { CROSS_PAST, HOUSE_DOOR, outBack, outOfHouse } from "../door";
import { moved, story, waiting, welcome } from "../live";
import { createVisit, heardAt, NEAR, outsideViewer, type Heard, type Viewer, type VisitState } from "../visit";
import { blip } from "../voice";
import { createCalm, surface } from "./calm";
import { chimeAt, createChimes } from "./chimes";
import { createEmpty } from "./empty";
import { createEvidence } from "./evidence";
import { growGarden } from "./garden";
import { DOORSTEP, NEIGHBOR, POND, SPAWN } from "./layout";
import { createNeighbor } from "./neighbor";
import { growProps } from "./props";
import { growRoom } from "./room";
import { createHouseSound } from "./sound";
import { createPond } from "./water";


interface Hud {
  root: HTMLElement;
}

const THUD = { fall: 1.4, glare: 3.2 };
const PICK_ASSIST = 0.12;

export interface HouseState {
  visit: VisitState | "after";
  line: number;
  heard: number;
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
      neighbor(): [number, number, number];
      skip(): void;
      props(): { name: string; at: [number, number, number]; held: boolean; sleeping: boolean }[];
      screen(x: number, y: number, z: number): { x: number; y: number; visible: boolean };
    };
  }
}

export function* buildHouse(ctx: PlaceContext, _cold: Cold | null): Generator<unknown, Place> {
  const { camera, look, controls, reduced } = ctx;
  readHighFives();
  const empty = moved();
  const scene = new Scene();
  const world = new World({ gravity: [zone.plane(new Vector3(0, -9.8, 0))] });
  const calm = createCalm();
  const audio = createWorldAudio();
  ctx.own(() => audio.dispose());
  const sound = createHouseSound(audio, { air: false });
  ctx.own(() => sound.dispose());
  let time = 0;
  let hud: Hud | null = null;

  const room = yield* growRoom(world, empty ? "empty" : "home");
  scene.add(room.group);
  yield;
  const pond = createPond(calm, { onDrip: (p) => sound.drip(p), reduced, still: empty, spout: false });
  scene.add(pond.group);
  yield;
  const garden = yield* growGarden(world, calm, { onLeafLand: (p, water) => water && calm.ripple(p.x, p.z, time, 0.006), bare: empty });
  scene.add(garden.group);
  yield;
  const chimePos = chimeAt();
  const chimes = empty ? null : createChimes({ onRing: (f, g) => sound.chime(f, g, chimePos) });
  const neighbor = empty ? null : createNeighbor(world, { at: story.facts().welcomed ? NEIGHBOR : DOORSTEP });
  if (chimes && neighbor) scene.add(chimes.group, neighbor.group);
  yield;
  const evidence = empty ? null : createEvidence();
  scene.add(evidence ? evidence.group : createEmpty());
  yield;

  const character = new CharacterController(world, { position: SPAWN.clone(), forward: new Vector3(0, 0, -1), speed: 2.8, shadow: scene });
  const grabber = new Grabber(world, character.body);
  const props = yield* growProps(world, scene, { belongings: !empty });
  const loose: { body: Body; size: number; y: number; fall: number }[] = props.map((p) => ({ body: p.body, size: p.size, y: p.body.position.y, fall: 0 }));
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

  const bubble = createBubble("house-talk");
  const above = new Vector3();
  const projected = new Vector3();
  const self: Viewer = {
    feet: new Vector3(),
    here: (p) => p,
    screen(p) {
      const v = projected.copy(p).project(camera);
      if (v.z >= 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return null;
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
    },
  };
  const viewer = () => (ctx.current() ? (self.feet.copy(character.feet), self) : outsideViewer());
  const distance = (v: Viewer | null) => (v && neighbor ? Math.hypot(v.feet.x - neighbor.group.position.x, v.feet.z - neighbor.group.position.z) : Infinity);
  let heard: Heard | null = null;
  const voice = (ch: string, mood: Mood, loud: boolean) => {
    if (heard) blip(ch, mood, loud, heard.voice(head().clone()));
  };
  const visit =
    neighbor && !story.facts().welcomed
      ? createVisit(WELCOME, {
          blip: voice,
          act() {},
          done() {
            welcome();
            neighbor.walk(NEIGHBOR);
          },
        })
      : null;
  const visiting = () => !!visit && visit.state !== "done" && waiting();
  const visitState = (): HouseState["visit"] => (visit && visit.state !== "done" ? visit.state : "after");
  let chatter: Chat | null = null;
  let said = 0;
  const talk = () => {
    if (!neighbor) return;
    if (visit && visit.state !== "done") return visiting() && visit.poke(distance(viewer()));
    if (chatter) return chatter.skip();
    chatter = createChat([AFTER[said++ % AFTER.length]], { blip: voice, act() {}, end: () => (chatter = null) });
  };
  const converse = (dt: number) => {
    if (!neighbor) return;
    const v = viewer();
    const d = distance(v);
    heard = heardAt(v, above.copy(head()).setY(headAt.y + 0.5));
    const run = heard ? dt : 0;
    let line = "";
    if (visiting()) {
      visit!.step(run, d);
      if (visit!.state === "talking") line = visit!.chat.text;
    }
    const c = chatter;
    if (c && d > NEAR.leave) chatter = null;
    else if (c) {
      c.step(run);
      line = c.text;
    }
    bubble.show(line && heard ? heard.at : null, line);
  };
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
  let loudToday = (readMonth().at(-1)?.claps ?? 0) > 0;
  const offClaps = createRoot((dispose) => {
    createEffect(on(highFivePress, () => ctx.current() && disturb(), { defer: true }));
    createEffect(
      on(
        myHighFives,
        () => {
          const loud = (readMonth().at(-1)?.claps ?? 0) > 0;
          if (loud !== loudToday) room.calendar?.();
          loudToday = loud;
        },
        { defer: true },
      ),
    );
    return dispose;
  });
  ctx.own(offClaps);

  if (chimes && neighbor) {
    ctx.register({ id: "house-chimes", object: chimes.pick, act: () => chimes.kick(time, 0.5) });
    ctx.register({ id: "house-neighbor", object: neighbor.group, act: () => talk() });
  }
  for (const p of props) ctx.register({ id: `house-${p.body.name}`, object: p.mesh, assist: PICK_ASSIST, enabled: () => !p.body.held, act: () => grab(p.body, p.mesh) });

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
    evidence?.frame(time, dt, calm.level, myHighFives());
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
    d.visit = visitState();
    d.heard = String(myHighFives());
  };

  const splashes = (dt: number) => {
    for (const l of loose) {
      const p = l.body.position;
      const vy = l.body.velocity.y;
      const inside = Math.hypot(p.x - POND.x, p.z - POND.z) < POND.radius;
      if (inside && l.y > POND.water && p.y <= POND.water) {
        const speed = Math.min(6, Math.abs(vy));
        calm.ripple(p.x, p.z, time, Math.min(0.08, 0.012 + speed * 0.012 * l.size));
        sound.plop(p, l.size);
        l.fall = 0;
      }
      l.fall = l.body.held ? 0 : Math.min(l.fall, vy);
      if (l.fall < -THUD.fall && vy > -0.3) {
        sound.thud(p, l.size, -l.fall);
        if (neighbor && -l.fall > THUD.glare) neighbor.shush(time);
        l.fall = 0;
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
      visit: visitState(),
      line: visit?.chat.index ?? -1,
      heard: myHighFives(),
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
    neighbor: () => (neighbor ? (head().toArray() as [number, number, number]) : [0, 0, 0]),
    skip: talk,
    props: () => props.map((p) => ({ name: p.body.name ?? "", at: p.body.position.toArray() as [number, number, number], held: !!p.body.held, sleeping: p.body.sleeping })),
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
      converse(dt);
      status();
    },
    idle(dt) {
      time += dt;
      animate(dt, camera.position);
      converse(dt);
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
      bubble.remove();
      character.dispose();
      world.clear();
      disposeTree(scene);
      if (import.meta.env.DEV && window.__house === probe) delete window.__house;
    },
  };
}
