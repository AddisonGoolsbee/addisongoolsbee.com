import { Color, DirectionalLight, Group, HemisphereLight, Matrix4, PerspectiveCamera, PointLight, Quaternion, Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { CharacterController, Grabber, convexObject, type Body } from "../../engine/physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../../engine/look";
import { createInteract } from "../../engine/interact";
import { createRenderer, disposeShared, disposeTree, fit, moonlight } from "../../engine/style";
import { createJug, type Jug } from "../../engine/props/jug";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { PLACES_ITEM, PLACES_UNLOCK, registerPlaces } from "../../pocket/places";
import { CAMP, CLIMB, FALL, FLY, G_MAX, PAD, PRESS, SCREEN, SCROLL_MAX, SPAWN, TRAVEL, cursorFor, follow, press, release, type Ui } from "./layout";
import { buttonPressure, createPhysics, mouseLoad, pushFrom, setGravity, stepMouse } from "./physics";
import { buildScene, coinModel, crumbModel, drawScreen, eraserModel, flyModel, mouseModel, pencilModel } from "./scene";
import { createSound } from "./sound";
import type { Handoff } from "../../engine/handoff";
import { absolute, frameOf, relative, type V3 } from "../../engine/portals";
import { mountHidden } from "./hidden";

export interface DeskStatus {
  phase: "play" | "leaving";
  held: string;
  g: number;
  lamp: boolean;
  scroll: number;
  button: boolean;
  fly: "dead" | "awake" | "gone";
}

export interface DeskOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus: (s: DeskStatus) => void;
  arrival: Handoff | null;
  onHandoff: (h: Handoff) => void;
  onRendered: () => void;
}

const JUGS = [
  { id: "jug-full", at: [CAMP.x, 0, CAMP.z], fill: 1, capped: true },
  { id: "jug-full-2", at: [CAMP.x + 0.6, 0, CAMP.z - 0.5], fill: 1, capped: true },
  { id: "jug-half", at: [CAMP.x - 0.7, 0, CAMP.z + 0.3], fill: 0.45, capped: false },
  { id: "jug-empty", at: [CAMP.x + 0.1, 0.537, CAMP.z], fill: 0, capped: true },
] as const;

const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);

export function createDesk(o: DeskOptions) {
  registerPlaces();
  const renderer = createRenderer(o.canvas);
  const scene = new Scene();
  scene.background = new Color("#0a0e1f");
  const camera = new PerspectiveCamera(70, 1, 0.05, 900);
  const hand = carryPocket(scene, camera);
  const lights = moonlight(scene, { sun: 2.1, sky: 1.4 });
  const sun = lights.children[0] as DirectionalLight;
  const sky = lights.children[1] as HemisphereLight;
  const glow = new PointLight(new Color("#8fb8ff"), 0, 90, 1.2);
  glow.position.set(SCREEN.x, SCREEN.y, SCREEN.z + 8);
  scene.add(glow);
  const physics = createPhysics();
  const world = physics.world;
  const built = buildScene();
  scene.add(built.root);
  const sound = createSound();
  const earRight = new Vector3();
  sound.listen(() => ({ pos: camera.position, right: earRight.set(1, 0, 0).applyQuaternion(camera.quaternion) }));

  const character = new CharacterController(world, { position: new Vector3(SPAWN.x, 0, SPAWN.z) });
  const grabber = new Grabber(world, character.body);
  const look = new Look({ yaw: SPAWN.yaw, pitch: 0.18 });
  const controls = new Controls();
  const ui: Ui = { g: G_MAX, lamp: true, scroll: 0, cursor: { u: 0.5, v: 0.5 }, drag: null };
  const status: DeskStatus = { phase: "play", held: "", g: G_MAX, lamp: true, scroll: 0, button: false, fly: pocket.has(PLACES_ITEM.firefly) || pocket.has(PLACES_ITEM.star) ? "gone" : "dead" };

  const mouse = mouseModel(physics.mouseCenter);
  world.bind(physics.mouse, mouse.group);
  scene.add(mouse.group);

  const names = new Map<Body, string>();
  const jugs = new Map<string, Jug>();
  for (const s of JUGS) {
    const jug = createJug(world, scene, { position: new Vector3(...s.at), quaternion: new Quaternion().setFromAxisAngle(Y, s.at[0] * 2.1), fill: s.fill, capped: s.capped, name: s.id });
    jugs.set(s.id, jug);
    names.set(jug.body, s.id);
  }
  const props = new Map<string, { body: Body; object: Object3D; label: string }>();
  const addProp = (id: string, label: string, object: Object3D, at: Vector3, q: Quaternion, mass: number, friction = 0.6) => {
    const hull = convexObject(object, 40);
    object.children.forEach((c) => c.position.sub(hull.center));
    const body = world.add({ shape: hull.shape, position: at.clone().add(hull.center), quaternion: q, mass, friction, name: id });
    world.bind(body, object);
    scene.add(object);
    props.set(id, { body, object, label });
    names.set(body, id);
    return body;
  };
  const group = (m: Object3D) => new Group().add(m);
  addProp("pencil", "Pencil", pencilModel(), new Vector3(-2, 0.55, 15), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2).premultiply(new Quaternion().setFromAxisAngle(Y, 0.25)), 90, 0.5);
  addProp("coin", "Coin", group(coinModel()), new Vector3(26, 0.1, -6), new Quaternion(), 30);
  addProp("eraser", "Eraser", group(eraserModel()), new Vector3(-16, 0.45, 13), new Quaternion().setFromAxisAngle(Y, 0.6), 12);
  for (let i = 0; i < 5; i++) addProp(`crumb-${i}`, "Crumb", group(crumbModel(i + 3)), new Vector3(-22 + i * 2.3, 0.4, 10 + (i % 2) * 1.7), new Quaternion(), 1.5);
  const fly = flyModel();
  fly.body.rotation.z = Math.PI;
  let flyBody: Body | null = null;
  const flyHome = new Vector3(FLY.x, 0.55, FLY.z);
  const makeFlyBody = (at: Vector3) => {
    flyBody = world.add({ shape: { type: "sphere", radius: 0.6 }, position: at.clone(), mass: 2, friction: 0.8, angularDamping: 2, name: "fly" });
    world.bind(flyBody, fly.group);
    names.set(flyBody, "fly");
  };
  scene.add(fly.group);
  if (status.fly === "dead") makeFlyBody(flyHome);
  else fly.group.visible = false;

  for (let i = 0; i < 90; i++) world.fixedStep();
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
  const offs: (() => void)[] = [];
  for (const [id, jug] of jugs) offs.push(interact.register({ id, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => grabAt(jug.body, jug.object) }));
  offs.push(mountHidden({ scene, world, character, interact, grabber }));
  for (const [id, p] of props) offs.push(interact.register({ id, label: p.label, object: p.object, enabled: () => !p.body.held, act: () => grabAt(p.body, p.object) }));
  offs.push(
    interact.register({
      id: "fly",
      label: () => (status.fly === "awake" ? "Firefly" : "Fly"),
      object: fly.group,
      enabled: () => status.fly !== "gone" && !flyBody?.held,
      act: () => {
        if (status.fly === "awake") {
          if (!pocket.give(PLACES_ITEM.firefly)) return;
          sound.take();
          status.fly = "gone";
          fly.group.visible = false;
          return;
        }
        if (flyBody) grabAt(flyBody, fly.group);
      },
    }),
  );

  const wheelAxis = new Vector3(1, 0, 0);
  const wheelCenter = new Vector3();
  let wheelTurn = 0;
  let lastNotch = 0;
  offs.push(
    interact.register({
      id: "wheel",
      label: "Scroll wheel",
      object: mouse.wheel,
      grip: {
        motion: { kind: "turn", axis: wheelAxis, center: wheelCenter },
        move: (a) => {
          const next = Math.min(SCROLL_MAX, Math.max(0, ui.scroll + a * 0.15));
          const applied = (next - ui.scroll) / 0.15;
          ui.scroll = next;
          wheelTurn += applied;
          if (Math.abs(wheelTurn - lastNotch) > 0.35) {
            lastNotch = wheelTurn;
            sound.notch();
          }
          return applied;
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

  let pressed = false;
  let dark = 0;
  let edited = false;
  const pressedKeys = new Set<number>();
  const keyDown = new Vector3();
  const still = new Quaternion();
  const push = new Vector3();
  const offStep = world.onStep((h) => {
    pushFrom(physics, character, push);
    stepMouse(physics, push, character.body.position, mouseLoad(physics, character.ground?.body ?? null, character.o.mass), h);
    const weight = buttonPressure(physics, character.ground?.body ?? null, character.ground?.point ?? null, character.o.mass);
    const now = weight >= PRESS;
    const m = physics.mouse.position;
    ui.cursor = cursorFor(m.x - physics.mouseCenter.x - PAD.x, m.z - physics.mouseCenter.z - PAD.z);
    if (now && !pressed) {
      press(ui);
      sound.button(true);
    }
    if (now) follow(ui);
    if (!now && pressed) {
      sound.button(false);
      if (release(ui) === "lamp") sound.lamp();
    }
    pressed = now;
    setGravity(physics, ui.g);
    if (!edited && ui.g < G_MAX - 1) {
      edited = true;
      pocket.unlock(PLACES_UNLOCK.edit);
    }
    const standing = character.ground?.body ?? null;
    physics.keys.forEach((k, i) => {
      const loaded = standing === k.body || world.contacts(k.body).some((c) => (c.a === k.body ? c.b : c.a).dynamic && (c.a === k.body ? c.b : c.a).name !== "legs");
      const target = loaded ? 0.38 : 0;
      if (loaded && !pressedKeys.has(i)) {
        pressedKeys.add(i);
        sound.key(k.col, k.row);
      }
      if (!loaded) pressedKeys.delete(i);
      k.depth += (target - k.depth) * Math.min(1, h * (loaded ? 30 : 14));
      k.body.drive(keyDown.copy(k.rest).setY(k.rest.y - k.depth), still, h);
    });
    if (standing === physics.coffee) pocket.unlock(PLACES_UNLOCK.mug);
  });

  const offImpact = world.onImpact((imp) => {
    if (jugs.has(names.get(imp.a) ?? "") || jugs.has(names.get(imp.b) ?? "")) return;
    const mass = Math.min(imp.a.dynamic ? imp.a.mass : 80, imp.b.dynamic ? imp.b.mass : 80);
    sound.impact(imp.speed, mass, imp.point);
  });

  const flyAt = new Vector3();
  const flyPath = (t: number, out: Vector3) =>
    out.set(FLY.x + Math.sin(t * 0.61) * 6 + Math.sin(t * 1.7) * 1.2, 2.4 + Math.sin(t * 0.9) * 1.7 + Math.max(0, Math.sin(t * 0.23)) * 3, FLY.z - 4 + Math.cos(t * 0.47) * 5);
  let flyT = 0;
  let clock = 0;
  let leaving = false;
  let outgoing: Handoff | null = null;
  const hole = frameOf("mouse-hole", "desk");
  let climbing = o.arrival?.edge === "mouse-hole";
  if (climbing) {
    const pose = absolute(hole, o.arrival!);
    character.teleport(new Vector3(hole.origin[0], CLIMB.from, hole.origin[2] + CLIMB.out));
    character.fly(true);
    look.set(Math.atan2(-pose.look[0], -pose.look[2]), Math.asin(pose.look[1]));
  }
  const climb = () => {
    const feet = character.feet;
    Object.assign(character.input, { x: 0, z: feet.y > CLIMB.lip ? 1 : 0, run: false, jump: feet.y <= CLIMB.lip, crouch: false });
    if (feet.z > hole.origin[2] - CLIMB.onto) return;
    character.fly(false);
    climbing = false;
  };
  const step = (dt: number) => {
    if (climbing) climb();
    else controls.read(character.input);
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    grabber.aim(character.eye(1), aimDir(new Vector3()));
    world.step(dt);
    clock += dt;
    dark = ui.lamp ? 0 : dark + dt;
    if (status.fly === "dead" && dark > 1.4 && flyBody && !flyBody.held) {
      world.remove(flyBody);
      world.unbind(fly.group);
      names.delete(flyBody);
      flyBody = null;
      status.fly = "awake";
      flyT = 0;
      flyAt.copy(fly.group.position);
    }
    if (status.fly === "awake") {
      flyT += dt;
      if (ui.lamp) {
        flyAt.lerp(flyHome, Math.min(1, dt * 2));
        fly.group.position.copy(flyAt);
        if (flyAt.distanceTo(flyHome) < 0.3) {
          status.fly = "dead";
          fly.body.rotation.z = Math.PI;
          makeFlyBody(flyHome);
        }
      } else {
        const target = flyPath(flyT, new Vector3());
        flyAt.lerp(target, Math.min(1, dt * 3));
        const ahead = flyPath(flyT + 0.2, new Vector3());
        fly.group.position.copy(flyAt);
        fly.group.lookAt(ahead);
        fly.group.rotateY(Math.PI);
        fly.body.rotation.z += (0 - fly.body.rotation.z) * Math.min(1, dt * 4);
      }
    }
    if (!leaving && character.feet.y < FALL) {
      leaving = true;
      status.phase = "leaving";
      const v = character.body.velocity;
      outgoing = { edge: "mouse-hole", ...relative(hole, { position: camera.position.toArray() as V3, look: camera.getWorldDirection(new Vector3()).toArray() as V3, velocity: [v.x, v.y, v.z] }), phase: "fall" };
    }
  };

  let drawn = "";
  const redraw = () => {
    const key = `${ui.g.toFixed(2)}|${ui.lamp}|${ui.scroll.toFixed(3)}|${ui.drag ? `${ui.drag.slider}|${ui.cursor.u.toFixed(3)},${ui.cursor.v.toFixed(3)}` : ""}`;
    if (key === drawn) return;
    drawn = key;
    drawScreen(built.mon.g, ui);
    built.mon.tex.needsUpdate = true;
  };

  const eye = new Vector3();
  const mtx = new Matrix4();
  const tilt = new Quaternion().setFromAxisAngle(X, -Math.PI / 2);
  const unit = new Vector3(1, 1, 1);
  const drawKeys = () => {
    physics.keys.forEach((k, i) => {
      mtx.compose(k.body.position, still, unit);
      built.kb.keys.setMatrixAt(i, mtx);
      mtx.compose(keyDown.copy(k.body.position).setY(k.body.position.y + 0.41), tilt, unit);
      built.kb.tops.setMatrixAt(i, mtx);
    });
    built.kb.keys.instanceMatrix.needsUpdate = true;
    built.kb.tops.instanceMatrix.needsUpdate = true;
  };
  let lit = 1;
  let frame = 0;
  let raf = 0;
  let last = 0;
  const render = (now: number) => {
    raf = 0;
    if (document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    step(dt);
    world.sync();
    character.place(camera, look.pitch, world.alpha, dt, { fov: 70, reduced: o.reduced });
    interact.update();
    drawKeys();
    redraw();
    built.arrow.position.set(SCREEN.x - SCREEN.w / 2 + ui.cursor.u * SCREEN.w, SCREEN.y + SCREEN.h / 2 - ui.cursor.v * SCREEN.h, SCREEN.z + 0.1);
    mouse.wheel.rotation.x = -wheelTurn;
    mouse.wheel.getWorldPosition(wheelCenter);
    wheelAxis.copy(X).applyQuaternion(physics.mouse.quaternion);
    (mouse.left.material as { opacity: number }).opacity = pressed ? 0.6 : 0;
    lit += ((ui.lamp ? 1 : 0) - lit) * Math.min(1, dt * 6);
    sun.intensity = 0.15 + 1.95 * lit;
    sky.intensity = 0.3 + 1.1 * lit;
    glow.intensity = (1 - lit) * 900;
    (built.light.bulb.material as { color: Color }).color.setRGB(0.25 + 0.75 * lit, 0.25 + 0.71 * lit, 0.25 + 0.61 * lit);
    const pulse = status.fly === "gone" ? 0 : (1 - lit) * (0.55 + 0.45 * Math.sin(clock * 3.1));
    (fly.glow.material as { opacity: number }).opacity = pulse;
    (fly.halo.material as { opacity: number }).opacity = pulse * 0.16;
    const flap = status.fly === "awake" ? Math.sin(clock * 60) * 0.5 : 0;
    fly.wingL.rotation.y = flap;
    fly.wingR.rotation.y = -flap;
    camera.getWorldPosition(eye);
    sound.buzz(status.fly === "awake" ? Math.max(0, 1 - eye.distanceTo(fly.group.position) / 18) : 0);
    sound.tick(clock);
    built.cup.steam.children.forEach((p, i) => {
      p.position.y = 10.5 + ((clock * 0.8 + i * 2) % 12);
      p.scale.setScalar(0.6 + ((clock * 0.8 + i * 2) % 12) / 10);
    });
    hand.update(dt);
    renderer.render(scene, camera);
    frame++;
    if (frame === 1) o.onRendered();
    if (outgoing) {
      o.onHandoff(outgoing);
      outgoing = null;
    }
    status.g = Math.round(ui.g * 100) / 100;
    status.lamp = ui.lamp;
    status.scroll = Math.round(ui.scroll * 100) / 100;
    status.button = pressed;
    o.root.dataset.frame = String(frame);
    o.root.dataset.yaw = look.yaw.toFixed(3);
    o.root.dataset.locked = String(look.locked);
    o.root.dataset.cursor = `${ui.cursor.u.toFixed(2)},${ui.cursor.v.toFixed(2)}`;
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

  const bodyOf = (id: string) => (id === "mouse" ? physics.mouse : id === "fly" ? flyBody : jugs.get(id)?.body ?? props.get(id)?.body ?? null);
  const probe = {
    stand(x: number, z: number, y = 0) {
      character.teleport(new Vector3(x, y, z), Y);
    },
    facePoint(x: number, y: number, z: number) {
      const d = new Vector3(x, y, z).sub(character.eye(1));
      look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
    },
    face(id: string, lift = 0) {
      const at = id === "wheel" ? mouse.wheel.getWorldPosition(new Vector3()) : id === "fly" ? fly.group.position.clone() : bodyOf(id)?.position.clone();
      if (at) probe.facePoint(at.x, at.y + lift, at.z);
    },
    look(dx: number, dy: number) {
      look.move(dx, dy);
    },
    position(id: string) {
      if (id === "fly-now") return fly.group.position.toArray();
      return bodyOf(id)?.position.toArray() ?? null;
    },
    placeOnButton(id: string) {
      const b = bodyOf(id);
      if (!b) return false;
      const local = new Vector3(-1.3, 0, -1.6).applyQuaternion(physics.mouse.quaternion).add(physics.mouse.position);
      const hit = world.raycast(local.clone().setY(30), new Vector3(0, -1, 0), 60, (x) => x === physics.mouse);
      if (!hit) return false;
      b.teleport(hit.point.clone().setY(hit.point.y + 0.03));
      return true;
    },
    park(u: number, v: number) {
      const at = new Vector3(PAD.x + (u - 0.5) * 2 * TRAVEL.x, physics.mouse.position.y, PAD.z + (v - 0.5) * 2 * TRAVEL.z).add(physics.mouseCenter).setY(physics.mouse.position.y);
      physics.mouse.teleport(at);
      physics.glide.v.set(0, 0, 0);
    },
    move(id: string, x: number, y: number, z: number) {
      bodyOf(id)?.teleport(new Vector3(x, y, z));
    },
    shove(dx: number, dz: number) {
      physics.glide.v.set(dx, 0, dz);
    },
    setLamp(on: boolean) {
      ui.lamp = on;
    },
    setGravity(g: number) {
      ui.g = g;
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
      jugs.forEach((j) => j.dispose());
      jugs.clear();
      interact.dispose();
      hand.dispose();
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

export type Desk = ReturnType<typeof createDesk>;
