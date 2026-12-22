import * as THREE from "three";
import { box, convex, type Body, type CharacterController, type World } from "../../engine/physics3d";
import { handOffer } from "../../engine/hand";
import type { Handoff } from "../../engine/handoff";
import { absolute, across, frameOf, type Pose } from "../../engine/portals";
import type { PlaceContext } from "../../engine/realm";
import { createBubble } from "../../features/neighbor/bubble";
import { createChat, type Chat } from "../../features/neighbor/chat";
import { conversation, type Line } from "../../features/neighbor/dialogue";
import { doorOpen, finish, moved, story } from "../../features/neighbor/live";
import type { Talk } from "../../features/neighbor/story";
import { watchFromOutside, type Viewer } from "../../features/neighbor/visit";
import { blip } from "../../features/neighbor/voice";
import type { Sound } from "./sound";
import { HOUSE_DOOR } from "../../features/neighbor/door";
import { BASE, buildBase, DOOR_CENTRE } from "./neighborBase";
import type { V3 } from "./vec";

const EDGE = "neighbor-door";
const CROSS_AT = BASE.disc - 0.05;
const WANDER = 6.5;
const SLIDE = { stiffness: 60, damping: 9 };

export interface NeighborOptions {
  ctx: PlaceContext;
  scene: THREE.Scene;
  world: World;
  character: CharacterController;
  sound: Sound;
  hud(): HTMLElement | null;
  playing(): boolean;
  busy(): boolean;
  stand(feet: THREE.Vector3, fwd: V3, pitch: number): void;
}

export function* buildNeighbor(o: NeighborOptions) {
  const { ctx, world, character, sound } = o;
  const view = buildBase(moved());
  o.scene.add(view.group);
  yield;

  const turn = view.group.quaternion.clone();
  const toWorld = (p: THREE.Vector3) => view.group.localToWorld(p.clone());
  const still = { kind: "static" as const, friction: 0.9, restitution: 0.1, grabbable: false };
  const bodies: Body[] = view.solids.map((s) => world.add({ ...still, shape: box(s.size.x, s.size.y, s.size.z), position: toWorld(s.center), quaternion: turn }));
  const dome = convex(view.domePoints.map(toWorld));
  bodies.push(world.add({ ...still, shape: dome.shape, position: dome.center }));
  const leafAt = (slide: number) => toWorld(new THREE.Vector3(-slide, BASE.door.height / 2, BASE.leaf.z));
  const leafBody = world.add({ ...still, shape: box(BASE.door.width, BASE.door.height, 0.12), position: leafAt(0), quaternion: turn });
  yield;

  const inverse = new THREE.Matrix4();
  const local = new THREE.Vector3();
  const lv = new THREE.Vector3();
  const screen = new THREE.Vector3();
  const doorAt = toWorld(DOOR_CENTRE);
  const intercomAt = view.box.getWorldPosition(new THREE.Vector3());
  const intercomTop = toWorld(new THREE.Vector3(BASE.intercom[0], BASE.intercom[1] + 0.32, BASE.door.front + 0.05));
  const say = createBubble("neighbor-talk");

  const left = moved();
  let slide = left || (doorOpen() && ctx.ready("neighbor")) ? BASE.leaf.slide : 0;
  let slideV = 0;
  leafBody.teleport(leafAt(slide));
  let shake = 0;
  let glow = 0;
  let chat: Chat | null = null;
  let talk: Talk | null = null;
  let away = false;
  let talks = 0;
  let knocks = 0;

  const open = () => left || (story.facts().open && ctx.ready("neighbor"));
  const passable = () => slide > BASE.leaf.slide * 0.85;

  const end = () => {
    chat = null;
    talk = null;
    away = false;
    say.hide();
  };

  const start = (t: Talk) => {
    talk = t;
    talks++;
    const lines: Line[] = conversation(t, story.facts().knocks);
    chat = createChat(lines, {
      blip(ch, mood, loud) {
        glow = 1;
        blip(ch, mood, loud, intercomAt);
      },
      act() {},
      end() {
        finish(t);
        end();
      },
    });
  };

  const knock = () => {
    shake = 1;
    knocks++;
    sound.knock(doorAt);
    setTimeout(() => sound.knock(doorAt), 170);
  };

  const buzz = () => {
    glow = 0.6;
    sound.tick();
  };

  const visit = (by: "door" | "intercom") => {
    if (chat && away) {
      away = false;
      return chat.again();
    }
    if (chat) return chat.skip();
    const t = story.talk();
    if (!t) return by === "door" ? knock() : buzz();
    if (t === "knock") {
      if (by === "door") knock();
      else buzz();
    } else handOffer(by === "door" ? doorAt : intercomAt);
    start(t);
  };

  const offs = [
    ctx.register({ id: "neighbor-door", label: "Door", object: view.doorPick, enabled: () => o.playing() && !passable() && !o.busy(), act: () => visit("door") }),
    ctx.register({ id: "neighbor-intercom", label: "Intercom", object: view.intercomPick, assist: 0.6, enabled: () => o.playing() && !o.busy() && (!passable() || !!chat), act: () => visit("intercom") }),
  ];

  const project = (p: THREE.Vector3) => {
    screen.copy(p).project(ctx.camera);
    if (screen.z >= 1 || Math.abs(screen.x) > 1.2 || Math.abs(screen.y) > 1.2) return null;
    return { x: ((screen.x + 1) / 2) * innerWidth, y: ((1 - screen.y) / 2) * innerHeight };
  };

  const place = () => {
    if (!chat || away) return say.hide();
    say.show(project(intercomTop), chat.text);
  };

  const pose = (position: THREE.Vector3): Pose => ({ position: position.toArray() as V3, look: [0, 0, 1], velocity: [0, 0, 0] });
  const inHouse = (p: THREE.Vector3) => new THREE.Vector3(...across(EDGE, "moon", pose(p)).position);
  const onMoon = (p: THREE.Vector3) => new THREE.Vector3(...across(EDGE, "neighbor", pose(p)).position);
  const through = new THREE.Vector3();
  const viewer: Viewer = {
    feet: new THREE.Vector3(),
    here: onMoon,
    intercom: {
      at: intercomAt,
      screen: () => (character.feet.distanceTo(doorAt) > WANDER ? null : project(intercomTop)),
      glow: () => void (glow = 1),
    },
    screen(p) {
      const eye = inHouse(ctx.camera.position);
      const k = (HOUSE_DOOR.plane - eye.z) / (p.z - eye.z);
      if (!(k > 0 && k < 1)) return null;
      through.lerpVectors(eye, p, k);
      if (Math.abs(through.x) > HOUSE_DOOR.width / 2 || through.y < 0 || through.y > HOUSE_DOOR.height) return null;
      return project(onMoon(p));
    },
  };
  const watch = () => {
    if (slide < 0.02 || !o.playing()) return watchFromOutside(null);
    viewer.feet.copy(inHouse(character.feet));
    watchFromOutside(viewer);
  };

  const status = () => {
    const root = o.hud();
    if (!root) return;
    const ds = root.dataset;
    ds.neighborDoor = passable() ? "open" : slide > 0.02 ? "opening" : "shut";
    ds.neighborTalk = talk ?? "";
    ds.neighborLine = chat ? String(chat.index) : "";
    ds.neighborStage = story.stage();
    ds.neighborKnocks = String(knocks);
  };

  const swing = (dt: number) => {
    const target = open() ? BASE.leaf.slide : 0;
    const was = slide;
    slideV += ((target - slide) * SLIDE.stiffness - slideV * SLIDE.damping) * dt;
    slide = Math.min(BASE.leaf.slide + 0.04, Math.max(0, slide + slideV * dt));
    shake = Math.max(0, shake - dt * 3);
    view.slide.position.x = -slide + 0.012 * shake * Math.sin(shake * 50);
    if (slide !== was) leafBody.teleport(leafAt(slide));
    if (was < 0.02 && slide >= 0.02) sound.latch(doorAt);
  };

  return {
    idle: (dt: number) => swing(dt),
    frame(dt: number) {
      swing(dt);
      glow = Math.max(0, glow - dt * 7);
      view.speaker.uniforms.uGlow.value = 0.15 + 1.2 * glow;

      if (chat) {
        const far = character.feet.distanceTo(doorAt) > WANDER;
        if (far) away = true;
        else if (away && character.feet.distanceTo(doorAt) < WANDER - 1) {
          away = false;
          chat.again();
        }
        if (!away) chat.step(dt);
      }
      place();
      status();
      watch();

      if (slide < 0.02 || !o.playing()) return false;
      inverse.copy(view.group.matrixWorld).invert();
      local.copy(character.feet).applyMatrix4(inverse);
      if (Math.abs(local.x) > BASE.door.width / 2 || local.z > CROSS_AT || local.z < BASE.door.back) return false;
      if (local.y > BASE.door.height / 2) return false;
      lv.copy(character.body.velocity).applyQuaternion(turn.clone().invert());
      if (lv.z > 0) return false;
      const look = ctx.camera.getWorldDirection(new THREE.Vector3());
      const pose = { position: character.feet.toArray() as V3, look: look.toArray() as V3, velocity: character.body.velocity.toArray() as V3 };
      if (ctx.cross(EDGE, pose)) {
        end();
        return true;
      }
      local.z = CROSS_AT + 0.01;
      character.teleport(view.group.localToWorld(local.clone()), character.up.clone());
      character.body.velocity.set(0, 0, 0);
      return false;
    },
    arrive(h: Handoff) {
      const pose = absolute(frameOf(EDGE, "moon"), h);
      const feet = new THREE.Vector3(...pose.position);
      const up = feet.clone().normalize();
      const look = new THREE.Vector3(...pose.look);
      o.stand(feet, look.toArray() as V3, Math.asin(Math.max(-1, Math.min(1, look.dot(up)))));
      character.body.velocity.set(...pose.velocity);
      slide = BASE.leaf.slide;
    },
    leave() {
      end();
      watchFromOutside(null);
    },
    dispose() {
      end();
      watchFromOutside(null);
      say.remove();
      offs.forEach((off) => off());
      for (const b of bodies) world.remove(b);
      world.remove(leafBody);
    },
    probe: () => ({
      door: doorAt.toArray(),
      intercom: intercomAt.toArray(),
      front: toWorld(new THREE.Vector3(0, 0, BASE.door.front + 1.3)).toArray(),
      yard: toWorld(new THREE.Vector3(0.8, 0, BASE.door.front + 5.5)).toArray(),
      inside: toWorld(new THREE.Vector3(0, 0, BASE.door.back + 0.6)).toArray(),
      up: view.group.localToWorld(new THREE.Vector3(0, 1, 0)).sub(view.group.position).toArray(),
      slide,
      talk,
      line: chat?.index ?? -1,
      text: chat?.text ?? "",
      talks,
      knocks,
      skip: () => chat?.skip(),
    }),
  };
}

export type Neighbor = ReturnType<typeof buildNeighbor> extends Generator<unknown, infer N> ? N : never;
