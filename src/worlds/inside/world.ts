import { Color, FogExp2, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3, type Mesh, type Object3D } from "three";
import { CharacterController, Grabber, convexGeometry, type Body } from "../../engine/physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../../engine/look";
import { createInteract } from "../../engine/interact";
import { createRenderer, disposeShared, disposeTree, fit, moonlight } from "../../engine/style";
import { createJug, type Jug } from "../../engine/props/jug";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { PLACES_ITEM, PLACES_UNLOCK, registerPlaces } from "../../pocket/places";
import type { Handoff } from "../../engine/handoff";
import { absolute, frameOf, relative, type V3 } from "../../engine/portals";
import { edgeOpen } from "../../secrets/keys";
import { CAP, OMEGA, R_WATER, SPAWN, Z_CAP, angleBetween, inward, phiOf, rOf, radial, standing } from "./layout";
import { capPose, createPhysics, stepBubbles } from "./physics";
import { bubbleMesh, buildScene, coinModel, dropModel, flake, grain } from "./scene";
import { createSound } from "./sound";
import { mountHidden } from "./hidden";

export interface InsideStatus {
  phase: "play" | "leaving";
  held: string;
  under: boolean;
  cap: number;
  seal: boolean;
  open: boolean;
  grounded: boolean;
}

export interface InsideOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus: (s: InsideStatus) => void;
  arrival: Handoff | null;
  onHandoff: (h: Handoff) => void;
  onRendered: () => void;
}

interface JugSpot {
  id: string;
  phi: number;
  z: number;
  fill: number;
  capped: boolean;
}

const JUGS: JugSpot[] = [
  { id: "jug-full", phi: 0.16, z: 5.2, fill: 1, capped: true },
  { id: "jug-half", phi: -0.12, z: 6.4, fill: 0.5, capped: false },
  { id: "jug-empty", phi: 0.3, z: -1.5, fill: 0, capped: true },
  { id: "jug-sky", phi: Math.PI - 0.1, z: -2.5, fill: 1, capped: true },
  { id: "jug-sky-2", phi: Math.PI + 0.25, z: -4, fill: 0.3, capped: false },
];

const LOOSE: { id: string; phi: number; z: number; kind: "grain" | "flake" }[] = [
  { id: "grain-0", phi: -0.25, z: 1, kind: "grain" },
  { id: "grain-1", phi: 0.42, z: 8, kind: "grain" },
  { id: "grain-2", phi: 2.2, z: -4, kind: "grain" },
  { id: "grain-3", phi: Math.PI + 0.1, z: -6.5, kind: "grain" },
  { id: "grain-4", phi: -2.6, z: -1, kind: "grain" },
  { id: "flake", phi: -0.5, z: -3, kind: "flake" },
];

const FULL = 0.55;
const OPEN_AT = CAP.turns * Math.PI * 2;
const HEAVY_SINK = 2.2;
const LIFT = 3.6;

export function createInside(o: InsideOptions) {
  registerPlaces();
  const renderer = createRenderer(o.canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(70, 1, 0.05, 700);
  const hand = carryPocket(scene, camera);
  const light = moonlight(scene, { sun: 1.7, sky: 1.1 });
  const physics = createPhysics();
  const world = physics.world;
  const built = buildScene();
  scene.add(built.root, built.space);
  const fog = new FogExp2(new Color("#0b5a70"), 0.006);
  scene.fog = fog;
  const sound = createSound();
  const earRight = new Vector3();
  sound.listen(() => ({ pos: camera.position, right: earRight.set(1, 0, 0).applyQuaternion(camera.quaternion) }));

  const character = new CharacterController(world, { position: radial(SPAWN.phi, R_WATER, SPAWN.z), up: inward(SPAWN.phi) });
  const baseSpeed = character.o.speed;
  const grabber = new Grabber(world, character.body);
  const look = new Look({ yaw: SPAWN.yaw, pitch: SPAWN.pitch });
  const controls = new Controls();
  const status: InsideStatus = { phase: "play", held: "", under: false, cap: 0, seal: false, open: false, grounded: false };

  const names = new Map<Body, string>();
  const jugs = new Map<string, Jug>();
  for (const s of JUGS) {
    const jug = createJug(world, scene, { position: radial(s.phi, R_WATER + 0.01, s.z), quaternion: standing(s.phi), fill: s.fill, capped: s.capped, name: s.id });
    jugs.set(s.id, jug);
    names.set(jug.body, s.id);
  }
  const loose = new Map<string, { body: Body; object: Mesh }>();
  for (const l of LOOSE) {
    const object = l.kind === "grain" ? grain(l.id.length + l.z) : flake();
    const hull = convexGeometry(object.geometry, 24);
    object.geometry.translate(-hull.center.x, -hull.center.y, -hull.center.z);
    const q = standing(l.phi);
    const body = world.add({ shape: hull.shape, position: radial(l.phi, R_WATER - 0.6, l.z), quaternion: q, density: 300, friction: 0.7, name: l.id });
    world.bind(body, object);
    scene.add(object);
    loose.set(l.id, { body, object });
    names.set(body, l.id);
  }
  const bubbles = physics.bubbles.map((b) => {
    const mesh = bubbleMesh(built.bubble);
    world.bind(b.body, mesh);
    scene.add(mesh);
    return mesh;
  });
  world.bind(physics.cap, built.cap.group);
  const drop = dropModel();
  const coin = coinModel();
  scene.add(drop, coin);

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
  const offs: (() => void)[] = [];
  for (const [id, jug] of jugs) offs.push(interact.register({ id, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => grabAt(jug.body, jug.object) }));
  offs.push(mountHidden({ scene, world, character, interact, grabber }));
  for (const [id, l] of loose) offs.push(interact.register({ id, label: id === "flake" ? "Seal flake" : "Grain of sand", object: l.object, enabled: () => !l.body.held, act: () => grabAt(l.body, l.object) }));
  offs.push(
    interact.register({
      id: "drop",
      label: "Drop of water",
      object: drop,
      enabled: () => drop.visible,
      act: () => {
        if (pocket.give(PLACES_ITEM.drop)) sound.take();
      },
    }),
    interact.register({
      id: "coin",
      label: "Coin",
      object: coin,
      enabled: () => coin.visible,
      act: () => {
        if (pocket.give(PLACES_ITEM.coin)) sound.take();
      },
    }),
  );

  const arrival = o.arrival?.edge === "jug" ? o.arrival : null;
  let turned = 0;
  let strain = 0;
  let seal = !arrival;
  let open = !!arrival;
  let openClock = arrival ? 3.5 : 0;
  let lastClick = 0;
  let lastCreak = 0;
  let clock = 0;
  const capQ = new Quaternion();
  const Z = new Vector3(0, 0, 1);
  offs.push(
    interact.register({
      id: "cap",
      label: "Cap",
      object: built.cap.group,
      enabled: () => !open,
      grip: {
        motion: { kind: "turn", axis: Z, center: new Vector3(0, 0, Z_CAP) },
        move: (a) => {
          if (open) return 0;
          if (a < 0 && turned <= 0) {
            if (clock - lastCreak > 0.4) {
              lastCreak = clock;
              sound.creak();
            }
            return 0;
          }
          if (seal) {
            strain += a;
            if (strain < CAP.seal) return 0;
            seal = false;
            sound.crack();
            return 0;
          }
          const next = Math.max(0, Math.min(OPEN_AT, turned + a));
          const applied = next - turned;
          turned = next;
          if (Math.abs(turned - lastClick) > 0.45) {
            lastClick = turned;
            sound.click();
          }
          if (turned >= OPEN_AT) {
            open = true;
            sound.gush();
          }
          return applied;
        },
        end: () => (strain = 0),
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

  const sunk = new Set<Body>();
  let under = false;
  const heavy = () => {
    const h = grabber.held;
    const jugId = h ? names.get(h) : undefined;
    return (jugId && jugs.get(jugId)!.fill > FULL) || pocket.held() === "hammer";
  };
  const sink = (b: Body, on: boolean) => {
    for (const t of physics.tiles) world.ignorePair(b, t.body, on);
    if (on) sunk.add(b);
    else sunk.delete(b);
  };
  const setUnder = (on: boolean) => {
    if (on === under) return;
    under = on;
    for (const t of physics.tiles) character.setIgnored(t.body, on);
    sink(character.body, on);
    if (on && grabber.held && !sunk.has(grabber.held)) sink(grabber.held, true);
    character.o.speed = on ? baseSpeed * 0.5 : baseSpeed;
    if (on) sound.plunge();
    else sound.surface();
  };
  const offGrab = grabber.onChange((b) => {
    status.held = b ? names.get(b) ?? "" : "";
    if (b && under && !sunk.has(b)) sink(b, true);
  });

  const out = new Vector3();
  const buoy = (b: Body, h: number, lift: number, wet: number) => {
    const r = rOf(b.position);
    if (r < 1e-3) return;
    out.set(b.position.x / r, b.position.y / r, 0);
    const vr = b.velocity.dot(out);
    b.velocity.addScaledVector(out, -(OMEGA * OMEGA * r + lift) * h * wet);
    b.velocity.addScaledVector(out, -vr * (1 - Math.exp(-2.4 * h)) * wet);
    b.velocity.multiplyScalar(1 - (1 - Math.exp(-0.8 * h)) * wet);
  };
  const bubbleClock = { t: 0, next: 1.2 };
  const offStep = world.onStep((h) => {
    stepBubbles(physics, bubbleClock, h, () => sound.pop());
    if (!under && heavy() && character.grounded && character.ground?.body?.name === "water") setUnder(true);
    if (under) {
      const feet = rOf(character.feet);
      const wet = feet > R_WATER - 0.3 ? 1 : 0;
      buoy(character.body, h, heavy() ? -HEAVY_SINK : LIFT, wet);
      if (!heavy() && character.grounded && !character.launched) character.launch(character.body.velocity.clone().addScaledVector(character.up, 2.2), 0.5);
      if (!heavy() && feet < R_WATER - 0.25) setUnder(false);
    }
    for (const b of sunk) {
      if (b === character.body) continue;
      const r = rOf(b.position);
      const jugId = names.get(b);
      const dense = jugId ? jugs.get(jugId)!.fill > FULL : false;
      const wet = r > R_WATER - b.radius - 0.12 ? 1 : 0;
      if (!b.held) buoy(b, h, dense ? -1.4 : 3, wet);
      if (!(b.held && under) && r < R_WATER - b.radius - 0.08) sink(b, false);
    }
    if (open) {
      openClock += h;
      const p = capPose(turned);
      p.z += openClock * openClock * 4;
      physics.cap.drive(p, capQ.setFromAxisAngle(Z, turned + openClock * 3), h);
      const pull = Math.max(0, 1 - openClock / 3.5) * 14;
      const suck = (b: Body) => {
        const toward = out.set(-b.position.x * 0.5, -b.position.y * 0.5, Z_CAP + 4 - b.position.z);
        const d = toward.length();
        return toward.normalize().multiplyScalar((pull * h * 30) / (8 + d));
      };
      for (const b of [...[...jugs.values()].map((j) => j.body), ...[...loose.values()].map((l) => l.body)]) if (!b.held) b.velocity.add(suck(b));
      if (pull > 0) character.launch(character.body.velocity.clone().add(suck(character.body)), 0.3);
    } else physics.cap.drive(capPose(turned), capQ.setFromAxisAngle(Z, turned), h);
  });

  let flight: { phi: number; minR: number } | null = null;
  const watchFlight = () => {
    const feet = character.feet;
    if (!character.grounded) {
      flight ??= { phi: phiOf(feet), minR: 99 };
      flight.minR = Math.min(flight.minR, rOf(feet));
      return;
    }
    if (flight && flight.minR < 3 && character.ground?.body?.name === "water" && angleBetween(phiOf(feet), flight.phi) > 1.5) pocket.unlock(PLACES_UNLOCK.fellUp);
    flight = null;
  };

  const offImpact = world.onImpact((imp) => {
    if (names.has(imp.a) && jugs.has(names.get(imp.a)!)) return;
    if (names.has(imp.b) && jugs.has(names.get(imp.b)!)) return;
    const m = Math.min(imp.a.dynamic ? imp.a.mass : 60, imp.b.dynamic ? imp.b.mass : 60);
    sound.impact(imp.speed, m, imp.point);
  });

  let slow = 0;
  const offTime = pocket.onUse(PLACES_ITEM.time, () => (slow = 2.6));

  const mouth = frameOf("jug", "inside");
  if (arrival) {
    const pose = absolute(mouth, arrival);
    const eyeAt = new Vector3(...pose.position);
    const v = new Vector3(...pose.velocity);
    const out = new Vector3(v.x, v.y, 0);
    if (out.lengthSq() < 1e-8) out.set(eyeAt.x, eyeAt.y, 0);
    const up = out.normalize().negate();
    character.teleport(eyeAt.clone().addScaledVector(up, -character.o.eye), up);
    character.launch(v, 1.2);
    const d = new Vector3(...pose.look).applyQuaternion(character.view(0).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -character.yaw)).invert());
    look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
  }

  let spinAngle = 0;
  let leaving = false;
  let outgoing: Handoff | null = null;
  const step = (dt: number) => {
    controls.read(character.input);
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    grabber.aim(character.eye(1), aimDir(new Vector3()));
    world.step(dt);
    clock += dt;
    watchFlight();
    slow = Math.max(0, slow - dt);
    spinAngle -= OMEGA * dt * (slow > 0 ? 0.25 : 1);
    if (!leaving && character.body.position.z > Z_CAP + CAP.thick + 0.9 && edgeOpen("jug", "inside")) {
      leaving = true;
      status.phase = "leaving";
      const v = character.body.velocity;
      outgoing = { edge: "jug", ...relative(mouth, { position: camera.position.toArray() as V3, look: camera.getWorldDirection(new Vector3()).toArray() as V3, velocity: [v.x, v.y, v.z] }) };
    }
  };

  const eye = new Vector3();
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
    built.space.rotation.z = spinAngle;
    light.rotation.z = spinAngle;
    built.sea.dimples.length = 0;
    if (!under && character.grounded) built.sea.dimples.push({ at: character.feet, depth: 0.35 });
    for (const jug of jugs.values()) if (!sunk.has(jug.body) && rOf(jug.body.position) > R_WATER - 0.8) built.sea.dimples.push({ at: jug.body.position, depth: 0.12 });
    built.sea.update(clock, o.reduced);
    built.foam.update(clock);
    built.bubble.uniforms.uTime.value = clock;
    bubbles.forEach((m, i) => m.scale.setScalar(physics.bubbles[i].live ? 1 + Math.sin(clock * 5 + i) * 0.03 : 0.001));
    drop.visible = !pocket.has(PLACES_ITEM.drop) && !pocket.has(PLACES_ITEM.rainbow);
    drop.rotation.set(clock * 0.7, clock * 1.1, 0);
    coin.visible = !pocket.has(PLACES_ITEM.coin);
    built.cap.group.visible = openClock < 3;
    (built.glow.material as { opacity: number }).opacity = open ? 0 : seal ? 0 : Math.min(0.8, 0.1 + turned / OPEN_AT);
    camera.getWorldPosition(eye);
    const wet = rOf(eye) > R_WATER;
    fog.density = wet ? 0.11 : 0.006;
    sound.underwater(wet);
    o.root.dataset.wet = String(wet);
    hand.update(dt);
    renderer.render(scene, camera);
    frame++;
    if (frame === 1) o.onRendered();
    if (outgoing) {
      o.onHandoff(outgoing);
      outgoing = null;
    }
    status.under = under;
    status.cap = Math.round(turned * 100) / 100;
    status.seal = seal;
    status.open = open;
    status.grounded = character.grounded;
    o.root.dataset.frame = String(frame);
    o.root.dataset.yaw = look.yaw.toFixed(3);
    o.root.dataset.locked = String(look.locked);
    o.root.dataset.r = rOf(character.feet).toFixed(2);
    o.root.dataset.z = character.feet.z.toFixed(2);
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

  const bodyOf = (id: string) => jugs.get(id)?.body ?? loose.get(id)?.body;
  const probe = {
    stand(phi: number, z: number, r = R_WATER) {
      setUnder(false);
      character.teleport(radial(phi, r, z), inward(phi));
    },
    facePoint(x: number, y: number, z: number) {
      const eyeAt = character.eye(1);
      const d = new Vector3(x, y, z).sub(eyeAt);
      const local = d.applyQuaternion(character.view(0).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -character.yaw)).invert());
      look.set(Math.atan2(-local.x, -local.z), Math.atan2(local.y, Math.hypot(local.x, local.z)));
    },
    face(id: string) {
      const b = id === "drop" ? null : id === "coin" ? null : bodyOf(id);
      const at = b ? b.position : id === "drop" ? drop.position : coin.position;
      probe.facePoint(at.x, at.y, at.z);
    },
    look(dx: number, dy: number) {
      look.move(dx, dy);
    },
    jug(id: string) {
      const j = jugs.get(id);
      return j ? { fill: j.fill, r: rOf(j.body.position), sunk: sunk.has(j.body), tipped: j.tipped } : null;
    },
    grab(id: string) {
      const b = bodyOf(id);
      if (b) grabber.grab(b, b.position.clone(), camera.position);
    },
    turnCap(a: number) {
      const t = interact.hovered;
      return t?.id === "cap" ? t.grip!.move(a) : null;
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
      const f = character.feet;
      return { r: rOf(f), phi: phiOf(f), z: f.z, grounded: character.grounded };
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
      offTime();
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

export type Inside = ReturnType<typeof createInside>;
