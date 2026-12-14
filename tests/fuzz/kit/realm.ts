import "./canvas";
import { Group, PerspectiveCamera, Vector3 } from "three";
import { createInteract, type Target } from "../../../src/engine/interact";
import { Controls, Look, createTouchControls } from "../../../src/engine/look";
import { EDGES, ROUTES, frameOf, relative, type EdgeId, type Place as PlaceId } from "../../../src/engine/portals";
import { pocket } from "../../../src/pocket";
import { REALM, type Build, type Cold, type Place, type PlaceContext } from "../../../src/engine/realm";
import type { Handoff } from "../../../src/engine/handoff";
import { stub } from "./canvas";
import { building, playersOf } from "./capture";
import type { Probe, Snapshot } from "./driver";

export const W = 1280;
export const H = 800;

export interface Slot {
  id: PlaceId;
  ctx: PlaceContext;
  place: Place;
  targets: Target[];
  offs: (() => void)[];
}

export interface Crossing {
  from: PlaceId;
  to: PlaceId;
  edge: EdgeId;
  h: Handoff;
}

const renderer = new Proxy(
  {
    getPixelRatio: () => 1,
    domElement: Object.assign(document.createElement("canvas"), { width: W, height: H }),
    getSize: (out: { set(x: number, y: number): unknown }) => out.set(W, H),
    getDrawingBufferSize: (out: { set(x: number, y: number): unknown }) => out.set(W, H),
    capabilities: { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 1 },
    info: { programs: [], render: { calls: 0 }, memory: { geometries: 0, textures: 0 } },
  },
  {
    get(t, k) {
      return k in t ? (t as Record<PropertyKey, unknown>)[k] : stub;
    },
  },
);
Object.defineProperty(renderer.domElement, "clientWidth", { value: W });
Object.defineProperty(renderer.domElement, "clientHeight", { value: H });

export interface RealmOptions {
  builds: Partial<Record<PlaceId, Build>>;
  first: PlaceId;
  cold?: Cold;
  reduced?: boolean;
}

export function headlessRealm(o: RealmOptions) {
  const look = new Look();
  look.locked = true;
  const controls = new Controls();
  const host = document.createElement("div");
  const touch = createTouchControls(host, controls);
  const surface = document.createElement("div");
  surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON() {} }) as DOMRect;
  host.append(surface);
  document.body.append(host);
  let current: PlaceId = o.first;
  const slots = new Map<PlaceId, Slot>();
  const crossings: Crossing[] = [];
  const io = { root: host, surface, camera: new PerspectiveCamera(70, W / H, REALM.near, REALM.far), look, intercept: (s: "click" | "tap" | "key") => !!slots.get(current)?.place.intercept?.(s) };
  const interact = createInteract(io);
  const registered = new Map<string, Target>();
  const register = interact.register;
  interact.register = (t: Target) => {
    registered.set(t.id, t);
    const off = register(t);
    return () => {
      if (registered.get(t.id) === t) registered.delete(t.id);
      off();
    };
  };
  const live = new Map<Target, (() => void) | null>();

  const activate = (slot: Slot, on: boolean) => {
    for (const t of slot.targets) {
      const off = live.get(t);
      if (on && !off) live.set(t, interact.register(t));
      if (!on && off) {
        off();
        live.set(t, null);
      }
    }
  };

  const cross = (from: PlaceId, edge: EdgeId, pose: Parameters<PlaceContext["cross"]>[1], phase?: Handoff["phase"]) => {
    const e = EDGES[edge];
    const to = e.from === from ? e.to : e.from;
    const slot = slots.get(to);
    if (!slot) return false;
    const h: Handoff = { edge, ...relative(frameOf(edge, from), pose), ...(phase ? { phase } : {}) };
    const old = slots.get(from)!;
    old.place.leave();
    activate(old, false);
    current = to;
    pocket.enter(ROUTES[to].split("/")[1]);
    activate(slot, true);
    io.camera = (slot.place.aim ?? slot.ctx.camera) as PerspectiveCamera;
    slot.place.enter({ kind: "cross", h });
    crossings.push({ from, to, edge, h });
    crossed = true;
    return true;
  };

  const make = (id: PlaceId, build: Build, cold: Cold | null): Slot => {
    const camera = new PerspectiveCamera(70, W / H, REALM.near, REALM.far);
    const slot = { id, targets: [], offs: [] } as unknown as Slot;
    const mine = () => current === id && !!slot.place;
    slot.ctx = {
      id,
      renderer: renderer as never,
      camera,
      overlay: new Group(),
      look,
      controls,
      touch,
      interact,
      reduced: !!o.reduced,
      register: (t) => {
        slot.targets.push(t);
        live.set(t, mine() ? interact.register(t) : null);
        return () => {
          live.get(t)?.();
          live.delete(t);
          slot.targets.splice(slot.targets.indexOf(t), 1);
        };
      },
      own: (fn) => void slot.offs.push(fn),
      current: mine,
      windowed: () => false,
      ready: (p) => slots.has(p),
      cross: (edge, pose, phase) => cross(id, edge, pose, phase),
      listen: (type, fn) => {
        const gated = (e: Event) => mine() && (fn as (e: Event) => void)(e);
        window.addEventListener(type, gated);
        slot.offs.push(() => window.removeEventListener(type, gated));
      },
      suspend: () => {},
    };
    building(id);
    const gen = build(slot.ctx, cold);
    let r = gen.next();
    while (!r.done) r = gen.next();
    slot.place = r.value;
    building("");
    slots.set(id, slot);
    return slot;
  };

  const order = [o.first, ...(Object.keys(o.builds) as PlaceId[]).filter((p) => p !== o.first)];
  for (const id of order.reverse()) make(id, o.builds[id]!, id === o.first ? (o.cold ?? { handoff: null }) : null);
  const firstSlot = slots.get(o.first)!;
  pocket.enter(ROUTES[o.first].split("/")[1]);
  activate(firstSlot, true);
  io.camera = (firstSlot.place.aim ?? firstSlot.ctx.camera) as PerspectiveCamera;
  firstSlot.place.enter({ kind: "cold" });
  const huds = new Map<PlaceId, HTMLElement>();
  const pushed = new Map<PlaceId, Record<string, unknown>>();
  const handoffs: { route: string; h: unknown }[] = [];
  for (const s of slots.values()) {
    const root = document.createElement("div");
    huds.set(s.id, root);
    const state: Record<string, unknown> = {};
    pushed.set(s.id, state);
    const merge = (patch: Record<string, unknown>) => void Object.assign(state, patch);
    const hud = new Proxy({ root, handoff: (route: string, h: unknown) => handoffs.push({ route, h }), leave: (route: string, h: unknown) => handoffs.push({ route, h }), hud: merge, state: merge } as Record<string, unknown>, {
      get: (t, k) => (typeof k === "string" && k in t ? t[k] : () => {}),
    });
    s.place.attach?.(hud);
  }

  let crossed = false;
  const tick = (dt: number, pick = true) => {
    const here = slots.get(current)!;
    crossed = false;
    here.place.frame(dt);
    if (crossed) slots.get(current)!.place.frame(0);
    for (const s of slots.values()) if (s.id !== current) s.place.idle(dt);
    slots.get(current)!.place.after?.();
    const cam = slots.get(current)!.ctx.camera;
    if (!pick) return;
    cam.updateMatrixWorld();
    interact.update();
  };

  const dispose = () => {
    interact.dispose();
    touch.dispose();
    for (const s of slots.values()) {
      s.place.dispose();
      for (const off of s.offs) off();
    }
    host.remove();
  };

  return {
    look,
    controls,
    interact,
    registered,
    slots,
    crossings,
    handoffs,
    status: (id: PlaceId = current) => ({ ...huds.get(id)!.dataset, ...pushed.get(id) }) as Record<string, string>,
    tick,
    dispose,
    get current() {
      return current;
    },
    get slot() {
      return slots.get(current)!;
    },
    surface,
    eye: () => slots.get(current)!.ctx.camera.getWorldPosition(new Vector3()),
  };
}

export function mouse(surface: HTMLElement, kind: "down" | "up" | "move", dx = 0, dy = 0) {
  const e = new PointerEvent(kind === "down" ? "pointerdown" : kind === "up" ? "pointerup" : "pointermove", { button: 0, pointerId: 1, pointerType: "mouse", bubbles: true, clientX: W / 2, clientY: H / 2 });
  Object.defineProperty(e, "movementX", { value: dx });
  Object.defineProperty(e, "movementY", { value: dy });
  if (kind === "down") surface.dispatchEvent(e);
  else window.dispatchEvent(e);
}

export type HeadlessRealm = ReturnType<typeof headlessRealm>;

export function realmProbe(r: HeadlessRealm, actions: Record<string, (r: HeadlessRealm) => void> = {}): Probe & { realm: HeadlessRealm } {
  return {
    realm: r,
    tick: (dt, pick) => r.tick(dt, pick),
    key: (code, down) => {
      r.controls.press(code, down);
      window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, key: code.replace(/^Key/, "").toLowerCase() }));
    },
    look: (dx, dy) => r.look.move(dx, dy),
    use: () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e" })),
    act: (name) => actions[name]?.(r),
    state: (): Snapshot | null => {
      const p = playersOf(r.current)[0];
      if (!p) return null;
      return { place: r.current, world: p.world, body: p.body, legs: p.legs, feet: r.slot.place.feet() };
    },
    done: () => r.handoffs.length > 0,
    aim: (yaw, pitch) => r.look.set(yaw, pitch),
    view: () => ({ yaw: r.look.yaw, pitch: r.look.pitch }),
    targets: () => [...r.registered.values()],
    hovered: () => r.interact.hovered,
    status: () => r.status(),
    mouse: (kind, dx = 0, dy = 0) => mouse(r.surface, kind, dx, dy),
    dispose: () => r.dispose(),
  };
}
