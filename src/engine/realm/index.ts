import {
  Box3,
  CircleGeometry,
  DoubleSide,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Plane,
  Quaternion,
  Scene,
  ShaderMaterial,
  Sphere,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type ColorRepresentation,
  type Ray,
  type WebGLRenderer,
} from "three";
import type { Navigator } from "@solidjs/router";
import { dissolve, type Handoff } from "../handoff";
import { createInteract, type Interact, type Offer, type Source, type Target } from "../interact";
import { Controls, Look, bindLook, createTouchControls, type LookBinding, type TouchControls } from "../look";
import { EDGES, frameOf, placeOn, relative, ROUTES, type EdgeId, type Place as PlaceId, type Pose } from "../portals";
import { createRenderer, disposeShared, moonlight } from "../style";

export type { PlaceId };

const STATS = import.meta.env.DEV;
const STREAMS_KEPT = 20;

export const REALM = {
  slice: 4,
  near: 0.05,
  far: 2400,
};

export type Entry = { kind: "cold" } | { kind: "cross"; h: Handoff };

export interface Cold {
  handoff: Handoff | null;
}

export interface Place {
  scene: Scene;
  clear: ColorRepresentation;
  feet(): Vector3;
  enter(entry: Entry): void;
  leave(): void;
  frame(dt: number): void;
  idle(dt: number): void;
  longestFrame?: number;
  prerender?(): void;
  after?(): void;
  intercept?(source: Source): boolean;
  quietCapture?: boolean;
  sight?(ray: Ray): number;
  offer?(): Offer | null;
  attach?(hud: unknown): void;
  pause?(hidden: boolean): void;
  neighbour?(place: PlaceId, ready: boolean): void;
  windows?(): readonly Box3[] | null;
  aim?: PerspectiveCamera;
  dispose(): void;
}

export interface PlaceContext {
  readonly id: PlaceId;
  readonly renderer: WebGLRenderer;
  readonly camera: PerspectiveCamera;
  readonly overlay: Group;
  readonly look: Look;
  readonly controls: Controls;
  readonly touch: TouchControls;
  readonly interact: Interact;
  readonly reduced: boolean;
  register(target: Target): () => void;
  own(dispose: () => void): void;
  current(): boolean;
  ready(place: PlaceId): boolean;
  windowed(): boolean;
  cross(edge: EdgeId, pose: Pose, phase?: Handoff["phase"]): boolean;
  listen<K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void): void;
  suspend(on: boolean): void;
}

export type Build = (ctx: PlaceContext, cold: Cold | null) => Generator<unknown, Place, unknown>;

export interface PlaceDef {
  id: PlaceId;
  load(): Promise<{ build: Build }>;
}

export interface Carry {
  update(dt: number): void;
  dispose(): void;
}

export interface Opening {
  offset: number;
  radius: number;
}

export interface Link {
  edge: EdgeId;
  load: number;
  unload: number;
  openings?: Partial<Record<PlaceId, Opening>>;
  sky?: true;
  clear?: PlaceId;
  open?: () => boolean;
}

export interface RealmConfig {
  places: PlaceDef[];
  links: Link[];
  carry(scene: Scene, camera: PerspectiveCamera): Carry;
}

type Phase = "build" | "compile" | "link" | "upload";

export interface StreamStat {
  id: PlaceId;
  frame: number;
  at: number;
  built: number;
  ready: number;
  readyAt: number;
  frames: number;
  steps: Record<Phase, number>;
  ms: Record<Phase, number>;
  worst: Record<Phase, number>;
  phaseFrames: Record<Phase, number>;
  buildSteps: number[];
  waits: number;
  worstStep: number;
  worstFrame: number;
  worstWork: number;
}

interface Slot {
  def: PlaceDef;
  phase: Phase;
  stream: StreamStat | null;
  ctx: PlaceContext;
  loading: Promise<Slot> | null;
  builder: Generator<unknown, Place, unknown> | null;
  warming: Generator<unknown, void, unknown> | null;
  place: Place | null;
  ready: boolean;
  gone: boolean;
  hud: unknown;
  offs: (() => void)[];
  targets: Map<Target, (() => void) | null>;
  idleMs: number;
  calls: number;
}

export interface RealmStats {
  frame: number;
  current: PlaceId;
  loaded: PlaceId[];
  ready: PlaceId[];
  crossings: number;
  slices: number[];
  idle: Record<string, number>;
  calls: Record<string, number>;
  frames: number[];
  work: number[];
  crossingWorst: number;
  crossingWork: number;
  streams: StreamStat[];
  overrun: number;
  gpu: { geometries: number; textures: number; programs: number; target: number };
}

declare global {
  interface Window {
    __realm?: { stats(): RealmStats; reset(): void };
  }
}

const frameMatrix = (edge: EdgeId, place: PlaceId) => {
  const o = placeOn(new Object3D(), frameOf(edge, place));
  o.updateMatrix();
  return o.matrix.clone();
};

const linkSides = (edge: EdgeId) => [EDGES[edge].from, EDGES[edge].to] as [PlaceId, PlaceId];

const RIM = 24;

const linked = (program: object) => (program as { isReady(): boolean }).isReady();
const drawn = (o: Object3D) => "isMesh" in o || "isPoints" in o || "isLine" in o || "isSprite" in o;
const lit = (o: Object3D): boolean => "isLight" in o || o.children.some(lit);
function gather(root: Object3D, units: Object3D[]): boolean {
  let whole = false;
  for (const c of root.children) {
    if (drawn(c) && !lit(c)) units.push(c);
    else {
      if (drawn(c)) whole = true;
      if (gather(c, units)) whole = true;
    }
  }
  return whole;
}

const portalMaterial = () =>
  new ShaderMaterial({
    uniforms: { map: { value: null }, origin: { value: new Vector2() }, size: { value: new Vector2(1, 1) } },
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform sampler2D map;
      uniform vec2 origin;
      uniform vec2 size;
      void main() {
        gl_FragColor = texture2D(map, (gl_FragCoord.xy - origin) / size);
        #include <colorspace_fragment>
      }`,
    side: DoubleSide,
  });

interface Portal {
  link: Link;
  from: PlaceId;
  to: PlaceId;
  center: Vector3;
  normal: Vector3;
  bounds: Sphere;
  rim: Vector3[];
  mesh: Mesh<CircleGeometry, ShaderMaterial>;
}

function boot(config: RealmConfig, first: PlaceId) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = document.createElement("div");
  host.dataset.testid = "realm";
  host.className = "fixed inset-0 overflow-hidden bg-space select-none";
  Object.assign(host.style, { zIndex: "0", touchAction: "none" });
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 w-full h-full block outline-none touch-none";
  canvas.dataset.testid = `${first}-canvas`;
  host.append(canvas);
  document.body.prepend(host);

  const renderer = createRenderer(canvas);
  renderer.autoClear = false;
  const overlay = new Scene();
  const eye = new PerspectiveCamera(70, 1, REALM.near, REALM.far);
  overlay.add(eye);
  moonlight(overlay);
  const carry = config.carry(overlay, eye);
  const look = new Look();
  const controls = new Controls();
  const touch = createTouchControls(host, controls);
  const binding: LookBinding = bindLook(canvas, look, { controls, claim: touch.claim });
  const io = {
    root: host,
    surface: canvas,
    camera: eye as PerspectiveCamera,
    view: eye as PerspectiveCamera,
    look,
    intercept: (source: Source) => !!slots.get(current)?.place?.intercept?.(source),
    quietCapture: () => !!slots.get(current)?.place?.quietCapture,
    sight: (ray: Ray) => slots.get(current)?.place?.sight?.(ray) ?? 0,
    offer: () => slots.get(current)?.place?.offer?.() ?? null,
  };
  const interact = createInteract(io);

  const slots = new Map<PlaceId, Slot>();
  const attached = new Set<PlaceId>();
  let current: PlaceId = first;
  let navigate: Navigator | null = null;
  let raf = 0;
  let last = 0;
  let frame = 0;
  let crossed = false;
  let crossings = 0;
  let crossingUntil = -1;
  let crossingWorst = 0;
  const slices: number[] = [];
  const frames: number[] = [];
  const work: number[] = [];
  let crossingWork = 0;
  const streams: StreamStat[] = [];
  let busy: StreamStat[] = [];
  let stepped = 0;
  let longest = 0;
  let overrun = 0;
  let firstRender = true;
  let windowed = false;
  let alive = true;

  const portalScene = new Scene();
  const portals: Portal[] = config.links.flatMap((link) => {
    const [a, b] = linkSides(link.edge);
    return ([a, b] as const).flatMap((from) => {
      const o = link.openings?.[from];
      if (!o) return [];
      const f = frameOf(link.edge, from);
      const normal = new Vector3(...f.up).normalize();
      const center = new Vector3(...f.origin).addScaledVector(normal, o.offset);
      const mesh = new Mesh(new CircleGeometry(o.radius, 48), portalMaterial());
      mesh.position.copy(center);
      mesh.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal));
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.updateMatrixWorld();
      portalScene.add(mesh);
      const rim = Array.from({ length: RIM }, (_, i) => new Vector3(Math.cos((i / RIM) * Math.PI * 2) * o.radius, Math.sin((i / RIM) * Math.PI * 2) * o.radius, 0).applyMatrix4(mesh.matrixWorld));
      return [{ link, from, to: from === a ? b : a, center, normal, bounds: new Sphere(center, o.radius), rim, mesh }];
    });
  });
  let target: WebGLRenderTarget | null = null;
  const view = () => {
    const size = renderer.getDrawingBufferSize(new Vector2());
    if (!target) {
      target = new WebGLRenderTarget(size.x, size.y);
      target.texture.colorSpace = SRGBColorSpace;
    } else if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    return target;
  };
  const frustum = new Frustum();
  const projected = new Matrix4();
  const clip = new Plane();
  const farClip = new Plane();
  const point = new Vector3();

  const transforms = new Map<string, Matrix4>();
  const matrix = (edge: EdgeId, place: PlaceId) => {
    const key = `${edge}:${place}`;
    let m = transforms.get(key);
    if (!m) transforms.set(key, (m = frameMatrix(edge, place)));
    return m;
  };
  const between = (edge: EdgeId, from: PlaceId, to: PlaceId) => {
    const key = `${edge}:${from}>${to}`;
    let m = transforms.get(key);
    if (!m) transforms.set(key, (m = matrix(edge, to).clone().multiply(matrix(edge, from).clone().invert())));
    return m;
  };
  const follow = (cam: PerspectiveCamera, m: Matrix4, camera: PerspectiveCamera) => {
    cam.matrixAutoUpdate = false;
    cam.matrixWorldAutoUpdate = false;
    cam.matrixWorld.multiplyMatrices(m, camera.matrixWorld);
    cam.matrix.copy(cam.matrixWorld);
    cam.matrix.decompose(cam.position, cam.quaternion, cam.scale);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  };
  const make = (def: PlaceDef): Slot => {
    const camera = new PerspectiveCamera(70, 1, REALM.near, REALM.far);
    camera.matrixAutoUpdate = true;
    const group = new Group();
    eye.add(group);
    const slot: Slot = { def, phase: "build", stream: null, ctx: null!, loading: null, builder: null, warming: null, place: null, ready: false, gone: false, hud: null, offs: [], targets: new Map(), idleMs: 0, calls: 0 };
    const mine = () => current === def.id && slot.ready;
    slot.ctx = {
      id: def.id,
      renderer,
      camera,
      overlay: group,
      look,
      controls,
      touch,
      interact,
      reduced,
      register: (t) => {
        slot.targets.set(t, mine() ? interact.register(t) : null);
        return () => {
          slot.targets.get(t)?.();
          slot.targets.delete(t);
        };
      },
      own: (dispose) => void slot.offs.push(dispose),
      current: mine,
      ready: (id) => !!slots.get(id)?.ready,
      windowed: () => current !== def.id && windowed,
      cross: (edge, pose, phase) => cross(def.id, edge, pose, phase),
      listen: (type, fn) => {
        const gated = (e: Event) => mine() && (fn as (e: Event) => void)(e);
        window.addEventListener(type, gated);
        slot.offs.push(() => window.removeEventListener(type, gated));
      },
      suspend: (on) => mine() && binding.suspend(on),
    };
    slots.set(def.id, slot);
    return slot;
  };

  const activate = (slot: Slot, on: boolean) => {
    for (const [t, off] of slot.targets) {
      if (on && !off) slot.targets.set(t, interact.register(t));
      if (!on && off) {
        off();
        slot.targets.set(t, null);
      }
    }
  };

  const warmed = new WeakSet<object>();
  const unclipped: Plane[] = [];
  const clipped = [new Plane()];
  const blank = new Scene();
  const WAIT = Symbol();
  let deadline = 0;
  let primed = "";
  const prime = (through: boolean, camera: PerspectiveCamera) => {
    const key = `${frame}:${through}`;
    if (primed === key) return;
    renderer.clippingPlanes = through ? clipped : unclipped;
    renderer.render(blank, camera);
    renderer.clippingPlanes = unclipped;
    primed = key;
  };
  function* warm(slot: Slot): Generator<unknown, void, unknown> {
    const { scene } = slot.place!;
    const cam = slot.ctx.camera;
    slot.phase = "compile";
    const units: Object3D[] = [];
    const whole = gather(scene, units);
    const list = whole ? [...units, scene] : units;
    const lamps: Object3D[] = [];
    scene.traverseVisible((o) => void ("isLight" in o && lamps.push(o)));
    // three's compile() walks the whole target scene for lights on every call; the lights are fixed after the build, so hand it them once.
    const lamplit = new Scene();
    lamplit.traverseVisible = (fn) => lamps.forEach(fn);
    const programs = renderer.info.programs!;
    const mine = new Set<(typeof programs)[number]>();
    for (const through of [false, true]) {
      let i = 0;
      while (i < list.length) {
        prime(through, cam);
        renderer.setRenderTarget(through ? view() : null);
        lamplit.fog = scene.fog;
        lamplit.environment = scene.environment;
        lamplit.environmentRotation.copy(scene.environmentRotation);
        const known = programs.length;
        do {
          const unit = list[i++];
          renderer.compile(unit, cam, unit === scene ? scene : lamplit);
        } while (i < list.length && performance.now() < deadline);
        for (const p of programs.slice(known)) mine.add(p);
        renderer.setRenderTarget(null);
        yield;
      }
    }
    slot.phase = "link";
    let waiting = [...mine].filter((p) => !warmed.has(p));
    while (waiting.length) {
      const next = waiting.find(linked);
      if (next) {
        warmed.add(next);
        next.getUniforms();
        yield;
      } else yield WAIT;
      waiting = waiting.filter((p) => !warmed.has(p) && programs.includes(p));
    }
    slot.phase = "upload";
    const all: Object3D[] = [];
    const items: Object3D[] = [];
    const owner = new Map<Object3D, Object3D>();
    const walk = (o: Object3D, root: Object3D | null) => {
      all.push(o);
      if (root && "isLight" in o) owner.set(o, root);
      if (drawn(o) && !root) items.push(o);
      for (const c of o.children) walk(c, root ?? (drawn(o) ? o : null));
    };
    walk(scene, null);
    // Draws a slice of the place each frame with the place's own lights and fog, without reparenting anything: the proxy only borrows the children list.
    const proxy = new Scene();
    proxy.matrixWorldAutoUpdate = false;
    let done = 0;
    let size = 32;
    while (done < items.length) {
      const visible = all.map((o) => o.visible);
      const culled = all.map((o) => o.frustumCulled);
      const lights = new Set<Object3D>();
      scene.traverseVisible((o) => void ("isLight" in o && lights.add(o)));
      for (const o of all) {
        o.frustumCulled = false;
        if (!("isLight" in o)) o.visible = true;
        else if (!lights.has(o)) o.visible = false;
      }
      scene.updateMatrixWorld();
      proxy.fog = scene.fog;
      proxy.environment = scene.environment;
      proxy.environmentRotation.copy(scene.environmentRotation);
      const mask = cam.layers.mask;
      cam.layers.enableAll();
      renderer.setRenderTarget(null);
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      do {
        const batch = items.slice(done, done + size);
        const inBatch = new Set(batch);
        proxy.children = [...[...lights].filter((l) => !inBatch.has(owner.get(l) ?? l)), ...batch];
        const t = performance.now();
        renderer.render(proxy, cam);
        const ms = performance.now() - t;
        proxy.children = [];
        done += batch.length;
        size = ms < 4 ? size * 2 : ms > 16 ? Math.max(8, size >> 1) : size;
      } while (done < items.length && performance.now() < deadline);
      renderer.setScissorTest(false);
      primed = "";
      cam.layers.mask = mask;
      all.forEach((o, i) => {
        o.visible = visible[i];
        o.frustumCulled = culled[i];
      });
      if (done < items.length) yield;
    }
  }
  const tell = (slot: Slot, ready: boolean) => {
    for (const s of slots.values()) {
      if (s === slot || !s.place) continue;
      s.place.neighbour?.(slot.def.id, ready);
      if (ready && s.ready) slot.place!.neighbour?.(s.def.id, true);
    }
  };
  const finish = (slot: Slot, place: Place) => {
    slot.place = place;
    slot.builder = null;
    slot.warming = warm(slot);
    if (slot.hud) place.attach?.(slot.hud);
  };
  const run = (slot: Slot, until: number) => {
    deadline = until;
    while ((slot.builder || slot.warming) && performance.now() < until) {
      const t = performance.now();
      let waited = false;
      if (slot.builder) {
        const r = slot.builder.next();
        primed = "";
        if (r.done) finish(slot, r.value);
      } else {
        const r = slot.warming!.next();
        if (r.done) {
          slot.warming = null;
          slot.ready = !slot.gone;
          if (slot.ready) tell(slot, true);
          if (STATS && slot.ready && slot.stream) {
            slot.stream.ready = frame;
            slot.stream.readyAt = performance.now();
          }
        } else if (r.value === WAIT) waited = true;
      }
      const spent = performance.now() - t;
      if (STATS) {
        slices.push(spent);
        stepped += spent;
        longest = Math.max(longest, spent);
      }
      const st = slot.stream;
      if (STATS && st) {
        const phase = slot.phase;
        st.steps[phase]++;
        if (phase === "build" && st.buildSteps.length < 200) st.buildSteps.push(spent);
        st.ms[phase] += spent;
        st.worst[phase] = Math.max(st.worst[phase], spent);
        st.worstStep = Math.max(st.worstStep, spent);
        if (waited) st.waits++;
      }
      if (waited) break;
    }
  };

  const defOf = (id: PlaceId) => {
    const def = config.places.find((p) => p.id === id);
    if (!def) throw new Error(`no place ${id}`);
    return def;
  };
  const load = (id: PlaceId, cold: Cold | null) => {
    const slot = slots.get(id) ?? make(defOf(id));
    if (STATS && !slot.loading && !cold) {
      const zero = () => ({ build: 0, compile: 0, link: 0, upload: 0 });
      slot.stream = { id, frame, at: performance.now(), built: 0, ready: 0, readyAt: 0, frames: 0, steps: zero(), ms: zero(), worst: zero(), phaseFrames: zero(), buildSteps: [], waits: 0, worstStep: 0, worstFrame: 0, worstWork: 0 };
      streams.push(slot.stream);
      if (streams.length > STREAMS_KEPT) streams.shift();
    }
    slot.loading ??= slot.def.load().then(({ build }) => {
      if (STATS && slot.stream) slot.stream.built = performance.now();
      if (!slot.gone) slot.builder = build(slot.ctx, cold);
      return slot;
    });
    return slot.loading;
  };

  const unload = (id: PlaceId) => {
    const slot = slots.get(id)!;
    slot.gone = true;
    slots.delete(id);
    if (slot.ready) tell(slot, false);
    activate(slot, false);
    slot.offs.splice(0).forEach((off) => off());
    slot.place?.dispose();
    slot.ctx.overlay.removeFromParent();
  };

  const cross = (from: PlaceId, edge: EdgeId, pose: Pose, phase?: Handoff["phase"]) => {
    const e = EDGES[edge];
    const to = e.from === from ? e.to : e.from;
    const slot = slots.get(to);
    if (!slot?.ready || !slot.place) return false;
    const h: Handoff = { edge, ...relative(frameOf(edge, from), pose), ...(phase ? { phase } : {}) };
    const old = slots.get(from)!;
    old.place!.leave();
    activate(old, false);
    current = to;
    activate(slot, true);
    const cam = slot.ctx.camera;
    cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = true;
    cam.scale.set(1, 1, 1);
    cam.near = REALM.near;
    cam.far = REALM.far;
    cam.updateProjectionMatrix();
    io.camera = slot.place.aim ?? cam;
    io.view = cam;
    canvas.dataset.testid = `${to}-canvas`;
    slot.place.enter({ kind: "cross", h });
    crossed = true;
    crossings++;
    crossingUntil = performance.now() + 1000;
    navigate?.(ROUTES[to]);
    return true;
  };

  const skies = (id: PlaceId) => {
    const out: { there: Slot; edge: EdgeId; from: PlaceId; m: Matrix4; clear: boolean }[] = [];
    const seen = new Set<PlaceId>([id, current]);
    const walk = (from: PlaceId, m: Matrix4 | null, clear: boolean) => {
      for (const l of config.links) {
        if (!l.sky) continue;
        const [a, b] = linkSides(l.edge);
        if (a !== from && b !== from) continue;
        const to = a === from ? b : a;
        const there = slots.get(to);
        if (seen.has(to) || !there?.ready || !there.place) continue;
        seen.add(to);
        const step = between(l.edge, from, to);
        const at = m ? step.clone().multiply(m) : step;
        const apart = m ? clear : l.clear === from;
        out.push({ there, edge: l.edge, from, m: at, clear: apart });
        walk(to, at, apart);
      }
    };
    walk(id, null, false);
    return out;
  };

  const urgency = new Map<PlaceId, number>();
  const rank = (s: Slot) => (s.def.id === current ? 3 : (urgency.get(s.def.id) ?? 2));
  const stream = () => {
    const here = slots.get(current)!.place!;
    const feet = here.feet();
    const near = new Set<PlaceId>([current]);
    urgency.clear();
    for (const l of config.links) {
      const sides = linkSides(l.edge);
      if (!sides.includes(current) || l.open?.() === false) continue;
      const other = sides[0] === current ? sides[1] : sides[0];
      const o = frameOf(l.edge, current).origin;
      const d = Math.hypot(feet.x - o[0], feet.y - o[1], feet.z - o[2]);
      if (d < (slots.has(other) ? l.unload : l.load)) {
        near.add(other);
        urgency.set(other, Math.min(urgency.get(other) ?? Infinity, d / l.load));
        if (!slots.has(other)) void load(other, null);
      }
    }
    for (const id of [...near]) {
      if (id === current) continue;
      const place = slots.get(id)?.place;
      if (!place) continue;
      const at = place.feet();
      for (const sky of skies(id)) {
        if (sky.from !== id) continue;
        const o = frameOf(sky.edge, id).origin;
        if (Math.hypot(at.x - o[0], at.y - o[1], at.z - o[2]) < config.links.find((l) => l.edge === sky.edge)!.unload) near.add(sky.there.def.id);
      }
    }
    for (const id of [...slots.keys()]) if (!near.has(id)) unload(id);
  };

  const sync = () => {
    const main = slots.get(current)!.ctx.camera;
    main.updateMatrixWorld();
    eye.matrixAutoUpdate = false;
    eye.matrixWorld.copy(main.matrixWorld);
    eye.matrix.copy(main.matrixWorld);
    for (const cam of [eye, ...[...slots.values()].filter((s) => s.def.id !== current).map((s) => s.ctx.camera)]) {
      cam.fov = main.fov;
      cam.aspect = main.aspect;
      cam.near = main.near;
      cam.far = main.far;
      cam.zoom = main.zoom;
      cam.updateProjectionMatrix();
    }
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    eye.children.forEach((c) => c.updateMatrixWorld(true));
    for (const s of slots.values()) s.ctx.overlay.visible = s.def.id === current;
  };

  const rect = (camera: PerspectiveCamera, points: readonly Vector3[], width: number, height: number) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of points) {
      point.copy(p).applyMatrix4(camera.matrixWorldInverse);
      if (point.z > -camera.near) return new Vector4(0, 0, width, height);
      point.applyMatrix4(camera.projectionMatrix);
      x0 = Math.min(x0, point.x);
      x1 = Math.max(x1, point.x);
      y0 = Math.min(y0, point.y);
      y1 = Math.max(y1, point.y);
    }
    const left = Math.max(0, Math.floor(((x0 + 1) / 2) * width) - 2);
    const bottom = Math.max(0, Math.floor(((y0 + 1) / 2) * height) - 2);
    const right = Math.min(width, Math.ceil(((x1 + 1) / 2) * width) + 2);
    const top = Math.min(height, Math.ceil(((y1 + 1) / 2) * height) + 2);
    return new Vector4(left, bottom, Math.max(0, right - left), Math.max(0, top - bottom));
  };

  const size = new Vector2();
  const corners = Array.from({ length: 8 }, () => new Vector3());
  const seen = (camera: PerspectiveCamera, panes: readonly Box3[]) => {
    projected.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projected);
    renderer.getDrawingBufferSize(size);
    let r: Vector4 | null = null;
    for (const b of panes) {
      if (!frustum.intersectsBox(b)) continue;
      corners.forEach((c, i) => c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
      const q = rect(camera, corners, size.x, size.y);
      if (!r) r = q;
      else {
        const x1 = Math.max(r.x + r.z, q.x + q.z);
        const y1 = Math.max(r.y + r.w, q.y + q.w);
        r.set(Math.min(r.x, q.x), Math.min(r.y, q.y), 0, 0);
        r.z = x1 - r.x;
        r.w = y1 - r.y;
      }
    }
    return r && r.z > 0 && r.w > 0 ? r : null;
  };

  const through = (here: Slot, portal: Portal) => {
    const there = slots.get(portal.to);
    if (!there?.ready || !there.place || portal.link.open?.() === false) return;
    const camera = here.ctx.camera;
    projected.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projected);
    if (!frustum.intersectsSphere(portal.bounds)) return;
    const t = performance.now();
    const m = between(portal.link.edge, portal.from, portal.to);
    const cam = there.ctx.camera;
    follow(cam, m, camera);
    const side = Math.sign(point.copy(camera.position).sub(portal.center).dot(portal.normal)) || 1;
    clip.setFromNormalAndCoplanarPoint(point.copy(portal.normal).multiplyScalar(-side), portal.center).applyMatrix4(m);
    const rt = view();
    const r = rect(camera, portal.rim, rt.width, rt.height);
    if (r.z === 0 || r.w === 0) return;
    cam.setViewOffset(rt.width, rt.height, r.x, rt.height - r.y - r.w, r.z, r.w);
    rt.viewport.set(0, 0, r.z, r.w);
    rt.scissor.set(0, 0, r.z, r.w);
    rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    const behind = skies(portal.to);
    renderer.setClearColor((behind[0]?.there ?? there).place!.clear, 1);
    renderer.clear();
    for (const sky of behind.reverse()) {
      const s = performance.now();
      const far = sky.there.ctx.camera;
      const n = sky.m;
      follow(far, n, cam);
      far.setViewOffset(rt.width, rt.height, r.x, rt.height - r.y - r.w, r.z, r.w);
      renderer.clippingPlanes = [farClip.copy(clip).applyMatrix4(n)];
      renderer.render(sky.there.place!.scene, far);
      far.clearViewOffset();
      const spent = performance.now() - s;
      sky.there.idleMs += spent;
      there.idleMs -= spent;
    }
    renderer.clippingPlanes = [clip];
    renderer.render(there.place.scene, cam);
    renderer.clippingPlanes = [];
    renderer.setRenderTarget(null);
    cam.clearViewOffset();
    const u = portal.mesh.material.uniforms;
    u.map.value = rt.texture;
    u.origin.value.set(r.x, r.y);
    u.size.value.set(rt.width, rt.height);
    portal.mesh.visible = true;
    renderer.render(portalScene, camera);
    portal.mesh.visible = false;
    there.idleMs += performance.now() - t;
  };


  const draw = () => {
    const here = slots.get(current)!;
    renderer.setRenderTarget(null);
    const behind = skies(current);
    renderer.setClearColor((behind[0]?.there ?? here).place!.clear, 1);
    renderer.clear();
    const order = behind.reverse().sort((a, b) => Number(b.clear) - Number(a.clear));
    const panes = order.length ? here.place!.windows?.() : null;
    windowed = !!panes;
    const r = panes ? seen(here.ctx.camera, panes) : null;
    order.forEach((sky, i) => {
      sky.there.calls = 0;
      if (panes && !r) return;
      const t = performance.now();
      const cam = sky.there.ctx.camera;
      follow(cam, sky.m, here.ctx.camera);
      if (sky.clear) {
        const k = sky.m.getMaxScaleOnAxis();
        cam.near = REALM.near / k;
        cam.far = REALM.far / k;
        cam.updateProjectionMatrix();
      }
      if (r) {
        cam.setViewOffset(size.x, size.y, r.x, size.y - r.y - r.w, r.z, r.w);
        const k = renderer.getPixelRatio();
        renderer.setViewport(r.x / k, r.y / k, r.z / k, r.w / k);
        renderer.setScissor(r.x / k, r.y / k, r.z / k, r.w / k);
        renderer.setScissorTest(true);
      }
      renderer.render(sky.there.place!.scene, cam);
      sky.there.calls = renderer.info.render.calls;
      if (r) {
        cam.clearViewOffset();
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, size.x / renderer.getPixelRatio(), size.y / renderer.getPixelRatio());
      }
      if (sky.clear && !order[i + 1]?.clear) renderer.clearDepth();
      sky.there.idleMs += performance.now() - t;
    });
    renderer.render(here.place!.scene, here.ctx.camera);
    here.calls = renderer.info.render.calls;
    for (const p of portals) if (p.from === current) through(here, p);
    renderer.clearDepth();
    renderer.render(overlay, eye);
  };

  const tick = (now: number) => {
    const begun = performance.now();
    raf = requestAnimationFrame(tick);
    const dt = last ? Math.min(slots.get(current)?.place?.longestFrame ?? 0.1, (now - last) / 1000) : 1 / 60;
    if (last) {
      const ms = now - last;
      frames.push(ms);
      if (frames.length > 600) frames.shift();
      if (performance.now() < crossingUntil) crossingWorst = Math.max(crossingWorst, ms);
      if (STATS) for (const st of busy) st.worstFrame = Math.max(st.worstFrame, ms);
    }
    last = now;
    frame++;
    const until = performance.now() + REALM.slice;
    if (STATS) {
      busy = [...slots.values()].flatMap((s) => (s.stream && (s.builder || s.warming) ? [s.stream] : []));
      for (const s of slots.values()) if (s.stream && (s.builder || s.warming)) s.stream.phaseFrames[s.phase]++;
      stepped = longest = 0;
    }
    for (const s of [...slots.values()].sort((a, b) => rank(a) - rank(b))) run(s, until);
    if (STATS) overrun = Math.max(overrun, stepped - longest);
    const here = slots.get(current);
    if (!here?.place) return;
    const cam = here.ctx.camera;
    cam.matrixAutoUpdate = true;
    cam.matrixWorldAutoUpdate = true;
    crossed = false;
    here.place.frame(dt);
    if (crossed) slots.get(current)!.place!.frame(0);
    for (const s of slots.values()) {
      if (s.def.id === current || !s.ready || !s.place) continue;
      const t = performance.now();
      s.place.idle(dt);
      s.idleMs += performance.now() - t;
    }
    sync();
    interact.update();
    carry.update(dt);
    for (const s of slots.values()) if (s.ready) s.place?.prerender?.();
    draw();
    slots.get(current)?.place?.after?.();
    if (firstRender) {
      firstRender = false;
      dissolve();
    }
    stream();
    const spent = performance.now() - begun;
    if (STATS)
      for (const st of busy) {
        st.frames++;
        st.worstWork = Math.max(st.worstWork, spent);
      }
    work.push(spent);
    if (work.length > 600) work.shift();
    if (performance.now() < crossingUntil) crossingWork = Math.max(crossingWork, spent);
  };

  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    for (const s of slots.values()) {
      s.ctx.camera.aspect = w / h;
      s.ctx.camera.updateProjectionMatrix();
    }
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  const start = () => {
    if (raf || document.hidden || !alive) return;
    last = 0;
    raf = requestAnimationFrame(tick);
  };
  const onVisibility = () => {
    for (const s of slots.values()) s.place?.pause?.(document.hidden);
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else start();
  };
  document.addEventListener("visibilitychange", onVisibility);

  const arrive = async (id: PlaceId, hud: unknown, handoff: Handoff | null) => {
    const prev = slots.get(current);
    if (slots.has(id)) unload(id);
    const fresh = make(defOf(id));
    fresh.hud = hud;
    const slot = await load(id, { handoff });
    if (!alive || slot.gone) return;
    while (slot.builder) {
      const r = slot.builder.next();
      if (r.done) finish(slot, r.value);
    }
    slot.ready = true;
    tell(slot, true);
    if (prev && prev !== slot && prev.place && !prev.gone) {
      prev.place.leave();
      activate(prev, false);
    }
    current = id;
    activate(slot, true);
    io.camera = slot.place!.aim ?? slot.ctx.camera;
    io.view = slot.ctx.camera;
    canvas.dataset.testid = `${id}-canvas`;
    firstRender = true;
    resize();
    slot.place!.enter({ kind: "cold" });
    start();
  };

  const stats = (): RealmStats => ({
    frame,
    current,
    loaded: [...slots.keys()],
    ready: [...slots.values()].filter((s) => s.ready).map((s) => s.def.id),
    crossings,
    slices: [...slices],
    idle: Object.fromEntries([...slots.values()].map((s) => [s.def.id, s.idleMs])),
    calls: Object.fromEntries([...slots.values()].map((s) => [s.def.id, s.calls])),
    frames: [...frames],
    work: [...work],
    crossingWorst,
    crossingWork,
    streams: STATS ? streams.map((st) => structuredClone(st)) : [],
    overrun,
    gpu: {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      programs: renderer.info.programs!.length,
      target: target ? target.width * target.height * 4 * (2 + 2 * target.samples) : 0,
    },
  });
  if (import.meta.env.DEV)
    window.__realm = {
      stats,
      reset: () => {
        slices.length = 0;
        frames.length = 0;
        work.length = 0;
        crossingWorst = 0;
        crossingWork = 0;
        streams.length = 0;
        overrun = 0;
        for (const s of slots.values()) s.idleMs = 0;
      },
    };

  const shutdown = () => {
    alive = false;
    cancelAnimationFrame(raf);
    raf = 0;
    observer.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    for (const id of [...slots.keys()]) unload(id);
    binding.dispose();
    touch.dispose();
    interact.dispose();
    carry.dispose();
    target?.dispose();
    for (const p of portals) {
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    disposeShared();
    renderer.dispose();
    renderer.forceContextLoss();
    host.remove();
    if (window.__realm?.stats === stats) delete window.__realm;
  };

  return {
    host,
    canvas,
    attach(id: PlaceId, nav: Navigator, hud: unknown, handoff: Handoff | null) {
      navigate = nav;
      attached.add(id);
      const slot = slots.get(id);
      if (slot) {
        slot.hud = hud;
        slot.place?.attach?.(hud);
      }
      if (current !== id || !slot?.place) void arrive(id, hud, handoff);
    },
    detach(id: PlaceId) {
      attached.delete(id);
      const slot = slots.get(id);
      if (slot) slot.hud = null;
      slot?.place?.attach?.(null);
    },
    on: (id: PlaceId) => current === id && !!slots.get(id)?.place,
    idle: () => attached.size === 0 && !config.places.some((p) => ROUTES[p.id] === location.pathname),
    shutdown,
  };
}

type Realm = ReturnType<typeof boot>;
let realm: Realm | null = null;

export const realmHost = () => realm?.host ?? null;
export const realmCanvas = () => realm?.canvas ?? null;
export const realmOn = (id: PlaceId) => !!realm?.on(id);

export function attachPlace(config: RealmConfig, id: PlaceId, navigate: Navigator, hud: unknown, handoff: Handoff | null) {
  realm ??= boot(config, id);
  realm.attach(id, navigate, hud, handoff);
}

export function detachPlace(id: PlaceId) {
  const r = realm;
  if (!r) return;
  r.detach(id);
  setTimeout(() => {
    if (realm !== r || !r.idle()) return;
    realm = null;
    r.shutdown();
  });
}
