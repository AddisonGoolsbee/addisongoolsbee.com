import { Group, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { pocketName } from "../../pocket/name";
import { showSecretMessage } from "../../utils/message";
import { CharacterController, Grabber, World, box, dominantField, solveLaunch, type Body } from "../../engine/physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../../engine/look";
import type { Handoff } from "../../engine/handoff";
import { createInteract } from "../../engine/interact";
import { absolute, frameOf, relative } from "../../engine/portals";
import { edgeOpen } from "../../secrets/keys";
import { createRenderer, disposeShared, disposeTree, fit, moonlight } from "../../engine/style";
import { buildOrbit, fields } from "./orbit";
import { pocket } from "../../pocket";
import { carryPocket } from "../../pocket/hand";
import { createJug, type Jug } from "../../engine/props/jug";
import { berryPlanet, crate, feather, flag, juggleBall, moonRock, mushroom, page, ringPlanet, steelBall, vaultDial, type Prop } from "./props";
import { buildMoonBelow, moonMatrix } from "../station/moonBelow";
import { DOOR, DROP, PASSAGE, RAMP, buildRoom, rampAt } from "./room";
import { createSound } from "./sound";
import { createPortals, frame as portalFrame } from "../../engine/portal";
import { mountImpossible } from "../impossible";
import { mountHidden } from "./hidden";

export interface LabStatus {
  held: string;
  field: string;
  grounded: boolean;
  launches: number;
  throws: number;
  door: number;
}

export interface LabOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus: (s: LabStatus) => void;
  arrival: Handoff | null;
  leave: (route: string, handoff: Handoff) => void;
  shown: () => void;
}

interface Placed {
  prop: Prop;
  body: Body;
  spawn: { position: Vector3; quaternion: Quaternion };
  lost: number;
}

const SPAWN = new Vector3(0.4, 0, 5.2);
const LAB_FRAME = frameOf("lab", "lab");

interface JugSpot {
  id: string;
  at: Vector3;
  fill: number;
  capped?: boolean;
  quaternion?: Quaternion;
}

const SLOPE = Math.atan2(RAMP.rise, RAMP.low - RAMP.high);

const JUGS: JugSpot[] = [
  { id: "jug-stack-0", at: new Vector3(-1.9, 0, 2.75), fill: 1 },
  { id: "jug-stack-1", at: new Vector3(-1.9, 0.537, 2.75), fill: 0.45 },
  { id: "jug-full", at: new Vector3(-0.45, 0, 3.35), fill: 1 },
  { id: "jug-empty", at: new Vector3(1.15, 0, 3.05), fill: 0 },
  { id: "jug-open", at: new Vector3(5.24, 1.13, 4.7), fill: 0.5, capped: false },
  { id: "jug-slope", at: new Vector3(-4.6, rampAt(-4.6), 4.4), fill: 0.85, quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -SLOPE) },
];

interface PlacedJug {
  jug: Jug;
  spot: JugSpot;
  spawn: { position: Vector3; quaternion: Quaternion };
  lost: number;
}
const CYCLE = 5.5;

function layout(): [Prop, [number, number, number], number?][] {
  const out: [Prop, [number, number, number], number?][] = [];
  for (let i = 0; i < 6; i++) out.push([crate(i), [1.6 + (i < 3 ? 0 : 0.02), 0.25 + (i % 3) * 0.5 + (i < 3 ? 0 : 0), i < 3 ? 1.2 : -0.2]]);
  out.push([crate(6), [1.6, 1.75, 1.2]]);
  out.push([juggleBall(0), [-2.4, 0.95, 1.1]], [juggleBall(1), [-2.2, 0.95, 1.35]], [juggleBall(2), [-2.0, 0.95, 1.05]]);
  out.push([mushroom(0), [-1.5, 0.95, 1.3]], [mushroom(1), [-1.25, 0.95, 1.05]], [mushroom(2), [-1.0, 0.95, 1.35]]);
  for (let i = 0; i < 5; i++) out.push([moonRock(i), [3.4 + (i % 3) * 0.6, 0.35, -2.2 - Math.floor(i / 3) * 0.8 + (i % 2) * 0.3]]);
  out.push([ringPlanet(), [-5.5, 2.65, -2.2]], [berryPlanet(), [-5.5, 2.6, -3.4]]);
  ["Addison", "High five", "Projects", "Hello!"].forEach((w, i) => out.push([page(i, w), [5.5, 1.2, 2.6 + i * 0.5], i]));
  out.push([vaultDial(), [-1.2, 0.95, 1.6]]);
  out.push([flag(), [2.3, 0.06, 3.4]]);
  out.push([steelBall(), [DROP.x + DROP.gap / 2, 0.09, DROP.z]], [feather(), [DROP.x - DROP.gap / 2, 0.01, DROP.z]]);
  return out;
}

export function createLab(o: LabOptions) {
  const renderer = createRenderer(o.canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(70, 1, 0.05, 3000);
  const hand = carryPocket(scene, camera);
  moonlight(scene, { sun: 1.4, sky: 1.25 });
  const world = new World({ gravity: fields() });
  const room = buildRoom(world);
  const orbit = buildOrbit(world, room.pad, room.ring);
  const moon = buildMoonBelow(moonMatrix({ station: frameOf("lab", "station"), here: LAB_FRAME }));
  scene.add(room.group, orbit.group, moon.group);
  const arrived = o.arrival?.edge === "lab" ? absolute(LAB_FRAME, o.arrival) : null;
  const character = new CharacterController(world, { position: arrived ? new Vector3(...arrived.position) : SPAWN });
  if (arrived) character.body.velocity.set(...arrived.velocity);
  const grabber = new Grabber(world, character.body);
  const look = new Look({ pitch: -0.08 });
  if (arrived) look.set(Math.atan2(-arrived.look[0], -arrived.look[2]), Math.asin(arrived.look[1]));
  const controls = new Controls();
  const sound = createSound();
  const earRight = new Vector3();
  sound.listen(() => ({ pos: camera.position, right: earRight.set(1, 0, 0).applyQuaternion(camera.quaternion) }));
  const placed = new Map<string, Placed>();
  const status: LabStatus = { held: "", field: "room", grounded: false, launches: 0, throws: 0, door: arrived ? DOOR.open : 0 };

  const flat = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  for (const [prop, at, tilt] of layout()) {
    const q = prop.id === "flag" ? flat.clone() : prop.id === "feather" ? new Quaternion() : prop.id.startsWith("page") ? new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2 + (tilt ?? 0) * 0.08) : new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), at[0] * 1.7);
    const body = world.add({ ...prop.body, position: new Vector3(...at), quaternion: q, item: prop.item, name: prop.id });
    world.bind(body, prop.object);
    scene.add(prop.object);
    const p: Placed = { prop, body, spawn: { position: body.position.clone(), quaternion: q.clone() }, lost: 0 };
    placed.set(prop.id, p);
  }
  const jugs = new Map<string, PlacedJug>();
  const names = new Map<Body, string>();
  for (const p of placed.values()) names.set(p.body, p.prop.id);
  for (const spot of JUGS) {
    const jug = createJug(world, scene, { position: spot.at, quaternion: spot.quaternion, fill: spot.fill, capped: spot.capped, name: spot.id });
    jugs.set(spot.id, { jug, spot, spawn: { position: new Vector3(), quaternion: new Quaternion() }, lost: 0 });
    names.set(jug.body, spot.id);
  }
  for (let i = 0; i < 90; i++) world.fixedStep();
  for (const p of placed.values()) {
    p.spawn.position.copy(p.body.position);
    p.spawn.quaternion.copy(p.body.quaternion);
  }
  for (const j of jugs.values()) {
    j.spawn.position.copy(j.jug.body.position);
    j.spawn.quaternion.copy(j.jug.body.quaternion);
  }
  world.sync();

  const ray = new Raycaster();
  const ndc = new Vector2();
  const aimDir = (out: Vector3) => {
    const center = look.centered;
    ndc.set(center ? 0 : look.aim.x, center ? 0 : look.aim.y);
    ray.setFromCamera(ndc, camera);
    return out.copy(ray.ray.direction);
  };


  const drop = () => {
    grabber.release();
  };
  const throwHeld = () => {
    if (!grabber.held) return false;
    grabber.throw(aimDir(new Vector3()), character.up);
    status.throws++;
    return true;
  };

  const interact = createInteract({
    root: o.root,
    surface: o.canvas,
    camera,
    look,
    intercept: (source) => {
      sound.unlock();
      return source === "key" ? !!grabber.held : throwHeld();
    },
  });
  const portals = createPortals({ scene, world, cell: "room" });
  portals.follow(character, grabber, look);
  const offLabCell = portals.cell("room", [room.group, orbit.group, moon.group]);
  const fold = mountImpossible({ scene, world, portals, interact, grabber, character, camera, look, root: o.root, origin: new Vector3(0, -30, 0), door: portalFrame(new Vector3(-3.7, 0, -5.4), new Vector3(-1, 0, 0)), cell: "room", grab: (body, object) => {
    const hit = ray.intersectObject(object, true)[0];
    grabber.grab(body, hit ? hit.point : body.position.clone(), camera.position);
  }, depart: (route, handoff) => {
    away = route;
    departure = handoff;
  } });

  const targets = new Map<string, () => void>();
  const pickUp = (p: Placed) => {
    if (p.body.item) {
      if (pocket.give(p.body.item)) {
        world.remove(p.body);
        scene.remove(p.prop.object);
        disposeTree(p.prop.object);
        targets.get(p.prop.id)?.();
        targets.delete(p.prop.id);
        placed.delete(p.prop.id);
        names.delete(p.body);
        return;
      }
      showSecretMessage(`Your ${pocketName} already has one.`, 2600);
    }
    const hit = ray.intersectObject(p.prop.object, true)[0];
    grabber.grab(p.body, hit ? hit.point : p.body.position.clone(), camera.position);
  };
  for (const p of placed.values()) {
    targets.set(
      p.prop.id,
      interact.register({
        id: p.prop.id,
        label: p.prop.label,
        object: p.prop.object,
        enabled: () => !p.body.held,
        act: () => pickUp(p),
      }),
    );
  }
  for (const [id, j] of jugs) {
    targets.set(
      id,
      interact.register({
        id,
        label: "Water jug",
        object: j.jug.object,
        enabled: () => !j.jug.body.held,
        act: () => {
          const hit = ray.intersectObject(j.jug.object, true)[0];
          grabber.grab(j.jug.body, hit ? hit.point : j.jug.body.position.clone(), camera.position);
        },
      }),
    );
  }
  mountHidden({ scene, world, character, interact, grabber });
  const hinge = new Group();
  hinge.position.set(room.door.position.x - DOOR.half, 0, room.door.position.z);
  hinge.rotation.y = status.door;
  room.door.position.set(DOOR.half, room.door.position.y, 0);
  hinge.add(room.door);
  room.group.add(hinge);
  hinge.updateMatrixWorld(true);
  const doorAt = new Vector3();
  const doorTurn = new Quaternion();
  const doorBody = world.add({ shape: box(DOOR.half * 2, DOOR.height, 0.08), kind: "kinematic", position: room.door.getWorldPosition(doorAt).clone(), quaternion: room.door.getWorldQuaternion(doorTurn).clone() });
  const hingeAxis = new Vector3(0, 1, 0);
  const hingeAt = hinge.position.clone();
  targets.set(
    "station-door",
    interact.register({
      id: "station-door",
      label: "Station",
      object: room.door,
      grip: {
        motion: { kind: "turn", axis: hingeAxis, center: hingeAt },
        move: (angle) => {
          const next = Math.max(0, Math.min(DOOR.open, hinge.rotation.y + angle));
          const applied = next - hinge.rotation.y;
          hinge.rotation.y = next;
          hinge.updateMatrixWorld(true);
          status.door = Math.round(next * 100) / 100;
          return applied;
        },
      },
    }),
  );
  let armed = false;
  let departure: Handoff | null = null;
  let away = "/station";
  const jugBodies = new Set([...jugs.values()].map((j) => j.jug.body));
  const offGrab = grabber.onChange((b) => {
    status.held = b ? names.get(b)! : "";
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.code === "KeyE" && !e.repeat && grabber.held) drop();
  };
  window.addEventListener("keydown", onKey);

  const offImpact = world.onImpact((imp) => {
    if (jugBodies.has(imp.a) || jugBodies.has(imp.b)) return;
    const m = Math.min(imp.a.dynamic ? imp.a.mass : 50, imp.b.dynamic ? imp.b.mass : 50);
    sound.impact(imp.speed, m, imp.point);
  });

  const touch = createTouchControls(o.root, controls);
  const binding = bindLook(o.canvas, look, { controls, claim: touch.claim });
  window.addEventListener("keydown", sound.unlock);
  o.root.addEventListener("pointerdown", sound.unlock);

  const still = new Quaternion();
  const drops: [string, Vector3][] = [
    ["steel-ball", room.drop.ball],
    ["feather", room.drop.feather],
  ];
  let clock = CYCLE - 1;
  let flutter = 0;
  const dropTest = (dt: number) => {
    clock += dt;
    if (clock >= CYCLE) {
      clock = 0;
      for (const [id, at] of drops) {
        const p = placed.get(id);
        if (!p || p.body.held || (id === "feather" && pocket.has("feather"))) continue;
        p.body.teleport(at, id === "feather" ? still.setFromAxisAngle(new Vector3(0, 1, 0), flutter) : still.identity());
      }
    }
  };
  const side = new Vector3();
  const offFlutter = world.onStep((h) => {
    flutter += h;
    const f = placed.get("feather");
    if (!f || f.body.held || f.body.sleeping || f.body.position.y < 0.08) return;
    const home = room.drop.feather;
    side.set(Math.sin(flutter * 3.1) * 5 - (f.body.position.x - home.x) * 8, 0, -(f.body.position.z - home.z) * 8).multiplyScalar(f.body.mass);
    f.body.applyForce(side);
    f.body.angular.set(Math.sin(flutter * 3.1) * 1.4, 0.6, Math.cos(flutter * 2.3) * 1.1);
  });

  let pad: { id: string; charge: number } | null = null;
  let lostSelf = 0;
  const step = (dt: number) => {
    controls.read(character.input);
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    const feet = character.feet;
    const on = orbit.pads.find((p) => character.grounded && feet.distanceTo(p.at) < 0.75);
    if (on && !character.launched) {
      pad = pad?.id === on.id ? { id: on.id, charge: pad.charge + dt } : { id: on.id, charge: 0 };
      if (pad.charge > 0.35) {
        const target = on.to.clone().addScaledVector(on.toUp, character.ride);
        character.launch(solveLaunch(world.fields, character.body.position, target, on.time, world.fixed / world.substeps), on.time);
        status.launches++;
        sound.whoosh();
        pad = null;
      }
    } else pad = null;
    const dir = aimDir(new Vector3());
    grabber.aim(character.eye(1), dir);
    dropTest(dt);
    doorBody.drive(room.door.getWorldPosition(doorAt), room.door.getWorldQuaternion(doorTurn), dt);
    world.step(dt);
    const at = character.feet;
    if (at.z < PASSAGE.cross - 0.2) armed = true;
    if (armed && at.z >= PASSAGE.cross && at.x > PASSAGE.x0 && at.x < PASSAGE.x1 && edgeOpen("lab", "lab")) {
      const pose = { position: at.toArray(), look: camera.getWorldDirection(new Vector3()).toArray(), velocity: character.body.velocity.toArray() };
      departure = { edge: "lab", ...relative(LAB_FRAME, pose) };
    }
    const dominant = dominantField(world.fields, character.body.position);
    status.field = dominant < 0 ? "space" : dominant === 0 ? "room" : (world.fields[dominant] as { name: string }).name;
    status.grounded = character.grounded;
    lostSelf = dominant < 0 && !character.launched ? lostSelf + dt : 0;
    if (lostSelf > 2.5 || feet.length() > 70) {
      grabber.release();
      character.teleport(SPAWN, new Vector3(0, 1, 0));
      look.set(0, -0.08);
      lostSelf = 0;
    }
    for (const p of placed.values()) {
      const far = p.body.position.length() > 80 || (dominantField(world.fields, p.body.position) < 0 && !p.body.held);
      p.lost = far ? p.lost + dt : 0;
      if (p.lost > 5) {
        p.body.teleport(p.spawn.position, p.spawn.quaternion);
        p.prop.object.scale.setScalar(0.01);
        p.lost = 0;
      }
      const s = p.prop.object.scale.x;
      if (s < 1) p.prop.object.scale.setScalar(Math.min(1, s + dt * 3));
    }
    for (const j of jugs.values()) {
      const b = j.jug.body;
      const far = b.position.length() > 80 || (dominantField(world.fields, b.position) < 0 && !b.held);
      j.lost = far ? j.lost + dt : 0;
      if (j.lost > 5) {
        b.teleport(j.spawn.position, j.spawn.quaternion);
        j.jug.fill = j.spot.fill;
        j.jug.object.scale.setScalar(0.01);
        j.lost = 0;
      }
      const s = j.jug.object.scale.x;
      if (s < 1) j.jug.object.scale.setScalar(Math.min(1, s + dt * 3));
    }
  };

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
    character.place(camera, look.pitch, world.alpha, dt, { fov: character.launched && !o.reduced ? 80 : 70, reduced: o.reduced });
    interact.update();
    for (const p of orbit.pads) p.ring.rotation.z += dt * (pad?.id === p.id ? 9 : 0.8);
    moon.update(now / 1000);
    hand.update(dt);
    fold.update();
    portals.render(renderer, scene, camera);
    if (frame === 0) o.shown();
    if (departure) {
      o.leave(away, departure);
      return;
    }
    frame++;
    o.root.dataset.frame = String(frame);
    o.root.dataset.yaw = look.yaw.toFixed(3);
    o.root.dataset.pitch = look.pitch.toFixed(3);
    o.root.dataset.locked = String(look.locked);
    o.root.dataset.awake = String(world.awake);
    o.onStatus({ ...status });
    raf = requestAnimationFrame(render);
  };

  const resize = () => {
    fit(renderer, camera, o.root, 70);
    portals.render(renderer, scene, camera);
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
  o.root.dataset.bodies = String(placed.size);

  const bodyOf = (id: string) => placed.get(id)?.body ?? jugs.get(id)?.jug.body;
  const spawnOf = (id: string) => placed.get(id)?.spawn.position ?? jugs.get(id)?.spawn.position;
  const probe = {
    fold: fold.probe,
    screen(id: string) {
      const b = bodyOf(id);
      if (!b) return null;
      const v = b.position.clone().project(camera);
      const r = o.canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, visible: v.z < 1 };
    },
    position(id: string) {
      return bodyOf(id)?.position.toArray() ?? null;
    },
    moved(id: string) {
      const b = bodyOf(id);
      return b ? b.position.distanceTo(spawnOf(id)!) : 0;
    },
    jug(id: string) {
      const j = jugs.get(id)?.jug;
      return j ? { fill: j.fill, tipped: j.tipped, spilling: j.spilling, mass: j.body.mass, capped: j.capped, blob: j.blob } : null;
    },
    place(id: string, at: [number, number, number], velocity: [number, number, number], spin: [number, number, number]) {
      const b = jugs.get(id)?.jug.body;
      if (!b) return;
      b.teleport(new Vector3(...at));
      b.velocity.set(...velocity);
      b.angular.set(...spin);
    },
    face(id: string, lift = 0) {
      const b = bodyOf(id);
      if (b) probe.facePoint(b.position.x, b.position.y + lift, b.position.z);
    },
    facePoint(x: number, y: number, z: number) {
      const d = new Vector3(x, y, z).sub(character.eye(1));
      look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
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
    view() {
      return { eye: character.eye(1).toArray(), dir: camera.getWorldDirection(new Vector3()).toArray(), aim: aimDir(new Vector3()).toArray() };
    },
    look(dx: number, dy: number) {
      look.move(dx, dy);
    },
    press(code: string, down: boolean) {
      controls.press(code, down);
    },
    grab(id: string) {
      const p = placed.get(id);
      if (p) pickUp(p);
    },
    stand(x: number, z: number) {
      character.teleport(new Vector3(x, 0, z), new Vector3(0, 1, 0));
    },
  };

  return {
    probe,
    look,
    drop,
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
      offGrab();
      offImpact();
      offFlutter();
      targets.forEach((off) => off());
      targets.clear();
      jugs.forEach((j) => j.jug.dispose());
      jugs.clear();
      interact.dispose();
      hand.dispose();
      fold.dispose();
      offLabCell();
      portals.dispose();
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

export type Lab = ReturnType<typeof createLab>;
