import { Quaternion, Vector3, type PerspectiveCamera, type Scene } from "three";
import { CharacterController, World, dominantField, solveLaunch } from "../../../engine/physics3d";
import { Look, bindLook } from "../../../engine/look";
import { createInteract, type Interact } from "../../../engine/interact";
import { disposeTree, moonlight } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { SKY_DELAYS, SKY_PLACES, registerSky } from "../../../pocket/sky";
import type { Sound } from "../sound";
import { surfaceRadius } from "../terrain";
import type { V3 } from "../vec";
import { FINDS, INKWELL, LANDINGS, ROUTES, SLING_AT, arrivalPitch, skyFields, type Route, type Where } from "./layout";
import { addColliders } from "./shapes";
import { buildSkyScene } from "./scene";

export interface HopHud {
  toast(text: string, key?: string): void;
  fade(color: string, opacity: number, ms: number): void;
}

export interface Landing {
  pos: V3;
  vel: V3;
  fwd: V3;
  pitch: number;
}

export interface HopInput {
  x: number;
  z: number;
  run: boolean;
  jump: boolean;
}

export interface HopOptions {
  scene: Scene;
  camera: PerspectiveCamera;
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  sound: Sound;
  hud: HopHud;
  onLand(to: Landing): void;
}

const CHARGE = 0.35;
const ON_PAD = 0.85;
const OFF_SLING = 1.8;
const LOST = 2.5;
const NAMES: Record<Where, string> = { moon: "the moon", space: "space", sprig: "Sprig", locket: "Locket", hoop: "Hoop", cube: "Sugar Cube", inkwell: "Inkwell" };
const HELLO: Partial<Record<Where, string>> = {
  sprig: "Sprig. You can walk all the way round it.",
  locket: "Locket. It sounds hollow.",
  hoop: "Hoop. The ring has its own gravity.",
  cube: "Sugar Cube. Mind the edges.",
  inkwell: "Inkwell. Nobody ever lit it, so you brought a lamp.",
};
const toV3 = (v: Vector3): V3 => [v.x, v.y, v.z];
const vec = (v: V3) => new Vector3(v[0], v[1], v[2]);

function across(up: Vector3, hint: Vector3) {
  const f = hint.clone().projectOnPlane(up);
  if (f.lengthSq() > 1e-4) return f.normalize();
  const alt = Math.abs(up.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
  return alt.projectOnPlane(up).normalize();
}

export function createHop(o: HopOptions) {
  registerSky(pocket);
  const fields = skyFields();
  const world = new World({ gravity: fields.list });
  addColliders(world);
  const view = buildSkyScene(world.fields);
  const lights = moonlight(o.scene, { sun: 1.6, sky: 1.1 });
  o.scene.add(view.group);
  const character = new CharacterController(world, { position: SLING_AT.clone().addScaledVector(LANDINGS.moon.up, 0.1), up: LANDINGS.moon.up });
  const look = new Look({ pitchRange: [-1.4, 1.4], reduced: o.reducedMotion });

  let active = false;
  let input: HopInput = { x: 0, z: 0, run: false, jump: false };
  let where: Where = "moon";
  let flying: Route | null = null;
  let flights = 0;
  let charge: { id: string; t: number } | null = null;
  let slingArmed = false;
  let slingT = 0;
  let lostT = 0;
  let last: Where = "sprig";
  let landed = 0;
  let jumped = 0;
  let time = 0;
  let bob = 0;
  let fovKick = 0;
  let lamp = 0;
  let grow = -1;
  const greeted = new Set<Where>();
  const later: { at: number; run: () => void }[] = [];
  let interact: Interact | null = null;
  let unbind: (() => void) | null = null;
  let unregister: (() => void)[] = [];

  const ownerAt = (p: Vector3): Where => {
    const i = dominantField(world.fields, p);
    return i < 0 ? "space" : fields.owner[i];
  };

  const refreshUnlocks = () => {
    view.grove.group.visible = pocket.found("sky-grove");
    view.lanterns.visible = pocket.found("sky-lantern");
    for (const m of view.lamps) m.uniforms.uBase.value = view.lanterns.visible ? 0.32 : 0.05;
    for (const f of FINDS) view.finds.get(f.item)!.visible = !pocket.has(f.item);
  };
  refreshUnlocks();
  const offChange = pocket.on("change", refreshUnlocks);
  const offGrow = pocket.onUse("sky-sapling", (ctx) => {
    if (ctx.rule.unlock !== "sky-grove") return;
    grow = 0;
    view.grove.group.visible = true;
    view.grove.group.scale.setScalar(0.01);
  });
  const offLight = pocket.onUse("sky-orbit", (ctx) => {
    if (ctx.rule.unlock !== "sky-lantern") return;
    later.push({ at: time + SKY_DELAYS.light / 1000 - 0.2, run: () => o.sound.found() });
  });

  const pickUp = (item: string) => {
    if (pocket.give(item)) {
      o.sound.plant();
      view.finds.get(item)!.visible = false;
    } else o.hud.toast("Your pocket already has one.", "sky-find");
  };

  const routeFrom = (from: Vector3, r: Route) => {
    const to = LANDINGS[r.to];
    return solveLaunch(world.fields, from, to.at.clone().addScaledVector(to.up, character.ride), r.time, world.fixed / world.substeps);
  };

  const arrive = (spot: { at: Vector3; up: Vector3; planet?: Where }) => {
    const hint = character.heading();
    character.teleport(spot.at.clone().addScaledVector(spot.up, 0.05), spot.up);
    character.forward.copy(across(spot.up, hint));
    character.body.velocity.set(0, 0, 0);
    look.set(0, arrivalPitch(spot.planet ?? "space"));
  };

  const fly = (r: Route) => {
    if (flying) return;
    charge = null;
    flights++;
    flying = r;
    o.sound.whoosh(o.reducedMotion ? 0.3 : r.time);
    if (o.reducedMotion) {
      o.hud.fade("#05070f", 1, 200);
      later.push({
        at: time + 0.25,
        run: () => {
          flying = null;
          if (r.to === "moon") return home(LANDINGS.moon.at.clone().addScaledVector(LANDINGS.moon.up, 0.4), new Vector3());
          arrive(LANDINGS[r.to]);
          o.hud.fade("#05070f", 0, 250);
        },
      });
      return;
    }
    character.launch(routeFrom(character.body.position, r), r.time);
  };

  const home = (feet: Vector3, vel: Vector3) => {
    const up = feet.clone().normalize();
    const fwd = across(up, character.heading());
    const ground = surfaceRadius(toV3(up));
    const pos = up.clone().multiplyScalar(Math.max(ground + 0.05, Math.min(feet.length(), ground + 2.5)));
    stop();
    slingArmed = false;
    o.onLand({ pos: toV3(pos), vel: toV3(vel.multiplyScalar(0.25)), fwd: toV3(fwd), pitch: Math.max(-1.2, Math.min(1.2, look.pitch)) });
    if (o.reducedMotion) o.hud.fade("#05070f", 0, 250);
  };

  const start = (from: { pos: V3; fwd: V3; pitch: number }) => {
    active = true;
    where = "moon";
    lostT = 0;
    const up = vec(from.pos).normalize();
    character.teleport(vec(from.pos).addScaledVector(up, 0.05), up);
    character.forward.copy(across(up, vec(from.fwd)));
    look.set(0, from.pitch);
    landed = character.landed;
    jumped = character.jumps;
    unbind = bindLook(o.canvas, look, { keys: false, claim: (e) => e.clientX < window.innerWidth * 0.45 && e.clientY > window.innerHeight * 0.4 });
    interact = createInteract({ root: o.root, surface: o.canvas, camera: o.camera, look, reach: 4.5 });
    unregister = [
      ...FINDS.map((f) =>
        interact!.register({ id: f.item, label: f.label, verb: "Pick up", object: view.finds.get(f.item)!, reach: 4, enabled: () => view.finds.get(f.item)!.visible, act: () => pickUp(f.item) }),
      ),
      ...ROUTES.filter((r) => r.id !== "sling").map((r) =>
        interact!.register({
          id: r.id,
          label: r.kind === "home" ? "Home" : "Onward",
          verb: "Fly",
          object: view.pads.get(r.id)!.group,
          reach: 3.5,
          enabled: () => !flying && character.grounded,
          act: () => fly(r),
        }),
      ),
    ];
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    fly(ROUTES[0]);
  };

  const stop = () => {
    active = false;
    flying = null;
    charge = null;
    where = "moon";
    for (const p of Object.values(SKY_PLACES)) pocket.at(p, false);
    unregister.forEach((off) => off());
    unregister = [];
    interact?.dispose();
    interact = null;
    unbind?.();
    unbind = null;
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKey);
    window.removeEventListener("blur", onBlur);
    look.leave();
    lamp = 0;
    for (const m of view.lamps) m.uniforms.uOn.value = 0;
    writeStatus();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "ArrowLeft" && e.code !== "ArrowRight") return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    look.key(e.code, e.type === "keydown");
  };
  const onBlur = () => look.leave();

  const watch = (walker: { pos: V3; fwd: V3; pitch: number; grounded: boolean }, dt: number) => {
    if (active) return false;
    const d = vec(walker.pos).distanceTo(SLING_AT);
    if (d > OFF_SLING) slingArmed = true;
    const on = slingArmed && walker.grounded && d < ON_PAD + 0.25;
    slingT = on ? slingT + dt : 0;
    if (slingT < CHARGE) return false;
    slingT = 0;
    start(walker);
    return true;
  };

  const step = (dt: number, input: HopInput) => {
    character.input = flying ? { x: 0, z: 0, run: false, jump: false } : { ...input };
    look.update(dt);
    character.yaw = look.yaw;
    const feet = character.feet;
    if (!flying && character.grounded) {
      const on = ROUTES.find((r) => r.id !== "sling" && r.pad.planet === where && feet.distanceTo(r.pad.at) < ON_PAD);
      charge = on ? { id: on.id, t: charge?.id === on.id ? charge.t + dt : 0 } : null;
      if (on && charge && charge.t > CHARGE) fly(on);
    } else charge = null;
    world.step(dt);
    const now = ownerAt(character.body.position);
    if (now !== where) {
      where = now;
      if (now !== "space" && now !== "moon") last = now;
    }
    if (flying && !character.launched && !o.reducedMotion && flying.to !== "moon") flying = null;
    if (flying?.to === "moon" && !o.reducedMotion) {
      const up = character.feet.normalize();
      const height = character.feet.length() - surfaceRadius(toV3(up));
      if (height < 2.2 || !character.launched) return home(character.feet, character.body.velocity.clone());
    }
    if (character.landed !== landed) {
      landed = character.landed;
      o.sound.land(Math.min(6, character.body.velocity.length() + 3));
    }
    if (character.jumps !== jumped) {
      jumped = character.jumps;
      o.sound.jump();
    }
    if (!flying && character.grounded && where !== "space" && where !== "moon" && !greeted.has(where)) {
      greeted.add(where);
      const hello = HELLO[where];
      if (hello) o.hud.toast(hello, `sky-${where}`);
    }
    pocket.at(SKY_PLACES.sprig, where === "sprig");
    pocket.at(SKY_PLACES.locket, where === "locket");
    pocket.at(SKY_PLACES.inkwell, where === "inkwell");
    lostT = !flying && (where === "space" || where === "moon") ? lostT + dt : 0;
    if (lostT > LOST || character.body.position.length() > 240) {
      lostT = 0;
      o.hud.fade("#05070f", 1, 200);
      later.push({
        at: time + 0.25,
        run: () => {
          arrive(LANDINGS[last]);
          o.hud.fade("#05070f", 0, 300);
        },
      });
    }
  };

  const animate = (dt: number) => {
    const spin = o.reducedMotion ? 0 : 1;
    view.sling.spinner.rotation.z += dt * 1.4 * spin;
    view.sling.spinner.position.y = 1.2 + Math.sin(time * 1.6) * 0.12 * spin;
    for (const [id, p] of view.pads) p.ring.rotation.z += dt * (charge?.id === id ? 9 : 0.8) * spin;
    view.echoGlow.scale.setScalar(1 + 0.25 * Math.sin(time * 2.2) * spin);
    view.lanterns.rotation.y += dt * 0.25 * spin;
    if (grow >= 0) {
      grow = Math.min(1, grow + dt / (SKY_DELAYS.grow / 1000));
      view.grove.group.scale.setScalar(Math.max(0.01, grow * grow * (3 - 2 * grow)));
      if (grow >= 1) grow = -1;
    }
    for (const a of view.arcs) (a.material as { opacity: number }).opacity = 0.45 + 0.3 * Math.sin(time * 2.5) * spin;
  };

  let facing: { at: Vector3; until: number } | null = null;
  const face = () => {
    if (!facing) return;
    if (time > facing.until) facing = null;
    else {
      const d = facing.at.clone().sub(character.eye(1));
      const up = character.up;
      const fwd = character.forward;
      const right = fwd.clone().cross(up);
      look.set(Math.atan2(-d.dot(right), d.dot(fwd)), Math.atan2(d.dot(up), d.clone().projectOnPlane(up).length()));
    }
  };

  const cameraView = new Quaternion();
  const place = (dt: number) => {
    character.eye(world.alpha, o.camera.position);
    const speed = character.body.velocity.clone().projectOnPlane(character.up).length();
    if (!o.reducedMotion && character.grounded) bob += dt * speed * 1.9;
    if (!o.reducedMotion) o.camera.position.addScaledVector(character.up, Math.sin(bob * 2) * 0.03 * Math.min(1, speed / 4));
    o.camera.quaternion.copy(character.view(look.pitch, cameraView));
    const kick = flying && !o.reducedMotion ? 10 : input.run && speed > 5 && !o.reducedMotion ? 6 : 0;
    fovKick += (kick - fovKick) * Math.min(1, dt * 4);
    const near = where === "inkwell" || o.camera.position.distanceTo(INKWELL.center) < INKWELL.radius + 9;
    lamp += ((near ? 1 : 0) - lamp) * Math.min(1, dt * 3);
    for (const m of view.lamps) {
      m.uniforms.uLamp.value.copy(o.camera.position);
      m.uniforms.uOn.value = lamp;
    }
  };

  const writeStatus = () => {
    const ds = o.root.dataset;
    const s: Record<string, string> = {
      sky: active ? where : "",
      skyGrounded: String(active && character.grounded),
      skyFlights: String(flights),
      skyFlying: flying?.id ?? "",
      skyHover: interact?.hovered?.id ?? "",
      skyGrove: String(view.grove.group.visible),
    };
    for (const [k, v] of Object.entries(s)) if (ds[k] !== v) ds[k] = v;
  };

  const frame = (dt: number, next: HopInput) => {
    time += dt;
    for (let i = later.length - 1; i >= 0; i--) {
      if (later[i].at > time) continue;
      const run = later[i].run;
      later.splice(i, 1);
      run();
    }
    animate(dt);
    if (!active) return;
    input = next;
    face();
    step(dt, next);
    if (!active) return;
    place(dt);
    o.camera.updateMatrixWorld();
    interact?.update();
    writeStatus();
  };

  const probe = {
    go(spot: Where | "core") {
      if (!active) return;
      flying = null;
      arrive(spot === "core" ? ROUTES.find((r) => r.id === "locket-on")!.pad : LANDINGS[spot]);
    },
    near(item: string) {
      const f = FINDS.find((x) => x.item === item);
      if (!active || !f) return;
      const side = across(f.spot.up, character.heading());
      arrive({ at: f.spot.at.clone().addScaledVector(side, -1.6), up: f.spot.up });
      facing = { at: f.spot.at.clone().addScaledVector(f.spot.up, 0.2), until: time + 1 };
    },
    pad(id: string) {
      const r = ROUTES.find((x) => x.id === id);
      if (active && r) arrive({ at: r.pad.at, up: r.pad.up });
    },
  };
  if (import.meta.env.DEV) (window as unknown as { __moonSky: typeof probe }).__moonSky = probe;

  return {
    get active() {
      return active;
    },
    get fovKick() {
      return fovKick;
    },
    watch,
    frame,
    dispose() {
      if (active) stop();
      offChange();
      offGrow();
      offLight();
      character.dispose();
      world.clear();
      o.scene.remove(view.group, lights);
      disposeTree(view.group);
      if (import.meta.env.DEV) delete (window as unknown as { __moonSky?: unknown }).__moonSky;
    },
  };
}

export type Hop = ReturnType<typeof createHop>;
