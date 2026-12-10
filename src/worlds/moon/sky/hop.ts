import { Quaternion, Vector3, type Object3D, type PerspectiveCamera, type Scene } from "three";
import { convexObject, dominantField, solveLaunch, type Body, type CharacterController, type World } from "../../../engine/physics3d";
import type { Interact } from "../../../engine/interact";
import { createJug } from "../../../engine/props/jug";
import { keepJugs } from "../physics";
import { GROVE_POSE, addTree } from "./shapes";
import { disposeTree, moonlight } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { SKY_DELAYS, SKY_PLACES, registerSky } from "../../../pocket/sky";
import type { Sound } from "../sound";
import { FINDS, GROVE, INKWELL, JUGS, LANDINGS, ROUTES, SPRIG_GAP, arrivalPitch, type Route, type Spot, type Where } from "./layout";
import { buildSkyScene } from "./scene";

export interface SkyOptions {
  world: World;
  owner: Where[];
  character: CharacterController;
  scene: Scene;
  camera: PerspectiveCamera;
  interact: Interact;
  reducedMotion: boolean;
  sound: Sound;
  fade(color: string, opacity: number, ms: number): void;
  grab(body: Body, point: Vector3): void;
  face(yaw: number, pitch: number): void;
}

const ON_PAD = 0.85;
const SLING_PAD = 1.3;
const CLEAR = 1.6;
const LOST = 2.5;

function across(up: Vector3, hint: Vector3) {
  const f = hint.clone().projectOnPlane(up);
  if (f.lengthSq() > 1e-4) return f.normalize();
  const alt = Math.abs(up.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
  return alt.projectOnPlane(up).normalize();
}

export function createSky(o: SkyOptions) {
  registerSky(pocket);
  const { world, character } = o;
  const view = buildSkyScene();
  const lights = moonlight(o.scene, { sun: 1.6, sky: 1.1 });
  o.scene.add(view.group);

  const loose = (obj: Object3D, item?: string, mass = 0.4) => {
    obj.updateMatrixWorld(true);
    const hull = convexObject(obj, 32);
    const position = hull.center.clone().applyQuaternion(obj.quaternion).add(obj.position);
    const body = world.add({ shape: hull.shape, position, quaternion: obj.quaternion, mass, friction: 0.8, restitution: 0.2, angularDamping: 0.4, item, name: item ?? "pebble" });
    world.bind(body, obj);
    return body;
  };
  const finds = new Map<string, Body>();
  for (const f of FINDS) {
    const obj = view.finds.get(f.item)!;
    if (pocket.has(f.item)) {
      view.group.remove(obj);
      disposeTree(obj);
      continue;
    }
    finds.set(f.item, loose(obj, f.item));
  }
  const pebbles = view.inkRocks.map((m, i) => loose(m, undefined, 2 + (i % 3)));
  const jugs = JUGS.map((j) =>
    createJug(world, o.scene, { position: j.spot.at.clone().addScaledVector(j.spot.up, 0.002), quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), j.spot.up), fill: j.fill, capped: j.capped, name: "jug" }),
  );
  const keep = keepJugs(world, jugs.map((jug, i) => ({ jug, fill: JUGS[i].fill })));

  let where: Where = "moon";
  let last: Where = "moon";
  let flying: Route | null = null;
  let flights = 0;
  let standing: string | null = null;
  let jumps = character.jumps;
  let armed = true;
  let lostT = 0;
  let time = 0;
  let kick = 0;
  let lamp = 0;
  let grow = -1;
  const later: { at: number; run: () => void }[] = [];

  const ownerAt = (p: Vector3): Where => {
    const i = dominantField(world.fields, p);
    return i < 0 ? "space" : o.owner[i];
  };

  let groveSolid = false;
  const solidGrove = () => {
    if (groveSolid) return;
    groveSolid = true;
    addTree(world, GROVE, GROVE_POSE);
  };
  const refreshUnlocks = () => {
    view.grove.group.visible = pocket.found("sky-grove");
    if (view.grove.group.visible) solidGrove();
    view.lanterns.visible = pocket.found("sky-lantern");
    for (const m of view.lamps) m.uniforms.uBase.value = view.lanterns.visible ? 0.32 : 0.05;
  };
  refreshUnlocks();
  const offChange = pocket.on("change", refreshUnlocks);
  const offGrow = pocket.onUse("sky-sapling", (ctx) => {
    if (ctx.rule.unlock !== "sky-grove") return;
    grow = 0;
    view.grove.group.visible = true;
    view.grove.group.scale.setScalar(0.01);
    solidGrove();
  });
  const offLight = pocket.onUse("sky-orbit", (ctx) => {
    if (ctx.rule.unlock !== "sky-lantern") return;
    later.push({ at: time + SKY_DELAYS.light / 1000 - 0.2, run: () => o.sound.found() });
  });

  const pickUp = (item: string) => {
    const body = finds.get(item);
    if (!body) return;
    if (!pocket.give(item)) return o.grab(body, body.position.clone());
    o.sound.plant();
    const obj = view.finds.get(item)!;
    world.unbind(obj);
    world.remove(body);
    view.group.remove(obj);
    disposeTree(obj);
    finds.delete(item);
    unregister.get(item)?.();
    unregister.delete(item);
  };
  const unregister = new Map<string, () => void>();
  for (const f of FINDS) {
    if (!finds.has(f.item)) continue;
    unregister.set(f.item, o.interact.register({ id: f.item, label: f.label, object: view.finds.get(f.item)!, act: () => pickUp(f.item) }));
  }
  jugs.forEach((jug, i) =>
    unregister.set(`sky-jug-${i}`, o.interact.register({ id: `sky-jug-${i}`, object: jug.object, enabled: () => !jug.body.held, act: () => o.grab(jug.body, jug.body.position.clone()) })),
  );
  pebbles.forEach((body, i) => {
    const m = view.inkRocks[i];
    unregister.set(`pebble-${i}`, o.interact.register({ id: `pebble-${i}`, object: m, enabled: () => !body.held, act: () => o.grab(body, body.position.clone()) }));
  });

  const arrive = (spot: Pick<Spot, "at" | "up" | "planet">) => {
    const hint = character.heading();
    character.teleport(spot.at.clone().addScaledVector(spot.up, 0.05), spot.up);
    character.forward.copy(across(spot.up, hint));
    character.yaw = 0;
    o.face(0, arrivalPitch(spot.planet));
    armed = false;
  };

  const fly = (r: Route) => {
    standing = null;
    flights++;
    flying = r;
    armed = false;
    o.sound.whoosh(o.reducedMotion ? 0.3 : r.time);
    const to = LANDINGS[r.to];
    if (o.reducedMotion) {
      o.fade("#05070f", 1, 200);
      later.push({
        at: time + 0.25,
        run: () => {
          flying = null;
          arrive(to);
          o.fade("#05070f", 0, 250);
        },
      });
      return;
    }
    const v = solveLaunch(world.fields, character.body.position, to.at.clone().addScaledVector(to.up, character.ride), r.time, world.fixed / world.substeps);
    character.launch(v, r.time);
  };

  const step = (dt: number) => {
    time += dt;
    keep(dt);
    for (let i = later.length - 1; i >= 0; i--) {
      if (later[i].at > time) continue;
      const run = later[i].run;
      later.splice(i, 1);
      run();
    }
    const feet = character.feet;
    const near = ROUTES.map((r) => ({ r, d: feet.distanceTo(r.pad.at) })).sort((a, b) => a.d - b.d)[0];
    if (near.d > CLEAR) armed = true;
    const onIt = !flying && armed && near.d < (near.r.id === "sling" ? SLING_PAD : ON_PAD);
    const jumped = character.jumps !== jumps;
    jumps = character.jumps;
    standing = onIt && character.grounded ? near.r.id : null;
    if (onIt && jumped) fly(near.r);
    if (flying && !o.reducedMotion && !character.launched) flying = null;

    const now = ownerAt(character.body.position);
    where = now;
    if (now !== "space" && character.grounded) last = now;
    pocket.at(SKY_PLACES.sprig, where === "sprig");
    pocket.at(SKY_PLACES.locket, where === "locket");
    pocket.at(SKY_PLACES.inkwell, where === "inkwell");
    lostT = !flying && where === "space" ? lostT + dt : 0;
    if (lostT > LOST || character.body.position.length() > 240) {
      lostT = 0;
      o.fade("#05070f", 1, 200);
      later.push({
        at: time + 0.25,
        run: () => {
          arrive(LANDINGS[last]);
          o.fade("#05070f", 0, 300);
        },
      });
    }
  };

  const frame = (dt: number) => {
    const spin = o.reducedMotion ? 0 : 1;
    view.sling.spinner.rotation.z += dt * 1.4 * spin;
    view.sling.spinner.position.y = 1.2 + Math.sin(time * 1.6) * 0.12 * spin;
    for (const [id, p] of view.pads) p.ring.rotation.z += dt * (standing === id ? 9 : 0.8) * spin;
    view.echoGlow.scale.setScalar(1 + 0.25 * Math.sin(time * 2.2) * spin);
    view.lanterns.rotation.y += dt * 0.25 * spin;
    view.motes.update(o.reducedMotion ? 0 : time);
    if (grow >= 0) {
      grow = Math.min(1, grow + dt / (SKY_DELAYS.grow / 1000));
      view.grove.group.scale.setScalar(Math.max(0.01, grow * grow * (3 - 2 * grow)));
      if (grow >= 1) grow = -1;
    }
    kick += ((flying && !o.reducedMotion ? 10 : 0) - kick) * Math.min(1, dt * 4);
    const close = where === "inkwell" || o.camera.position.distanceTo(INKWELL.center) < INKWELL.radius + 9;
    lamp += ((close ? 1 : 0) - lamp) * Math.min(1, dt * 3);
    for (const m of view.lamps) {
      m.uniforms.uLamp.value.copy(o.camera.position);
      m.uniforms.uOn.value = lamp;
    }
  };

  const status = () => ({
    sky: where === "moon" ? "" : where,
    skyFlights: String(flights),
    skyFlying: flying?.id ?? "",
    skyGrove: String(view.grove.group.visible),
  });

  const probe = {
    go(spot: Where | "core" | "gap") {
      flying = null;
      arrive(spot === "core" ? ROUTES.find((r) => r.id === "locket-on")!.pad : spot === "gap" ? SPRIG_GAP : LANDINGS[spot]);
    },
    near(item: string) {
      const f = FINDS.find((x) => x.item === item);
      const body = finds.get(item);
      if (!f || !body) return;
      const side = across(f.spot.up, character.heading());
      arrive({ at: f.spot.at.clone().addScaledVector(side, -1.4), up: f.spot.up, planet: f.spot.planet });
      return body.position.toArray();
    },
    jug: (i: number) => jugs[i]?.body.position.toArray(),
    pad(id: string) {
      const r = ROUTES.find((x) => x.id === id);
      if (!r) return;
      arrive({ at: r.pad.at, up: r.pad.up, planet: r.pad.planet });
      armed = true;
    },
  };

  return {
    get where() {
      return where;
    },
    get kick() {
      return kick;
    },
    get flying() {
      return !!flying;
    },
    step,
    frame,
    status,
    probe,
    dispose() {
      for (const p of Object.values(SKY_PLACES)) pocket.at(p, false);
      for (const off of unregister.values()) off();
      for (const jug of jugs) jug.dispose();
      offChange();
      offGrow();
      offLight();
      o.scene.remove(view.group, lights);
      disposeTree(view.group);
    },
  };
}

export type Sky = ReturnType<typeof createSky>;
