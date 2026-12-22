import { Group, Quaternion, Vector3, type Mesh, type Object3D } from "three";
import { convexObject, solveLaunch, steerLaunch, zonesNear, type Blocked, type Body, type BodyOptions, type CharacterController, type Moves, type ThrowTarget, type TriMesh, type World, type Zone } from "../../../engine/physics3d";
import type { Interact, Target } from "../../../engine/interact";
import type { Look } from "../../../engine/look";
import { createJug, type Jug } from "../../../engine/props/jug";
import { disposeTree } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { beaconMesh, bloomMesh, glintMesh, orient, type Kit } from "./art";
import { JUMP_CUE, jumpCue } from "./cues-jump";
import type { Beacon, Bloom, Builder, Checkpoint, Frame, Glint, Hazard, Hop, Piece, Planet, Spot, Watch } from "./types";

export const LOST = 1.4;
export const FAR = 420;
export const ON_BLOOM = 0.95;
export const OFF_BLOOM = ON_BLOOM + 0.3;
export const BUMP = { hold: 2 };
const SETTLE = 2.5;
const TOUCH = 1.05;
export const JUG_ASSIST = 1.7;

export interface RuntimeOptions {
  world: World;
  scene: Group;
  kit: Kit;
  reduced: boolean;
  character: CharacterController;
  moves: Moves;
  interact: Interact;
  look: Look;
  planets: Planet[];
  lit: Set<string>;
  glints: Set<string>;
  pieces: Set<string>;
  sees(p: Vector3): boolean;
  grab(body: Body): void;
  reaches(body: Body): boolean;
  onPiece(p: Piece): void;
  onLit(b: Beacon): void;
  onGlint(g: Glint): void;
  onFly(b: Bloom): void;
  onCue?(on: boolean): void;
  onPetal(b: Bloom, open: boolean): void;
  onNote(event: string): void;
  onDie(reason: string): void;
}

export type Runtime = ReturnType<typeof createRuntime>;

export function createRuntime(o: RuntimeOptions) {
  const build = buildRuntime(o);
  for (;;) {
    const r = build.next();
    if (r.done) return r.value;
  }
}

const STEER = 0.2;
const flightTime = (a: Vector3, b: Vector3) => Math.min(3.4, Math.max(1.6, a.distanceTo(b) / 12));

export function* buildRuntime(o: RuntimeOptions) {
  const { world, character, moves, kit } = o;
  const owner = new Map<Zone, string>();
  const spots = new Map<string, Spot & { planet: string }>();
  const faces = new Map<Spot, Vector3>();
  const blooms: (Bloom & { view: ReturnType<typeof bloomMesh>; press: number; under: boolean })[] = [];
  const beacons: (Beacon & { view: ReturnType<typeof beaconMesh>; glow: number })[] = [];
  const glints: (Glint & { mesh: Mesh; taken: boolean })[] = [];
  const checkpoints: (Checkpoint & { view: ReturnType<typeof beaconMesh> })[] = [];
  const hazards: Hazard[] = [];
  const throwTargets: (ThrowTarget & { planet: string })[] = [];
  const pieces: (Piece & { finished: boolean })[] = [];
  const steps: { planet: string; fn: (f: Frame) => void }[] = [];
  const frames: ((dt: number, t: number, eye: Vector3) => void)[] = [];
  const skies: ((on: boolean) => void)[] = [];
  let skyOn = false;
  const resets = new Map<string, (() => void)[]>();
  const statuses: (() => Record<string, string | number | boolean>)[] = [];
  const ghosts: (() => boolean)[] = [];
  const watches: (() => Watch | null)[] = [];
  const pounds: ((point: Vector3, ground: Body | null) => void)[] = [];
  const litListeners: ((id: string) => void)[] = [];
  const bouncy = new Map<Body, number | Hop>();
  let footing: Body | "ground" | null = null;
  const places = new Set<string>();
  const jugs: { jug: Jug; home: Vector3; turn: Quaternion; fill: number; lost: number }[] = [];
  const offs: (() => void)[] = [];
  const finds = new Map<string, { body: Body; object: Object3D; off: () => void }>();
  const byId = new Map(o.planets.map((p) => [p.id, p]));

  let t = 0;
  const looseIds = new Map<Body, string>();
  let bump: { body: Body; at: number } | null = null;
  let current = "space";
  let last = o.planets[0].id;
  let checkpoint: Record<string, string> = {};
  let lostT = 0;
  let parked = false;
  let riding: (() => void) | null = null;
  let flight: (Bloom & { left: number; steer: number }) | null = null;
  let dying = -1;
  let deathReason = "";
  const cueView = jumpCue(kit);
  o.scene.add(cueView.group);
  let dwell = 0;
  let waiting: (typeof blooms)[number] | null = null;
  let cue: (typeof blooms)[number] | null = null;

  for (const planet of o.planets) {
    const group = new Group();
    group.name = planet.id;
    o.scene.add(group);
    const b: Builder = {
      world,
      scene: group,
      kit,
      reduced: o.reduced,
      planet,
      character,
      moves,
      interact: o.interact,
      look: o.look,
      zone(z) {
        world.zones.push(z);
        owner.set(z, planet.id);
        return z;
      },
      body(opts: BodyOptions) {
        return world.add(opts);
      },
      still(shape, position, quaternion, extra) {
        return world.add({ shape, kind: "static", position: position.clone(), quaternion, friction: 0.9, restitution: 0.05, grabbable: false, ...extra });
      },
      mesh(m: TriMesh) {
        return world.addMesh(m);
      },
      add(...objs: Object3D[]) {
        group.add(...objs);
      },
      spot(id, spot) {
        const s = Object.assign(spot, { planet: planet.id });
        spots.set(`${planet.id}:${id}`, s);
        return s;
      },
      arrival(spot, face) {
        spots.set(planet.id, Object.assign(spot, { planet: planet.id }));
        if (face) faces.set(spot, face.clone());
      },
      bloom(def) {
        const tint = def.tint ?? "seafoam";
        const view = bloomMesh(kit, tint, def.leave ? 1.5 : 1);
        orient(view.group, def.pad, -0.04);
        group.add(view.group);
        blooms.push({ ...def, planet: planet.id, time: def.time ?? 0, need: def.need ?? 0, tint, view, press: 0, under: false });
      },
      beacon(id, name, spot, opts = {}) {
        const mastery = opts.mastery;
        const view = beaconMesh(kit);
        orient(view.group, spot);
        if (mastery) view.group.scale.setScalar(1.3);
        group.add(view.group);
        beacons.push({ id, planet: planet.id, name, spot, mastery, locked: opts.locked, view, glow: o.lit.has(id) ? 1 : 0 });
      },
      glint(spot) {
        const id = `${planet.id}:g${glints.filter((g) => g.planet === planet.id).length}`;
        const mesh = glintMesh(kit);
        orient(mesh, spot, 0.55);
        const taken = o.glints.has(id);
        mesh.visible = !taken;
        group.add(mesh);
        glints.push({ id, planet: planet.id, spot, mesh, taken });
      },
      checkpoint(spot, face) {
        if (face) faces.set(spot, face.clone());
        const view = beaconMesh(kit);
        view.group.scale.setScalar(0.55);
        orient(view.group, spot);
        group.add(view.group);
        checkpoints.push({ id: `${planet.id}:c${checkpoints.filter((c) => c.planet === planet.id).length}`, planet: planet.id, spot, view });
      },
      piece(id, name, spot) {
        const known = pieces.find((x) => x.id === id);
        const p = known ?? { id, planet: planet.id, name, spot, finished: o.pieces.has(id) };
        if (!known) pieces.push(p);
        return {
          done() {
            if (p.finished) return;
            p.finished = true;
            o.pieces.add(id);
            o.onPiece(p);
          },
          get finished() {
            return p.finished;
          },
        };
      },
      sees: (p) => o.sees(p),
      hazard(h) {
        hazards.push({ ...h, planet: planet.id, id: h.id ?? `${planet.id}:${h.kind}${hazards.length}` });
      },
      jug(spot, fill, capped = true) {
        const quaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), spot.up);
        const jug = createJug(world, o.scene, { position: spot.at.clone().addScaledVector(spot.up, 0.002), quaternion, fill, capped, name: "jug" });
        jugs.push({ jug, home: jug.body.position.clone(), turn: jug.body.quaternion.clone(), fill, lost: 0 });
        offs.push(o.interact.register({ id: `jug-${jugs.length}`, label: "Water jug", object: jug.object, assist: JUG_ASSIST, enabled: () => !jug.body.held, within: () => o.reaches(jug.body), act: () => o.grab(jug.body) }));
        return jug;
      },
      loose(body, object, label) {
        looseIds.set(body, `${planet.id}:${label}-${body.id}`);
        offs.push(o.interact.register({ id: `${planet.id}:${label}-${body.id}`, label, object, assist: 0.7, enabled: () => !body.held, within: () => o.reaches(body), act: () => o.grab(body) }));
      },
      target(tg: Target) {
        offs.push(o.interact.register(tg));
      },
      throwTarget(tg) {
        throwTargets.push({ ...tg, planet: planet.id });
      },
      find(item, label, object, spot) {
        orient(object, spot, 0.03, 0.8);
        if (pocket.has(item)) {
          disposeTree(object);
          return;
        }
        group.add(object);
        object.updateMatrixWorld(true);
        const hull = convexObject(object, 32);
        const position = hull.center.clone().applyQuaternion(object.quaternion).add(object.position);
        const body = world.add({ shape: hull.shape, position, quaternion: object.quaternion, mass: 0.4, friction: 0.8, restitution: 0.2, angularDamping: 0.4, item, name: item });
        world.bind(body, object);
        const off = o.interact.register({ id: item, label, object, act: () => take(item) });
        finds.set(item, { body, object, off });
      },
      bouncy(body, boost) {
        bouncy.set(body, boost);
      },
      place(id) {
        places.add(id);
      },
      step(fn) {
        steps.push({ planet: planet.id, fn });
      },
      frame(fn) {
        frames.push(fn);
      },
      sky(fn) {
        skies.push(fn);
      },
      reset(fn) {
        const list = resets.get(planet.id) ?? [];
        list.push(fn);
        resets.set(planet.id, list);
      },
      status(fn) {
        statuses.push(fn);
      },
      ghost(fn) {
        ghosts.push(fn);
      },
      watch(fn) {
        watches.push(fn);
      },
      pound(fn) {
        pounds.push(fn);
      },
      note: (event) => o.onNote(event),
      lit: (id) => o.lit.has(id),
      taken: () => glints.filter((g) => g.planet === planet.id && g.taken).length,
      count: () => o.lit.size,
      dispose(fn) {
        offs.push(fn);
      },
      on(_event, fn) {
        litListeners.push(fn);
      },
    };
    const built = planet.build(b);
    if (built) yield* built;
    yield;
  }

  const take = (item: string) => {
    const f = finds.get(item);
    if (!f) return;
    if (!pocket.give(item)) return o.grab(f.body);
    world.unbind(f.object);
    world.remove(f.body);
    f.object.removeFromParent();
    disposeTree(f.object);
    f.off();
    finds.delete(item);
  };

  const ownerAt = (p: Vector3) => {
    const z = world.zoneAt(p);
    return z ? owner.get(z)! : "space";
  };

  const spotOf = (id: string) => {
    const s = spots.get(id);
    if (!s) throw new Error(`no spot ${id}`);
    return s;
  };

  const openBloom = (b: Bloom) => o.lit.size >= b.need && !b.shut?.();

  const launchable = () => {
    const feet = character.feet;
    const near = blooms.filter((b) => b.planet === current && (!b.hidden || !b.hidden())).find((b) => feet.distanceTo(b.pad.at) < ON_BLOOM);
    return near && openBloom(near) ? near : null;
  };

  const setCue = (to: typeof cue) => {
    const was = !!cue;
    cue = to;
    if (was !== !!to) o.onCue?.(!!to);
  };

  const turnTo = (spot: Spot) => {
    const face = faces.get(spot);
    if (face) character.forward.copy(face).sub(character.feet).projectOnPlane(character.up).normalize().applyAxisAngle(character.up, -character.yaw);
  };

  const land = (spot: Spot) => {
    character.teleport(spot.at.clone().addScaledVector(spot.up, 0.05), spot.up);
    turnTo(spot);
    moves.reset();
    footing = null;
    current = ownerAt(character.body.position);
    lostT = 0;
    flight = null;
  };

  const aimOf = (to: Spot) => to.at.clone().addScaledVector(to.up, character.ride - 0.25);
  const along: Zone[] = [];
  const mid = new Vector3();
  const near = (from: Vector3, to: Vector3) => zonesNear(world.zones, mid.lerpVectors(from, to, 0.5), from.distanceTo(to), along);
  type Hull = { center: Vector3; radius: number; normals: Vector3[]; offsets: number[] };
  const grid = { cell: 4, count: -1, clear: 0, cells: new Map<number, Hull[]>() };
  const cellKey = (x: number, y: number, z: number) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  const hullGrid = (clear: number) => {
    const statics = world.bodies.filter((b) => b.kind === "static" && b.shape.type === "hull");
    if (statics.length === grid.count && clear === grid.clear) return grid.cells;
    grid.cells.clear();
    grid.count = statics.length;
    grid.clear = clear;
    for (const b of statics) {
      if (b.shape.type !== "hull") continue;
      const normals = b.shape.hull.faces.map((f) => f.normal.clone().applyQuaternion(b.quaternion));
      const hull = { center: b.position.clone(), radius: b.radius, normals, offsets: b.shape.hull.faces.map((f, i) => f.offset + normals[i].dot(b.position)) };
      const r = hull.radius + clear;
      const lo = hull.center.clone().subScalar(r).divideScalar(grid.cell).floor();
      const hi = hull.center.clone().addScalar(r).divideScalar(grid.cell).floor();
      for (let x = lo.x; x <= hi.x; x++)
        for (let y = lo.y; y <= hi.y; y++)
          for (let z = lo.z; z <= hi.z; z++) {
            const k = cellKey(x, y, z);
            const list = grid.cells.get(k);
            if (list) list.push(hull);
            else grid.cells.set(k, [hull]);
          }
    }
    return grid.cells;
  };
  const outside = (hull: Hull, p: Vector3) => {
    let out = -Infinity;
    for (let i = 0; i < hull.normals.length; i++) out = Math.max(out, hull.normals[i].dot(p) - hull.offsets[i]);
    return out;
  };
  const blocked: Blocked = (p) => {
    const clear = grid.clear;
    const near = grid.cells.get(cellKey(Math.floor(p.x / grid.cell), Math.floor(p.y / grid.cell), Math.floor(p.z / grid.cell)));
    let pen = 0;
    if (near) for (const hull of near) if (p.distanceTo(hull.center) < hull.radius + clear) pen = Math.max(pen, clear - outside(hull, p));
    return pen;
  };
  const clearOfHulls = () => {
    hullGrid(character.body.radius);
    return blocked;
  };

  const fly = (b: Bloom, from: Vector3) => {
    const to = spotOf(b.to);
    const time = b.time || flightTime(from, to.at);
    if (o.reduced && !b.leave) {
      setCue(null);
      land(to);
      o.onFly({ ...b, time: 0 });
      return;
    }
    const aim = aimOf(to);
    const v = solveLaunch(near(from, aim), from, aim, time, world.fixed / world.substeps, clearOfHulls());
    character.launch(v, (time - 2 / 60) / 0.85);
    moves.launched();
    setCue(null);
    flight = { ...b, time, left: time, steer: STEER };
    o.onFly(flight);
  };

  const respawnSpot = () => {
    const id = checkpoint[last];
    if (id) return checkpoints.find((c) => c.id === id)!.spot;
    return spotOf(last);
  };

  const die = (reason: string) => {
    if (dying >= 0) return;
    const cut = riding;
    riding = null;
    cut?.();
    dying = 0;
    deathReason = reason;
    o.onDie(reason);
  };

  const respawn = () => {
    dying = -1;
    for (const fn of resets.get(last) ?? []) fn();
    land(respawnSpot());
  };

  const bounce = (ground: Body, slam: boolean) => {
    const boost = bouncy.get(ground);
    if (boost === undefined) return;
    if (typeof boost !== "number") {
      moves.boost(solveLaunch(world.zones, character.body.position, aimOf(boost.to), boost.time, world.fixed / world.substeps), boost.time - 2 / 60);
      return;
    }
    const up = character.up;
    const flat = character.body.velocity.clone().projectOnPlane(up);
    moves.boost(flat.addScaledVector(up, boost * (slam ? 1.3 : 1)), 0.2);
  };

  const offMoves = moves.on((e) => {
    if (e.kind === "jump") {
      const near = launchable();
      if (near) fly(near, character.body.position.clone());
      return;
    }
    if (e.kind === "land" || e.kind === "slam") {
      const ground = character.ground?.body ?? null;
      if (e.kind === "slam") for (const fn of pounds) fn(e.point, ground);
      if (ground) bounce(ground, e.kind === "slam");
    }
  });

  const step = (h: number) => {
    t += h;
    for (const m of world.contacts(character.body).concat(world.contacts(character.legs))) {
      const other = m.a === character.body || m.a === character.legs ? m.b : m.a;
      if (looseIds.has(other)) bump = { body: other, at: t };
    }
    const p = character.body.position;
    current = ownerAt(p);
    if (current !== "space" && character.grounded) last = current;
    for (const s of steps) s.fn({ h, t });
    const under = character.grounded ? (character.ground?.body ?? "ground") : null;
    if (under !== footing && footing && under && under !== "ground" && typeof bouncy.get(under) === "object") bounce(under, false);
    footing = character.grounded ? under : null;
    if (flight) {
      flight.left -= h;
      flight.steer -= h;
      if (flight.steer <= 0 && flight.left > STEER * 2 && !character.grounded) {
        flight.steer = STEER;
        const aim = aimOf(spotOf(flight.to));
        character.body.velocity.copy(steerLaunch(near(p, aim), p, aim, flight.left, world.fixed / world.substeps, character.body.velocity, clearOfHulls()));
      }
      if (flight.left <= 0 || (character.grounded && flight.left < flight.time * 0.5)) {
        const to = spotOf(flight.to);
        if (character.feet.distanceTo(to.at) < SETTLE) {
          const v = character.body.velocity;
          const down = Math.min(0, v.dot(to.up));
          v.copy(to.up).multiplyScalar(down);
          turnTo(to);
        }
        flight = null;
      }
    }
    if (dying >= 0) {
      dying += h;
      if (dying > 0.32) respawn();
      return;
    }
    const ready = !flight && !riding && !parked && dying < 0 && !character.launched && character.grounded ? launchable() : null;
    dwell = ready && ready === waiting ? dwell + h : 0;
    waiting = ready;
    setCue(ready && dwell >= JUMP_CUE.dwell ? ready : null);
    lostT = !flight && !character.launched && !parked && current === "space" ? lostT + h : 0;
    if (lostT > LOST || p.length() > FAR) die("space");
    const feet = character.feet;
    for (const hz of flight || riding ? [] : hazards) {
      if (hz.active && !hz.active()) continue;
      if (feet.distanceToSquared(hz.at) > (hz.radius + 2.5) ** 2) continue;
      if (hz.hit(feet)) {
        die(hz.id);
        break;
      }
    }
    const touchAt = p.clone().addScaledVector(character.up, -character.ride * 0.4);
    for (const b of beacons) {
      if (o.lit.has(b.id) || b.locked?.()) continue;
      const top = b.spot.at.clone().addScaledVector(b.spot.up, 0.9 * (b.mastery ? 1.3 : 1));
      if (touchAt.distanceTo(top) < TOUCH + 0.4) {
        o.lit.add(b.id);
        o.onLit(b);
        for (const fn of litListeners) fn(b.id);
      }
    }
    for (const g of glints) {
      if (g.taken) continue;
      if (touchAt.distanceTo(g.spot.at.clone().addScaledVector(g.spot.up, 0.55)) < TOUCH) {
        g.taken = true;
        g.mesh.visible = false;
        o.glints.add(g.id);
        o.onGlint(g);
      }
    }
    for (const c of checkpoints) {
      if (checkpoint[c.planet] === c.id) continue;
      if (touchAt.distanceTo(c.spot.at.clone().addScaledVector(c.spot.up, 0.5)) < TOUCH) checkpoint = { ...checkpoint, [c.planet]: c.id };
    }
    for (const j of jugs) {
      const b = j.jug.body;
      const far = !b.held && (b.position.length() > FAR || !world.zoneAt(b.position));
      j.lost = far ? j.lost + h : 0;
      if (j.lost < 5) continue;
      b.teleport(j.home, j.turn);
      j.jug.fill = j.fill;
      j.lost = 0;
    }
  };
  offs.push(world.onStep(step));

  const frame = (dt: number, eye: Vector3) => {
    for (const fn of frames) fn(dt, t, eye);
    cueView.show(cue?.pad ?? null, dt, t, eye, o.reduced);
    const spin = o.reduced ? 0 : 1;
    const feet = character.feet;
    for (const b of blooms) {
      const open = openBloom(b);
      const hidden = b.hidden?.() ?? false;
      b.view.group.visible = !hidden;
      const under = current === b.planet && feet.distanceTo(b.pad.at) < (b.under ? OFF_BLOOM : ON_BLOOM) && character.grounded;
      if (under && !b.under) {
        b.press = 1;
        o.onPetal(b, open);
      }
      b.under = under;
      b.press += ((under ? 0.45 : 0) - b.press) * Math.min(1, dt * 9);
      orient(b.view.group, b.pad, -0.04 - 0.09 * b.press);
      b.view.heart.scale.setScalar(1 + 0.35 * b.press);
      const on = open && under;
      b.view.ring.rotation.z += dt * (on ? 8 : open ? 0.8 : 0) * spin;
      b.view.petals.children.forEach((pivot, i) => {
        const petal = pivot.children[0];
        const target = !open ? 1.25 : on ? 0.15 + 0.08 * Math.sin(t * 14 + i) * spin : 0.5;
        petal.rotation.x += (target - petal.rotation.x) * Math.min(1, dt * 8);
      });
      (b.view.heart.material as { opacity: number }).opacity = open ? (on ? 0.8 : 0.35) : 0.04;
      (b.view.ring.material as { opacity: number }).opacity = open ? 0.9 : 0.15;
    }
    for (const b of beacons) {
      orient(b.view.group, b.spot);
      if (b.mastery) b.view.group.scale.setScalar(1.3);
      const target = o.lit.has(b.id) ? 1 : 0;
      b.glow += (target - b.glow) * Math.min(1, dt * 3);
      const k = b.glow;
      (b.view.flame.material as { color: { setRGB(r: number, g: number, b: number): void } }).color.setRGB(0.31 + 0.69 * k, 0.33 + 0.48 * k, 0.43 - 0.18 * k);
      b.view.flame.rotation.y += dt * (0.5 + 2 * k) * spin;
      b.view.flame.scale.setScalar(1 + k * 0.25 * (1 + 0.15 * Math.sin(t * 9) * spin));
      (b.view.halo.material as { opacity: number }).opacity = 0.35 * k;
      b.view.halo.lookAt(eye);
    }
    for (const c of checkpoints) {
      const on = checkpoint[c.planet] === c.id ? 1 : 0;
      (c.view.flame.material as { color: { setRGB(r: number, g: number, b: number): void } }).color.setRGB(0.31 + 0.6 * on, 0.33 + 0.6 * on, 0.43 + 0.5 * on);
      (c.view.halo.material as { opacity: number }).opacity = 0.25 * on;
    }
    for (const g of glints) if (!g.taken) orient(g.mesh, g.spot, 0.55, t * 2.4 * spin);
    for (const id of places) pocket.at(id, current === id.split(":")[1]);
  };

  return {
    step,
    frame,
    spots,
    blooms,
    beacons,
    glints,
    checkpoints,
    hazards,
    throwTargets,
    pieces,
    owner,
    planets: byId,
    get t() {
      return t;
    },
    bumped() {
      return bump && t - bump.at < BUMP.hold && !bump.body.held && o.reaches(bump.body) ? { id: looseIds.get(bump.body)!, body: bump.body } : null;
    },
    get current() {
      return current;
    },
    get last() {
      return last;
    },
    set last(id: string) {
      last = id;
    },
    get flying() {
      return flight;
    },
    get dying() {
      return dying >= 0;
    },
    get deathReason() {
      return deathReason;
    },
    get cue() {
      return cue?.id ?? null;
    },
    get ghost() {
      return ghosts.some((fn) => fn());
    },
    get watch() {
      for (const fn of watches) {
        const w = fn();
        if (w) return w;
      }
      return null;
    },
    get checkpoint() {
      return checkpoint[last] ?? "";
    },
    clearCheckpoints() {
      checkpoint = {};
    },
    clearPieces() {
      for (const p of pieces) p.finished = false;
    },
    ownerAt,
    spotOf,
    openBloom,
    land,
    fly,
    die,
    respawn,
    resetPlanet(id: string) {
      for (const fn of resets.get(id) ?? []) fn();
    },
    status() {
      return Object.assign({ jumpCue: cue?.id ?? "" }, ...statuses.map((fn) => fn())) as Record<string, string | number | boolean>;
    },
    finds,
    jugs,
    sky(on: boolean) {
      if (on === skyOn) return;
      skyOn = on;
      for (const fn of skies) fn(on);
    },
    park(on: boolean) {
      parked = on;
    },
    ride(cut: (() => void) | null) {
      riding = cut;
    },
    away() {
      setCue(null);
      for (const id of places) pocket.at(id, false);
    },
    dispose() {
      setCue(null);
      offMoves();
      offs.forEach((off) => off());
      for (const f of finds.values()) f.off();
      for (const j of jugs) j.jug.dispose();
      for (const id of places) pocket.at(id, false);
    },
  };
}
