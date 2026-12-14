import * as THREE from "three";
import { box, convex, type Body, type CharacterController, type World } from "../../engine/physics3d";
import { handOffer } from "../../engine/hand";
import type { Handoff } from "../../engine/handoff";
import { absolute, frameOf } from "../../engine/portals";
import type { PlaceContext } from "../../engine/realm";
import { createChat, type Chat } from "../../features/neighbor/chat";
import { conversation, type Line } from "../../features/neighbor/dialogue";
import { doorOpen, finish, moved, story } from "../../features/neighbor/live";
import type { Talk } from "../../features/neighbor/story";
import { blip } from "../../features/neighbor/voice";
import type { Sound } from "./sound";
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

function bubble() {
  const el = document.createElement("div");
  el.dataset.testid = "neighbor-talk";
  el.className = "fixed left-0 top-0 z-20 pointer-events-none select-none transition-opacity duration-200";
  el.style.opacity = "0";
  const card = document.createElement("div");
  card.className = "paper rounded-2xl px-4 py-2.5 max-w-[min(20rem,78vw)] text-ink text-sm sm:text-base font-semibold leading-snug -translate-x-1/2 -translate-y-full";
  const text = document.createElement("p");
  text.className = "min-h-[1.4em]";
  const tail = document.createElement("i");
  tail.className = "absolute left-1/2 -bottom-1.5 w-3.5 h-3.5 bg-moonlit rotate-45 -translate-x-1/2";
  card.append(text, tail);
  el.append(card);
  document.body.append(el);
  return { el, card, text };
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
  const leafShape = box(BASE.door.width, BASE.door.height, 0.12);
  let leafBody: Body | null = null;
  yield;

  const inverse = new THREE.Matrix4();
  const local = new THREE.Vector3();
  const lv = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const screen = new THREE.Vector3();
  const doorAt = toWorld(DOOR_CENTRE);
  const intercomAt = view.box.getWorldPosition(new THREE.Vector3());
  const say = bubble();

  const left = moved();
  let slide = left || (doorOpen() && ctx.ready("neighbor")) ? BASE.leaf.slide : 0;
  let slideV = 0;
  let opening = false;
  let shake = 0;
  let glow = 0;
  let chat: Chat | null = null;
  let talk: Talk | null = null;
  let talks = 0;
  let knocks = 0;

  const open = () => left || ((opening || story.facts().open) && ctx.ready("neighbor"));
  const passable = () => slide > BASE.leaf.slide * 0.85;

  const end = () => {
    if (talk === "cease" && opening && !story.facts().open) finish("cease");
    chat = null;
    talk = null;
    say.el.style.opacity = "0";
  };

  const start = (t: Talk) => {
    talk = t;
    talks++;
    const lines: Line[] = conversation(t, story.facts().knocks);
    chat = createChat(lines, {
      blip(ch, mood, loud) {
        glow = 1;
        blip(ch, mood, loud);
      },
      act(a) {
        if (a === "open") opening = true;
        if (a === "give") finish("cease");
      },
      end() {
        if (t !== "cease") finish(t);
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

  const block = (on: boolean) => {
    if (on && !leafBody) leafBody = world.add({ ...still, shape: leafShape, position: toWorld(new THREE.Vector3(0, BASE.door.height / 2, BASE.leaf.z)), quaternion: turn });
    if (!on && leafBody) {
      world.remove(leafBody);
      leafBody = null;
    }
  };
  block(!passable());

  const place = () => {
    const camera = ctx.camera;
    if (!chat) return;
    if (passable()) view.group.localToWorld(anchor.set(0, BASE.door.height + 0.35, BASE.disc));
    else view.group.localToWorld(anchor.set(BASE.intercom[0], BASE.intercom[1] + 0.32, BASE.door.front + 0.05));
    screen.copy(anchor).project(camera);
    const shown = screen.z < 1 && Math.abs(screen.x) < 1.2 && Math.abs(screen.y) < 1.2;
    const w = innerWidth;
    const h = innerHeight;
    const x = Math.min(w - 24, Math.max(24, ((screen.x + 1) / 2) * w));
    const y = Math.min(h - 24, Math.max(110, ((1 - screen.y) / 2) * h));
    say.el.style.transform = `translate(${x}px, ${y}px)`;
    say.el.style.opacity = shown && chat.text ? "1" : "0";
    if (say.text.textContent !== chat.text) say.text.textContent = chat.text;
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

  return {
    frame(dt: number) {
      const target = open() ? BASE.leaf.slide : 0;
      const was = slide;
      slideV += ((target - slide) * SLIDE.stiffness - slideV * SLIDE.damping) * dt;
      slide = Math.min(BASE.leaf.slide + 0.04, Math.max(0, slide + slideV * dt));
      if (was < 0.02 && slide >= 0.02) sound.latch(doorAt);
      shake = Math.max(0, shake - dt * 3);
      view.slide.position.x = -slide + 0.012 * shake * Math.sin(shake * 50);
      block(!passable() || !!chat);
      glow = Math.max(0, glow - dt * 7);
      view.speaker.uniforms.uGlow.value = 0.15 + 1.2 * glow;

      if (chat) {
        chat.step(dt);
        if (chat && character.feet.distanceTo(doorAt) > WANDER) end();
      }
      place();
      status();

      if (!passable() || chat || !o.playing()) return false;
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
    },
    dispose() {
      end();
      say.el.remove();
      offs.forEach((off) => off());
      for (const b of bodies) world.remove(b);
      block(false);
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
