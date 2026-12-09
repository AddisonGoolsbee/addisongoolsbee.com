import { PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { CharacterController, Grabber, World, dominantField, solveLaunch, type Body } from "../../engine/physics3d";
import { Look, bindLook } from "../../engine/look";
import { createInteract } from "../../engine/interact";
import { createRenderer, disposeShared, disposeTree, fit, moonlight } from "../../engine/style";
import { buildOrbit, fields } from "./orbit";
import { pocket } from "../../pocket";
import { berryPlanet, crate, feather, flag, jug, juggleBall, moonRock, mushroom, page, ringPlanet, steelBall, vaultDial, type Prop } from "./props";
import { DROP, buildRoom } from "./room";
import { createSound } from "./sound";

export interface LabStatus {
  held: string;
  field: string;
  grounded: boolean;
  launches: number;
  throws: number;
}

export interface LabOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  onStatus: (s: LabStatus) => void;
  onHome: () => void;
  onToast: (text: string) => void;
}

interface Placed {
  prop: Prop;
  body: Body;
  spawn: { position: Vector3; quaternion: Quaternion };
  lost: number;
}

const SPAWN = new Vector3(0.4, 0, 5.2);
const CYCLE = 5.5;

function layout(): [Prop, [number, number, number], number?][] {
  const out: [Prop, [number, number, number], number?][] = [];
  for (let i = 0; i < 6; i++) out.push([crate(i), [1.6 + (i < 3 ? 0 : 0.02), 0.25 + (i % 3) * 0.5 + (i < 3 ? 0 : 0), i < 3 ? 1.2 : -0.2]]);
  out.push([crate(6), [1.6, 1.75, 1.2]]);
  out.push([juggleBall(0), [-2.4, 0.95, 1.1]], [juggleBall(1), [-2.2, 0.95, 1.35]], [juggleBall(2), [-2.0, 0.95, 1.05]]);
  out.push([mushroom(0), [-1.5, 0.95, 1.3]], [mushroom(1), [-1.25, 0.95, 1.05]], [mushroom(2), [-1.0, 0.95, 1.35]]);
  out.push([jug(0, true), [-2.1, 0.27, 2.7]], [jug(1, true), [-1.75, 0.27, 2.75]], [jug(2, false), [-1.93, 0.8, 2.72]], [jug(3, false), [-5.5, 1.56, -3]]);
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
  const camera = new PerspectiveCamera(70, 1, 0.05, 400);
  moonlight(scene, { sun: 1.4, sky: 1.25 });
  const world = new World({ gravity: fields() });
  const room = buildRoom(world);
  const orbit = buildOrbit(world, room.pad, room.ring);
  scene.add(room.group, orbit.group);
  const character = new CharacterController(world, { position: SPAWN });
  const grabber = new Grabber(world, character.body);
  const look = new Look({ pitchRange: [-1.4, 1.4], reduced: o.reduced, pitch: -0.08 });
  const sound = createSound();
  const placed = new Map<string, Placed>();
  const byBody = new Map<Body, Placed>();
  const status: LabStatus = { held: "", field: "room", grounded: false, launches: 0, throws: 0 };

  const flat = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  for (const [prop, at, tilt] of layout()) {
    const q = prop.id === "flag" ? flat.clone() : prop.id === "feather" ? new Quaternion() : prop.id.startsWith("page") ? new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2 + (tilt ?? 0) * 0.08) : new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), at[0] * 1.7);
    const body = world.add({ ...prop.body, position: new Vector3(...at), quaternion: q, item: prop.item, name: prop.id });
    world.bind(body, prop.object);
    scene.add(prop.object);
    const p: Placed = { prop, body, spawn: { position: body.position.clone(), quaternion: q.clone() }, lost: 0 };
    placed.set(prop.id, p);
    byBody.set(body, p);
  }
  for (let i = 0; i < 90; i++) world.fixedStep();
  for (const p of placed.values()) {
    p.spawn.position.copy(p.body.position);
    p.spawn.quaternion.copy(p.body.quaternion);
  }
  world.sync();

  const ray = new Raycaster();
  const ndc = new Vector2();
  const aimDir = (out: Vector3) => {
    const center = look.input === "keys";
    ndc.set(center ? 0 : look.aim.x, center ? 0 : look.aim.y);
    ray.setFromCamera(ndc, camera);
    return out.copy(ray.ray.direction);
  };

  const keys = new Set<string>();
  const stick = { x: 0, y: 0 };
  let touchJump = false;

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
    reach: 7,
    intercept: (source) => {
      sound.unlock();
      if (!grabber.held) return false;
      if (source === "key") drop();
      else throwHeld();
      return true;
    },
  });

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
        byBody.delete(p.body);
        return;
      }
      o.onToast("Your pocket already has one.");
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
        verb: "Pick up",
        object: p.prop.object,
        enabled: () => !p.body.held,
        act: () => pickUp(p),
      }),
    );
  }
  targets.set("home-door", interact.register({ id: "home-door", label: "Home", verb: "Go", object: room.door, reach: 3.5, act: () => o.onHome() }));
  const offGrab = grabber.onChange((b) => {
    status.held = b ? byBody.get(b)!.prop.id : "";
    interact.note(b ? { key: look.input === "touch" ? "Tap" : "Click", text: `Throw it${look.input === "touch" ? "" : " · E to set it down"}` } : null);
  });

  const offImpact = world.onImpact((imp) => {
    const m = Math.min(imp.a.dynamic ? imp.a.mass : 50, imp.b.dynamic ? imp.b.mass : 50);
    sound.impact(imp.speed, m);
  });

  const unbind = bindLook(o.canvas, look, {
    claim: (e) => e.clientX < window.innerWidth * 0.45 && e.clientY > window.innerHeight * 0.4,
  });
  const MOVE = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "Space"]);
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !MOVE.has(e.code)) return;
    if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "BUTTON", "A"].includes(e.target.tagName) && e.code === "Space") return;
    e.preventDefault();
    sound.unlock();
    if (e.type === "keydown") keys.add(e.code);
    else keys.delete(e.code);
  };
  const onBlur = () => keys.clear();
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  window.addEventListener("blur", onBlur);
  o.canvas.addEventListener("pointerdown", sound.unlock);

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
    const fwd = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0) - stick.y;
    const side = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0) + stick.x;
    character.input = {
      x: side,
      z: fwd,
      run: keys.has("ShiftLeft") || keys.has("ShiftRight") || Math.hypot(stick.x, stick.y) > 0.97,
      jump: keys.has("Space") || touchJump,
    };
    look.update(dt);
    character.yaw = look.yaw;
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
    world.step(dt);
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
  };

  const view = new Quaternion();
  let frame = 0;
  let raf = 0;
  let last = 0;
  let bob = 0;
  const render = (now: number) => {
    raf = 0;
    if (document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    step(dt);
    world.sync();
    character.eye(world.alpha, camera.position);
    const speed = character.body.velocity.clone().projectOnPlane(character.up).length();
    if (!o.reduced && character.grounded) bob += dt * speed * 1.9;
    if (!o.reduced) camera.position.addScaledVector(character.up, Math.sin(bob * 2) * 0.03 * Math.min(1, speed / 4));
    camera.quaternion.copy(character.view(look.pitch, view));
    const fov = character.launched && !o.reduced ? 82 : 70;
    if (Math.abs(camera.fov - fov) > 0.1) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    interact.update();
    for (const p of orbit.pads) p.ring.rotation.z += dt * (pad?.id === p.id ? 9 : 0.8);
    renderer.render(scene, camera);
    frame++;
    o.root.dataset.frame = String(frame);
    o.root.dataset.yaw = look.yaw.toFixed(3);
    o.root.dataset.awake = String(world.awake);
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
      keys.clear();
      sound.suspend();
    } else {
      sound.resume();
      start();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  start();
  o.root.dataset.bodies = String(placed.size);

  const probe = {
    screen(id: string) {
      const p = placed.get(id);
      if (!p) return null;
      const v = p.body.position.clone().project(camera);
      const r = o.canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, visible: v.z < 1 };
    },
    position(id: string) {
      return placed.get(id)?.body.position.toArray() ?? null;
    },
    moved(id: string) {
      const p = placed.get(id);
      return p ? p.body.position.distanceTo(p.spawn.position) : 0;
    },
    face(id: string) {
      const p = placed.get(id);
      if (!p) return;
      const d = p.body.position.clone().sub(camera.position);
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
    setStick(x: number, y: number) {
      stick.x = x;
      stick.y = y;
    },
    setJump(on: boolean) {
      touchJump = on;
      sound.unlock();
    },
    drop,
    setMuted: sound.setMuted,
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      o.canvas.removeEventListener("pointerdown", sound.unlock);
      unbind();
      offGrab();
      offImpact();
      offFlutter();
      targets.forEach((off) => off());
      targets.clear();
      interact.dispose();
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
