import { Color, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { CharacterController, Grabber, convexObject, sphere, type Body } from "../../engine/physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../../engine/look";
import { createInteract } from "../../engine/interact";
import { createRenderer, disposeShared, disposeTree, fit, moonlight } from "../../engine/style";
import { createJug, type Jug } from "../../engine/props/jug";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { PLACES_DELAY, PLACES_ITEM, PLACES_PLACE, PLACES_UNLOCK, registerPlaces } from "../../pocket/places";
import { CHUTE, COUNTER, CRANK, FALL, HOLD, HOUR, RETURN_AFTER, SCALE, SPAWN, TABLE, VOID, atEdge, balance, jugMass, lostOverboard, pastEnd, tiltFor } from "./layout";
import { carry, createPhysics, driveCase, drivePans, driveTable, panLoad } from "./physics";
import {
  buildScene,
  cameraModel,
  gloveModel,
  golfBallModel,
  keysModel,
  newStar,
  rainbow,
  sockModel,
  spatulaModel,
  tag,
  timeJar,
  toolbagModel,
  umbrellaModel,
} from "./scene";
import { createSound } from "./sound";
import type { Handoff } from "../../engine/handoff";
import { absolute, frameOf, relative, type V3 } from "../../engine/portals";
import { mountHidden } from "./hidden";
import { mountHyperbolic } from "../hyperbolic/place";

export interface LostStatus {
  phase: "play" | "leaving";
  held: string;
  table: number;
  tilt: number;
  open: boolean;
  returned: number;
  edge: boolean;
}

export interface LostOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus: (s: LostStatus) => void;
  arrival: Handoff | null;
  onHandoff: (h: Handoff) => void;
  onRendered: () => void;
}

const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const onTable = (dx: number, dz: number, lift = 0.02) => new Vector3(TABLE.x + dx, TABLE.h + lift, TABLE.z + dz);
const onCounter = (dx: number, lift = 0.02) => new Vector3(COUNTER.x + dx, COUNTER.h + 0.06 + lift, COUNTER.z);

const PROPS = [
  { id: "glove", label: "Glove", model: gloveModel, at: onTable(1.9, 0.9), mass: 0.4, tag: ["GLOVE, LEFT", "Ed White, Gemini 4", "drifted off 3 Jun 1965"] },
  { id: "spatula", label: "Spatula", model: spatulaModel, at: onTable(1.3, -1.7), mass: 0.2, tag: ["SPATULA", "Piers Sellers, STS-121", "let go Jul 2006"] },
  { id: "camera", label: "Camera", model: cameraModel, at: onTable(-1.7, 1.6), mass: 1.6, tag: ["CAMERA", "Michael Collins, Gemini 10", "lost Jul 1966"] },
  { id: "toolbag", label: "Tool bag", model: toolbagModel, at: onTable(-1.6, -1.5), mass: 13.6, tag: ["TOOL BAG", "H. Stefanyshyn-Piper", "STS-126, Nov 2008"] },
  { id: "golfball", label: "Golf ball", model: golfBallModel, at: onCounter(-0.6), mass: 0.05, tag: ["GOLF BALL", "M. Tyurin, ISS", "hit on purpose, Nov 2006"] },
  { id: "sock", label: "Sock", model: sockModel, at: onCounter(0.4), mass: 0.05, tag: ["SOCK", "the dryer", "every Tuesday"] },
  { id: "keys", label: "Keys", model: keysModel, at: onCounter(-0.9), mass: 0.12, tag: ["KEYS", "everybody", "always"] },
  { id: "umbrella", label: "Umbrella", model: umbrellaModel, at: new Vector3(2.6, 0.06, 4.2), mass: 0.6, tag: ["UMBRELLA", "a bus", "the one day it rained"] },
] as const;

export function createLost(o: LostOptions) {
  registerPlaces();
  const renderer = createRenderer(o.canvas);
  const scene = new Scene();
  scene.background = new Color("#101842");
  const camera = new PerspectiveCamera(70, 1, 0.03, 1400);
  const hand = carryPocket(scene, camera);
  moonlight(scene, { sun: 2.2, sky: 1.5 });
  const physics = createPhysics();
  const world = physics.world;
  const bigger = pocket.found(PLACES_UNLOCK.bigger);
  const built = buildScene({ bigger });
  scene.add(built.root);
  const sound = createSound();
  const earRight = new Vector3();
  sound.listen(() => ({ pos: camera.position, right: earRight.set(1, 0, 0).applyQuaternion(camera.quaternion) }));
  const star = newStar();
  star.visible = bigger;
  const arc = rainbow();
  arc.visible = pocket.found(PLACES_UNLOCK.arc);
  scene.add(star, arc);

  world.bind(physics.table, built.table);
  world.bind(physics.pans[0], built.scale.pans[0]);
  world.bind(physics.pans[1], built.scale.pans[1]);
  world.bind(physics.glass, built.scale.lid);
  const jar = timeJar();
  jar.group.visible = !pocket.found(PLACES_ITEM.time);
  scene.add(jar.group);

  const character = new CharacterController(world, { position: new Vector3(SPAWN.x, 0, SPAWN.z) });
  const grabber = new Grabber(world, character.body);
  const look = new Look({ yaw: SPAWN.yaw, pitch: -0.05 });
  const controls = new Controls();

  const names = new Map<Body, string>();
  const jugs = new Map<string, Jug>();
  const addJug = (id: string, at: Vector3, fill: number, capped: boolean) => {
    const jug = createJug(world, scene, { position: at, quaternion: new Quaternion().setFromAxisAngle(Y, at.x), fill, capped, name: id });
    jugs.set(id, jug);
    names.set(jug.body, id);
  };
  addJug("jug-full", onTable(-2.1, 0, 0.01), 1, false);
  addJug("jug-empty", onCounter(1.0, 0.01), 0, true);

  const props = new Map<string, { body: Body; object: Object3D; label: string }>();
  for (const p of PROPS) {
    const object = p.model();
    const hull = convexObject(object, 40);
    object.children.forEach((c) => c.position.sub(hull.center));
    const label = tag([...p.tag]);
    label.position.set(0.05, 0.08, 0.06).sub(hull.center);
    label.rotation.set(-0.5, 0.4, 0.2);
    object.add(label);
    const shape = p.id === "golfball" ? sphere(0.035) : hull.shape;
    const body = world.add({ shape, position: p.at.clone().add(hull.center), quaternion: new Quaternion().setFromAxisAngle(Y, p.at.z * 1.7), mass: p.mass, friction: 0.7, angularDamping: p.id === "golfball" ? 0.6 : 0.2, name: p.id });
    world.bind(body, object);
    scene.add(object);
    props.set(p.id, { body, object, label: p.label });
    names.set(body, p.id);
  }

  for (let i = 0; i < 60; i++) world.fixedStep();
  world.sync();

  const ray = new Raycaster();
  const ndc = new Vector2();
  const aimDir = (out: Vector3) => {
    ndc.set(look.centered ? 0 : look.aim.x, look.centered ? 0 : look.aim.y);
    ray.setFromCamera(ndc, camera);
    return out.copy(ray.ray.direction);
  };
  const interact = createInteract({
    root: o.root,
    surface: o.canvas,
    camera,
    look,
    intercept: (source) => {
      sound.unlock();
      if (!grabber.held) return false;
      if (source === "key") return true;
      grabber.throw(aimDir(new Vector3()), character.up);
      return true;
    },
  });
  const grabAt = (body: Body, object: Object3D) => {
    const hit = ray.intersectObject(object, true)[0];
    grabber.grab(body, hit ? hit.point : body.position.clone(), camera.position);
  };
  const hyper = mountHyperbolic({ scene, world, character, look, camera, interact, grab: grabAt, held: () => grabber.held, root: o.root });

  let tableAngle = 0;
  let tableTarget = 0;
  let crankAngle = 0;
  let lastRatchet = 0;
  let spinRate = 0;
  let open = pocket.found(PLACES_ITEM.time);
  let lift = open ? 0.8 : 0;
  let steady = 0;
  let tilt = 0;
  let returned = 0;

  const status: LostStatus = { phase: "play", held: "", table: 0, tilt: 0, open, returned: 0, edge: false };
  const offs: (() => void)[] = [];
  for (const [id, jug] of jugs) offs.push(interact.register({ id, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => grabAt(jug.body, jug.object) }));
  offs.push(mountHidden({ scene, world, character, interact, grabber }));
  for (const [id, p] of props) offs.push(interact.register({ id, label: p.label, object: p.object, enabled: () => !p.body.held, act: () => grabAt(p.body, p.object) }));
  offs.push(
    interact.register({
      id: "time",
      label: "Jar",
      object: jar.group,
      enabled: () => open && lift > 0.6 && jar.group.visible,
      act: () => {
        if (!pocket.give(PLACES_ITEM.time)) return;
        sound.take();
        jar.group.visible = false;
      },
    }),
    interact.register({
      id: "bell",
      label: "Bell",
      object: built.bell,
      act: () => {
        sound.bell();
        built.bell.position.y -= 0.02;
        window.setTimeout(() => (built.bell.position.y += 0.02), 120);
      },
    }),
    interact.register({
      id: "crank",
      label: "Crank",
      object: built.wheel,
      grip: {
        motion: { kind: "turn", axis: Z, center: new Vector3(CRANK.x, CRANK.y, CRANK.z) },
        move: (a) => {
          crankAngle += a;
          tableTarget += a * TABLE.gear;
          spinRate = Math.min(1, spinRate + Math.abs(a) * 2);
          if (Math.abs(crankAngle - lastRatchet) > 0.3) {
            lastRatchet = crankAngle;
            sound.ratchet();
          }
          return a;
        },
      },
    }),
  );

  const touch = createTouchControls(o.root, controls);
  const binding = bindLook(o.canvas, look, { controls, claim: touch.claim });
  const onKey = (e: KeyboardEvent) => {
    if (e.code === "KeyE" && !e.repeat && grabber.held) grabber.release();
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keydown", sound.unlock);
  o.root.addEventListener("pointerdown", sound.unlock);
  const offGrab = grabber.onChange((b) => (status.held = b ? names.get(b) ?? "" : ""));

  const weigh = (b: Body) => {
    const id = names.get(b);
    const jug = id ? jugs.get(id) : undefined;
    return jug ? jugMass(jug.fill) : b.mass;
  };
  const onPan = (i: number) => (character.ground?.body === physics.pans[i] ? character.o.mass : 0);
  const parked = new Map<Body, { left: number; past: boolean }>();
  const away = new Vector3(0, -400, 0);
  const drop = new Vector3();
  let flash = 0;

  let drivenAngle = 0;
  const offStep = world.onStep((h) => {
    tableAngle += Math.max(-TABLE.speed * h, Math.min(TABLE.speed * h, tableTarget - tableAngle));
    if (tableAngle !== drivenAngle) {
      const w = (tableAngle - drivenAngle) / h;
      drivenAngle = tableAngle;
      for (const [body] of names) carry(body, w);
    }
    driveTable(physics, tableAngle, h);
    const left = HOUR + panLoad(physics, physics.pans[0], weigh) + onPan(0);
    const right = panLoad(physics, physics.pans[1], weigh) + onPan(1);
    tilt += (tiltFor(left, right) - tilt) * Math.min(1, h * 2.5);
    drivePans(physics, tilt, h);
    if (!open && right > 1 && balance(left, right)) {
      steady += h;
      if (steady > HOLD) {
        open = true;
        sound.balanced();
        sound.lid();
      }
    } else steady = 0;
    if (open) lift = Math.min(0.8, lift + h * 0.6);
    driveCase(physics, lift, h);

    for (const [body] of names) {
      if (body.held || parked.has(body)) continue;
      const past = pastEnd(body.position);
      if (past || lostOverboard(body.position)) {
        parked.set(body, { left: RETURN_AFTER, past });
        if (past) sound.gone();
      }
    }
    for (const [body, p] of parked) {
      p.left -= h;
      if (p.left > 0) {
        body.teleport(away);
        body.velocity.set(0, 0, 0);
        body.angular.set(0, 0, 0);
        continue;
      }
      parked.delete(body);
      body.teleport(drop.set(CHUTE.x + (Math.random() - 0.5) * 0.3, CHUTE.drop, CHUTE.z + (Math.random() - 0.5) * 0.3));
      body.velocity.set(0, -2, 0);
      body.wake();
      flash = 1.6;
      returned++;
      sound.clatter();
      if (p.past) pocket.unlock(PLACES_UNLOCK.returned);
    }
  });

  const offImpact = world.onImpact((imp) => {
    if (jugs.has(names.get(imp.a) ?? "") || jugs.has(names.get(imp.b) ?? "")) return;
    const mass = Math.min(imp.a.dynamic ? imp.a.mass : 60, imp.b.dynamic ? imp.b.mass : 60);
    sound.impact(imp.speed, mass, imp.point);
  });

  let voidZ = bigger ? VOID.far : VOID.near;
  let voidScale = bigger ? VOID.shrink : 1;
  let growing = 0;
  let arcing = 0;
  const offStar = pocket.onUse(PLACES_ITEM.star, () => {
    growing = 0.001;
    star.visible = true;
    star.scale.setScalar(0.01);
    sound.grow();
  });
  const offArc = pocket.onUse(PLACES_ITEM.rainbow, () => {
    arcing = 0.001;
    arc.visible = true;
    arc.scale.setScalar(0.01);
  });

  let clock = 0;
  let leaving = false;
  let outgoing: Handoff | null = null;
  const chute = frameOf("claim-tag", "lost");
  if (o.arrival?.edge === "claim-tag") {
    const pose = absolute(chute, o.arrival);
    character.teleport(new Vector3(...pose.position).addScaledVector(Y, -character.o.eye));
    character.body.velocity.set(...pose.velocity).addScaledVector(Y, -2);
    look.set(Math.atan2(-pose.look[0], -pose.look[2]), Math.asin(pose.look[1]));
  }
  const step = (dt: number) => {
    controls.read(character.input);
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    grabber.aim(character.eye(1), aimDir(new Vector3()));
    world.step(dt);
    hyper.step();
    clock += dt;
    pocket.at(PLACES_PLACE.edge, atEdge(character.feet));
    if (growing > 0) {
      growing = Math.min(1, growing + dt / (PLACES_DELAY.star / 1000));
      const e = growing * growing * (3 - 2 * growing);
      voidZ = VOID.near + (VOID.far - VOID.near) * e;
      voidScale = 1 + (VOID.shrink - 1) * e;
      star.scale.setScalar(Math.max(0.01, e));
      if (growing >= 1) growing = 0;
    }
    if (arcing > 0) {
      arcing = Math.min(1, arcing + dt / (PLACES_DELAY.arc / 1000));
      arc.scale.setScalar(Math.max(0.01, arcing * arcing * (3 - 2 * arcing)));
      if (arcing >= 1) arcing = 0;
    }
    if (!leaving && character.feet.y < FALL) {
      leaving = true;
      status.phase = "leaving";
      const v = character.body.velocity;
      outgoing = { edge: "claim-tag", ...relative(chute, { position: camera.position.toArray() as V3, look: camera.getWorldDirection(new Vector3()).toArray() as V3, velocity: [v.x, v.y, v.z] }), phase: "fall" };
    }
  };

  let frame = 0;
  let raf = 0;
  let last = 0;
  const bulbColor = new Color();
  const render = (now: number) => {
    raf = 0;
    if (document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    step(dt);
    world.sync();
    character.place(camera, look.pitch, world.alpha, dt, { fov: 70, reduced: o.reduced });
    interact.update();
    built.nothing.position.z = voidZ;
    built.nothing.scale.setScalar(voidScale);
    built.wheel.rotation.z = crankAngle;
    built.scale.beam.rotation.z = -tilt;
    spinRate = Math.max(0, spinRate - dt * 1.5);
    sound.turning(spinRate);
    if (!o.reduced) jar.swirl.rotation.y = clock * 0.8;
    flash = Math.max(0, flash - dt);
    (built.bulb.material as { color: Color }).color.copy(bulbColor.set(flash > 0 && Math.sin(clock * 14) > -0.3 ? "#ff4d6d" : "#5a2030"));
    if (!o.reduced) star.rotation.y = clock * 0.3;
    hand.update(dt);
    hyper.frame();
    renderer.render(scene, camera);
    frame++;
    if (frame === 1) o.onRendered();
    if (outgoing) {
      o.onHandoff(outgoing);
      outgoing = null;
    }
    status.table = Math.round(tableAngle * 100) / 100;
    status.tilt = Math.round(tilt * 1000) / 1000;
    status.open = open;
    status.returned = returned;
    status.edge = atEdge(character.feet);
    o.root.dataset.frame = String(frame);
    o.root.dataset.yaw = look.yaw.toFixed(3);
    o.root.dataset.locked = String(look.locked);
    o.root.dataset.void = voidZ.toFixed(1);
    o.onStatus({ ...status });
    raf = requestAnimationFrame(render);
  };

  const resize = () => {
    fit(renderer, camera, o.root, 70);
    renderer.render(scene, camera);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(o.root);
  resize();
  const start = () => {
    if (!raf && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(render);
    }
  };
  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      sound.suspend();
    } else {
      sound.resume();
      start();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  start();

  const bodyOf = (id: string) => jugs.get(id)?.body ?? props.get(id)?.body ?? null;
  const probe = {
    stand(x: number, z: number, y = 0) {
      character.teleport(new Vector3(x, y, z), Y);
    },
    facePoint(x: number, y: number, z: number) {
      const d = new Vector3(x, y, z).sub(character.eye(1));
      look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
    },
    face(id: string, lift = 0) {
      const target = id === "crank" ? built.wheel : id === "time" ? jar.group : id === "bell" ? built.bell : null;
      const at = target ? target.getWorldPosition(new Vector3()) : bodyOf(id)?.position.clone();
      if (at) probe.facePoint(at.x, at.y + lift, at.z);
    },
    look(dx: number, dy: number) {
      look.move(dx, dy);
    },
    position(id: string) {
      return bodyOf(id)?.position.toArray() ?? null;
    },
    move(id: string, x: number, y: number, z: number) {
      const b = bodyOf(id);
      if (!b) return;
      b.teleport(new Vector3(x, y, z), new Quaternion());
      b.velocity.set(0, 0, 0);
      b.angular.set(0, 0, 0);
    },
    onPan(id: string) {
      const b = bodyOf(id);
      if (!b) return;
      const at = physics.pans[1].position;
      b.teleport(new Vector3(at.x, at.y + 0.06, at.z), new Quaternion());
      b.velocity.set(0, 0, 0);
      b.angular.set(0, 0, 0);
    },
    setFill(id: string, f: number) {
      const jug = jugs.get(id);
      if (jug) jug.fill = f;
    },
    fill(id: string) {
      return jugs.get(id)?.fill ?? null;
    },
    turnCrank(a: number) {
      const t = interact.hovered;
      return t?.id === "crank" ? t.grip!.move(a) : null;
    },
    colors() {
      renderer.render(scene, camera);
      const gl = renderer.getContext();
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const seen = new Set<number>();
      for (let i = 0; i < px.length; i += 4 * 97) seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
      return seen.size;
    },
    feet() {
      return character.feet.toArray();
    },
  };

  return {
    probe,
    drop: () => grabber.release(),
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", sound.unlock);
      window.removeEventListener("keydown", onKey);
      o.root.removeEventListener("pointerdown", sound.unlock);
      binding.dispose();
      touch.dispose();
      offs.forEach((off) => off());
      offGrab();
      offStep();
      offImpact();
      offStar();
      offArc();
      pocket.at(PLACES_PLACE.edge, false);
      jugs.forEach((j) => j.dispose());
      jugs.clear();
      interact.dispose();
      hand.dispose();
      hyper.dispose();
      character.dispose();
      world.clear();
      sound.dispose();
      disposeTree(scene as unknown as Object3D);
      disposeShared();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export type Lost = ReturnType<typeof createLost>;
