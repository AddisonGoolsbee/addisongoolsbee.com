import { Frustum, InstancedMesh, Matrix4, Quaternion, Vector3, type Color, type Mesh, type Object3D, type PerspectiveCamera } from "three";
import type { CharacterController, Grabber, MoveInput, Moves, World } from "../../engine/physics3d";
import type { Look } from "../../engine/look";
import type { EdgeId, Relative } from "../../engine/portals";
import type { Runtime } from "./kit/runtime";

export interface HookOptions {
  root(): HTMLElement | null;
  canvas: HTMLCanvasElement;
  events: string[];
  world: World;
  character: CharacterController;
  moves: Moves;
  runtime: Runtime;
  look: Look;
  camera: PerspectiveCamera;
  scene: Object3D;
  grabber: Grabber;
  readonly mode: string;
  readonly throwLock: boolean;
  readonly gnome: number;
  readonly deaths: number;
  readonly arrival: (Relative & { edge: EdgeId; wick: number }) | null;
  flown: string[];
  lit: Set<string>;
  glints: Set<string>;
  pause(on: boolean): void;
  simulate(dt: number, input: MoveInput): void;
  start(planet: string): void;
  clear(): void;
  onPiece(fn: (id: string) => void): () => void;
}

export interface Step {
  keys?: string[];
  ms?: number;
  turn?: number;
  pitch?: number;
}

const DEG = 180 / Math.PI;
const LAMP = 4.5;
const SHELL = 1.3;
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const MOVE: Record<string, [number, number]> = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function inputOf(keys: string[]): MoveInput {
  let x = 0;
  let z = 0;
  for (const k of keys) {
    const m = MOVE[k];
    if (!m) continue;
    x += m[0];
    z += m[1];
  }
  const len = Math.hypot(x, z);
  return { x: len > 1 ? x / len : x, z: len > 1 ? z / len : z, run: keys.includes("ShiftLeft") || keys.includes("ShiftRight"), jump: keys.includes("Space"), crouch: keys.includes("KeyC") };
}

const arrivalOf = (a: Relative & { edge: EdgeId; wick: number }) => ({
  arriveEdge: a.edge,
  arriveWick: r1(a.wick),
  arriveHeight: r1(a.offset[1]),
  arriveSide: r1(Math.hypot(a.offset[0], a.offset[2])),
  arriveClimb: r1(a.velocity[1]),
});

export function createHook(o: HookOptions) {
  const { character, runtime, world } = o;
  let frames = 0;
  let drained = 0;
  const fwd = new Vector3();
  const right = new Vector3();

  const local = (p: Vector3) => {
    const d = p.clone().sub(character.feet);
    character.heading(fwd);
    right.crossVectors(fwd, character.up);
    return { ahead: r1(d.dot(fwd)), right: r1(d.dot(right)), above: r1(d.dot(character.up)) };
  };

  const probe = (angle: number) => {
    character.heading(fwd).applyAxisAngle(character.up, -angle);
    const down = character.up.clone().negate();
    const out: Record<string, number | null> = {};
    for (const d of [0, 1.5, 3, 5]) {
      const from = character.body.position.clone().addScaledVector(fwd, d).addScaledVector(character.up, 0.8);
      const hit = world.raycast(from, down, 8, (b) => b !== character.body && b !== character.legs);
      out[`${d}m`] = hit ? r1(hit.distance - 0.8 - character.ride) : null;
    }
    const wall = world.raycast(character.body.position, fwd, 3, (b) => b !== character.body && b !== character.legs);
    return { ...out, wall: wall ? r1(wall.distance) : null };
  };

  const near = <T extends { at: Vector3 }>(list: T[], range: number) =>
    list
      .map((x) => ({ x, d: x.at.distanceTo(character.feet) }))
      .filter((e) => e.d < range)
      .sort((a, b) => a.d - b.d);

  const eye = new Vector3();
  const sees = (at: Vector3) => {
    character.eye(world.alpha, eye);
    const to = at.clone().sub(eye);
    const d = to.length();
    const hit = world.raycast(eye, to.divideScalar(d), d, (b) => b !== character.body && b !== character.legs);
    return !hit || hit.distance > d - SHELL;
  };

  const observe = (goal?: string) => {
    const feet = character.feet;
    const v = character.body.velocity;
    const up = character.up;
    const piece = goal?.startsWith("piece:") ? runtime.pieces.find((p) => `piece:${p.id}` === goal) : undefined;
    const g = piece ? { ...piece, lit: piece.finished } : goal ? runtime.beacons.find((b) => b.id === goal) : undefined;
    const flame = g?.spot.at.clone().addScaledVector(g.spot.up, 0.9);
    const done = (id: string) => (piece ? piece.finished : o.lit.has(id));
    const dark = !!runtime.planets.get(runtime.current)?.dark;
    const events = o.events.splice(0, o.events.length);
    drained += events.length;
    return {
      t: r2(runtime.t),
      mode: o.mode,
      planet: runtime.current,
      standingOn: runtime.last,
      grounded: character.grounded,
      move: o.moves.state,
      flying: runtime.flying?.id ?? null,
      pos: feet.toArray().map(r1),
      up: up.toArray().map(r2),
      speed: { ground: r1(v.clone().projectOnPlane(up).length()), vertical: r1(v.dot(up)) },
      look: { yaw: Math.round(o.look.yaw * DEG), pitch: Math.round(o.look.pitch * DEG) },
      lit: [...o.lit],
      glints: o.glints.size,
      deaths: o.deaths,
      checkpoint: runtime.checkpoint,
      goal: g && flame ? { id: g.id, name: g.name, planet: g.planet, lit: done(g.id), ...(done(g.id) || sees(flame) ? { distance: r1(g.spot.at.distanceTo(feet)), ...local(g.spot.at) } : { seen: false }) } : null,
      blooms: near(
        runtime.blooms.filter((b) => !b.hidden?.()).map((b) => ({ at: b.pad.at, b })),
        30,
      ).map(({ x, d }) => ({ id: x.b.id, to: x.b.to, open: runtime.openBloom(x.b), need: x.b.need, distance: r1(d), ...local(x.at) })),
      hazards: near(
        runtime.hazards,
        dark ? LAMP : 9,
      ).map(({ x, d }) => ({ kind: x.kind, ...(x.active ? { active: x.active() } : {}), ...(x.looks ? { looks: x.looks() } : {}), distance: r1(Math.max(0, d - x.radius)), ...local(x.at) })),
      checkpoints: near(
        runtime.checkpoints.map((c) => ({ at: c.spot.at, c })),
        15,
      ).map(({ x, d }) => ({ id: x.c.id, distance: r1(d), ...local(x.at) })),
      glintsNear: near(
        runtime.glints.filter((x) => !x.taken).map((x) => ({ at: x.spot.at, x })),
        10,
      ).map(({ x, d }) => ({ distance: r1(d), ...local(x.at) })),
      planets: [...runtime.planets.values()]
        .map((p) => ({ p, d: p.center.distanceTo(feet) }))
        .filter((e) => e.d < 45)
        .sort((a, b) => a.d - b.d)
        .map(({ p, d }) => ({ id: p.id, name: p.name, toCenter: r1(d), ...local(p.center) })),
      ground: { ahead: probe(0), right: probe(Math.PI / 2), behind: probe(Math.PI), left: probe(-Math.PI / 2) },
      events,
    };
  };

  const act = (steps: Step[], goal?: string) => {
    for (const s of steps) {
      if (s.turn) o.look.turn((-s.turn / DEG), 0);
      if (s.pitch !== undefined) o.look.set(o.look.yaw, s.pitch / DEG);
      const input = inputOf(s.keys ?? []);
      const n = Math.max(1, Math.round(((s.ms ?? 0) / 1000) * 60));
      for (let i = 0; i < n; i++) o.simulate(1 / 60, input);
    }
    o.simulate(1 / 60, inputOf([]));
    return observe(goal);
  };

  const api = {
    observe,
    act,
    pause: o.pause,
    start: (planet: string) => {
      o.start(planet);
      o.events.length = 0;
      return observe();
    },
    clear: o.clear,
    challenges: () => runtime.beacons.map((b) => ({ id: b.id, planet: b.planet, name: b.name, mastery: !!b.mastery })),
    pieces: () => runtime.pieces.map((p) => ({ id: p.id, planet: p.planet, name: p.name, done: p.finished, at: p.spot.at.toArray() })),
    onPiece: o.onPiece,
    pad(id: string) {
      const b = runtime.blooms.find((x) => x.id === id);
      if (!b) return false;
      runtime.last = b.planet;
      runtime.land(b.pad);
      return true;
    },
    stand(spot: string) {
      runtime.land(runtime.spotOf(spot));
    },
    bodies: (name: string) => world.bodies.filter((b) => b.name === name).map((b) => b.position.toArray()),
    motion: (name: string) => world.bodies.filter((b) => b.name === name).map((b) => ({ at: b.position.toArray(), v: b.velocity.toArray(), mass: b.mass, radius: b.radius })),
    beacon(id: string) {
      return runtime.beacons.find((b) => b.id === id)?.spot.at.toArray();
    },
    where(p: number[]) {
      const at = new Vector3(p[0], p[1], p[2]);
      return { distance: r1(at.distanceTo(character.feet)), ...local(at) };
    },
    inView(p: number[]) {
      const at = new Vector3(p[0], p[1], p[2]);
      o.camera.updateMatrixWorld();
      const to = at.clone().sub(o.camera.position);
      const d = to.length();
      const hit = world.raycast(o.camera.position, to.divideScalar(d), d, (b) => b !== character.body && b !== character.legs && b.kind !== "dynamic");
      return { frame: new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(o.camera.projectionMatrix, o.camera.matrixWorldInverse)).containsPoint(at), clear: sees(at), camera: !hit || hit.distance > d - 0.3 };
    },
    named(name: string) {
      o.scene.updateMatrixWorld(true);
      const shown = (x: Object3D | null) => {
        for (; x; x = x.parent) if (!x.visible) return false;
        return true;
      };
      const found: Object3D[] = [];
      o.scene.traverse((x) => x.name === name && found.push(x));
      return found.map((x) => {
        const body = (x.userData.body as { position: Vector3 } | undefined)?.position.toArray();
        const parts =
          x instanceof InstancedMesh
            ? Array.from({ length: x.count }, (_, i) => {
                const m = new Matrix4();
                x.getMatrixAt(i, m);
                const at = new Vector3();
                const size = new Vector3();
                m.premultiply(x.matrixWorld).decompose(at, new Quaternion(), size);
                return { at: at.toArray(), size: size.x };
              })
            : x.children.filter((k) => k.name !== "outline").map((k) => ({ at: k.getWorldPosition(new Vector3()).toArray(), size: k.scale.x }));
        const paint = ((x as Mesh).material ?? (x.children[0] as Mesh | undefined)?.material) as { color?: Color } | undefined;
        return { at: x.getWorldPosition(new Vector3()).toArray(), shown: shown(x), body, parts, tint: paint?.color?.getHexString() };
      });
    },
    screen(p: number[]) {
      const q = new Vector3(p[0], p[1], p[2]).project(o.camera);
      return [((q.x + 1) / 2) * o.canvas.clientWidth, ((1 - q.y) / 2) * o.canvas.clientHeight, q.z];
    },
  };
  const slot = window as unknown as { __galaxy?: typeof api };

  const write = () => {
    frames++;
    const root = o.root();
    if (!root) return;
    const ds = root.dataset;
    const s: Record<string, string | number | boolean> = {
      ready: 1,
      frame: frames,
      t: r2(runtime.t),
      mode: o.mode,
      planet: runtime.current,
      last: runtime.last,
      grounded: character.grounded,
      move: o.moves.state,
      flying: runtime.flying?.id ?? "",
      jumps: character.jumps,
      lit: o.lit.size,
      litIds: [...o.lit].sort().join(" "),
      glints: o.glints.size,
      deaths: o.deaths,
      dying: runtime.dying,
      held: o.grabber.held?.name ?? "",
      throwLock: o.throwLock,
      gnome: r2(o.gnome),
      pos: character.feet.toArray().map(r1).join(" "),
      events: drained + o.events.length,
      pieces: runtime.pieces.filter((p) => p.finished).map((p) => p.id).sort().join(" "),
      flown: o.flown.join(" "),
      ...(o.arrival ? arrivalOf(o.arrival) : {}),
      ...runtime.status(),
    };
    for (const [k, value] of Object.entries(s)) {
      const str = String(value);
      if (ds[k] !== str) ds[k] = str;
    }
  };

  return {
    write,
    install() {
      if (import.meta.env.DEV) slot.__galaxy = api;
    },
    dispose() {
      if (import.meta.env.DEV && slot.__galaxy === api) delete slot.__galaxy;
    },
  };
}
