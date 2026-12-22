import { Box3, Plane, Raycaster, Vector2, Vector3, type BufferGeometry, type Camera, type Intersection, type Material, type Object3D, type Ray } from "three";
import { handUse, inHand } from "../hand";
import { LOOK, createCrosshair, onJump, onStick, takeTouch, typing, type Look } from "../look";
import { REACH } from "../reach";
import { SLOP, tapper, type Tapper } from "./tap";

type Text = string | (() => string);

export type Motion = { kind: "turn"; axis: Vector3; center: Vector3; arm?: number } | { kind: "slide"; axis: Vector3 };

export interface Grip {
  motion: Motion;
  move(amount: number): number | void;
  start?(point: Vector3): void;
  end?(tap: boolean): void;
}

export interface Target {
  id: string;
  object: Object3D;
  label?: Text;
  act?: () => void;
  grip?: Grip;
  enabled?: () => boolean;
  within?: () => boolean;
  thin?: boolean;
  assist?: number;
  nameUnder?: boolean;
}

export interface InteractOptions {
  root: HTMLElement;
  surface: HTMLElement;
  camera: Camera;
  view?: Camera;
  look: Look;
  intercept?: (source: Source) => boolean;
  quietCapture?: () => boolean;
  sight?: (ray: Ray) => number;
  offer?: () => Offer | null;
}

export interface Offer {
  id: string;
  screen: Vector2;
}

export type Source = "click" | "tap" | "key";

const read = (t: Text) => (typeof t === "string" ? t : t());
const NAME = "absolute left-0 top-0 whitespace-nowrap rounded-full bg-night text-starlight font-display font-semibold text-base px-3 py-1 ring-2 ring-starlight/60 shadow-lg shadow-black/60 pointer-events-none transition-opacity duration-150";
const KEY = `${NAME} opacity-0 focus-visible:opacity-100 outline-none ring-gold focus-visible:ring-2`;
const STEEP = 0.35;
const EDGE_ON = { from: 0.02, to: 0.15 };
const CIRCLE = { stride: 0.05, still: 0.004, reverse: 1.2, blend: 0.6 };
const THIN_PICK = 0.05;

const NAME_ROOM = 44;

const isThin = (object: Object3D) => {
  const o = object as Object3D & { isLine?: boolean; isPoints?: boolean; isSprite?: boolean };
  return !!(o.isLine || o.isPoints || o.isSprite);
};

const seen = (object: Object3D) => {
  for (let node: Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
};

const opaque = (m: Material) => !m.transparent && m.depthWrite && m.visible;

const solid = (object: Object3D) => {
  if (isThin(object)) return false;
  const m = (object as Object3D & { material?: Material | Material[] }).material;
  return !!m && (Array.isArray(m) ? m.some(opaque) : opaque(m));
};

const top = (object: Object3D) => {
  let node = object;
  while (node.parent) node = node.parent;
  return node;
};

export function createInteract(o: InteractOptions) {
  const targets = new Map<string, Target>();
  const ray = new Raycaster();
  ray.params.Line.threshold = THIN_PICK;
  ray.params.Points.threshold = THIN_PICK;
  const ndc = new Vector2();
  const before = new Vector2();
  let hovered: Target | null = null;
  let point: Vector3 | null = null;
  let assisted = false;

  const layer = document.createElement("div");
  layer.className = "absolute inset-0 pointer-events-none overflow-hidden";
  layer.dataset.testid = "interact";
  const name = document.createElement("div");
  name.className = NAME;
  name.style.opacity = "0";
  name.dataset.testid = "interact-label";
  const list = document.createElement("div");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Things you can reach");
  const key = document.createElement("button");
  key.type = "button";
  key.tabIndex = 0;
  key.className = KEY;
  key.dataset.testid = "interact-key";
  let keyed: Target | null = null;
  key.addEventListener("click", () => {
    if (!keyed || pick()?.target !== keyed) return;
    hovered = keyed;
    act("key");
  });
  const crosshair = createCrosshair(layer);
  layer.append(name, list);
  o.root.append(layer);

  const enabled = (t: Target) => t.enabled?.() ?? true;
  const offered = (t: Target) => enabled(t) && (t.within?.() ?? true);

  const toNdc = (x: number, y: number, out: Vector2) => {
    const r = o.surface.getBoundingClientRect();
    return out.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
  };

  const carried = (object: Object3D) => {
    for (let node: Object3D | null = object; node; node = node.parent) if (node === o.camera) return true;
    return false;
  };

  const pick = () => {
    const centered = o.look.centered;
    if (o.look.paused || (!centered && o.look.input === "mouse" && !o.look.hovering)) return null;
    return pickAt(ndc.set(centered ? 0 : o.look.aim.x, centered ? 0 : o.look.aim.y));
  };

  let near: Vector2 | null = null;
  const bumped = (): { target: Target; point: Vector3; assisted?: boolean } | null => {
    near = null;
    if (o.look.input !== "touch" || o.look.centered) return null;
    const offer = o.offer?.();
    const t = offer ? targets.get(offer.id) : undefined;
    if (!offer || !t || !offered(t)) return null;
    near = offer.screen;
    return { target: t, point: t.object.getWorldPosition(new Vector3()) };
  };

  const sight = new Raycaster();
  const centre = new Vector3();
  const pickAt = (at: Vector2, assist = true): { target: Target; point: Vector3; assisted?: boolean } | null => {
    ray.setFromCamera(at, o.camera);
    const depth = o.sight?.(ray.ray) ?? 0;
    if (at.x === 0 && at.y === 0) ray.ray.origin.addScaledVector(ray.ray.direction, depth);
    ray.far = at.x === 0 && at.y === 0 ? REACH : REACH + depth;
    const live = [...targets.values()].filter(offered);
    const owner = (hit: Intersection) => {
      let node: Object3D | null = hit.object;
      while (node && !live.some((t) => t.object === node)) node = node.parent;
      return live.find((x) => x.object === node);
    };
    const roots = [...new Set([...targets.values()].map((t) => top(t.object)))];
    let direct: { target: Target; point: Vector3; at: number } | null = null;
    for (const hit of ray.intersectObjects(roots, true)) {
      if (!seen(hit.object) || inHand(hit.object)) continue;
      const t = owner(hit);
      if (t && (!isThin(hit.object) || t.thin)) {
        direct = { target: t, point: hit.point.clone(), at: hit.distance };
        break;
      }
      if (solid(hit.object) && !carried(hit.object)) break;
    }
    if (!assist || direct?.target.assist) return direct && { target: direct.target, point: direct.point };
    let best: { target: Target; point: Vector3; assisted: boolean } | null = null;
    let score = Infinity;
    for (const t of live) {
      if (!t.assist || !seen(t.object)) continue;
      t.object.getWorldPosition(centre);
      const along = dir.copy(centre).sub(ray.ray.origin).dot(ray.ray.direction);
      if (along <= 0 || along > ray.far + t.assist || (direct && direct.at < along - t.assist)) continue;
      const off = ray.ray.distanceToPoint(centre) / t.assist;
      if (off > 1 || off >= score) continue;
      sight.set(ray.ray.origin, dir.copy(centre).sub(ray.ray.origin).normalize());
      sight.far = ray.ray.origin.distanceTo(centre);
      sight.camera = o.camera;
      const block = sight.intersectObjects(roots, true).find((h) => seen(h.object) && !inHand(h.object) && !carried(h.object) && (owner(h) === t || solid(h.object)));
      if (block && owner(block) !== t) continue;
      best = { target: t, point: centre.clone(), assisted: true };
      score = off;
    }
    return best ?? (direct && { target: direct.target, point: direct.point });
  };

  interface Held {
    grip: Grip;
    at: Vector3;
    reach: number;
    pointer: number;
    touch: boolean;
    last: Vector2;
    path: Vector3;
    swept: number;
    bent: number;
    given: number;
    tap: Tapper;
    x: number;
    y: number;
  }
  let held: Held | null = null;
  const plane = new Plane();
  const dir = new Vector3();
  const arm = new Vector3();
  const axis = new Vector3();
  const toward = new Vector3();
  const normal = new Vector3();
  const side = new Vector3();
  const hit = new Vector3();
  const start = new Vector3();
  const eye = new Vector3();
  const facing = new Vector3();
  const was = new Vector3();
  const screen = new Vector3();

  const project = (p: Vector3, out: Vector2) => {
    screen.copy(p).project(o.camera);
    return out.set(screen.x, screen.y);
  };

  const tangent = (at: Vector3, d: Vector3) => {
    const view = ray.ray.direction;
    normal.copy(view).addScaledVector(d, -view.dot(d));
    if (normal.length() < STEEP) normal.crossVectors(d, side.setFromMatrixColumn(o.camera.matrixWorld, 0));
    if (normal.lengthSq() < 1e-8) return null;
    plane.setFromNormalAndCoplanarPoint(normal.normalize(), at);
    return ray.ray.intersectPlane(plane, hit) ? hit.sub(at).dot(d) : null;
  };

  const around = (at: Vector3, m: Extract<Motion, { kind: "turn" }>) => {
    plane.setFromNormalAndCoplanarPoint(axis, at);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    toward.copy(hit).sub(m.center);
    toward.addScaledVector(axis, -toward.dot(axis));
    if (toward.lengthSq() < 1e-8) return null;
    return Math.atan2(dir.crossVectors(arm, toward).dot(axis), arm.dot(toward));
  };

  const ramp = (x: number) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
  };

  const hand = (h: Held) => h.swept + ramp(0.5 + (Math.abs(h.bent) - Math.abs(h.swept)) / CIRCLE.blend) * (h.bent - h.swept);

  const crank = (h: Held, m: Extract<Motion, { kind: "turn" }>, from: Vector2, to: Vector2, radius: number, lever: number) => {
    plane.setFromNormalAndCoplanarPoint(axis, m.center);
    ray.setFromCamera(from, o.camera);
    if (!ray.ray.intersectPlane(plane, start)) return null;
    ray.setFromCamera(to, o.camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    toward.copy(hit).sub(start);
    const push = toward.dot(dir.crossVectors(axis, arm).divideScalar(radius)) / Math.max(radius, lever);
    was.copy(h.path);
    h.path.multiplyScalar(Math.exp(-toward.length() / CIRCLE.stride)).add(toward);
    const swung = was.length() > CIRCLE.still && h.path.length() > CIRCLE.still ? Math.atan2(dir.crossVectors(was, h.path).dot(axis), was.dot(h.path)) : 0;
    const bend = Math.abs(swung) < CIRCLE.reverse ? swung : 0;
    start.sub(m.center).addScaledVector(axis, -start.dot(axis));
    toward.copy(hit).sub(m.center).addScaledVector(axis, -toward.dot(axis));
    const sweep = Math.atan2(side.crossVectors(start, toward).dot(axis), start.dot(toward));
    const clear = ramp((4 * Math.min(start.length(), toward.length())) / lever - 1);
    h.swept += clear * sweep + (1 - clear) * push;
    h.bent += bend;
    const total = hand(h);
    const step = total - h.given;
    h.given = total;
    return step;
  };

  const rolled = (at: Vector3, from: Vector2, to: Vector2, radius: number) => {
    plane.setFromNormalAndCoplanarPoint(facing, at);
    ray.setFromCamera(from, o.camera);
    const a = ray.ray.intersectPlane(plane, start);
    ray.setFromCamera(to, o.camera);
    if (!a || !ray.ray.intersectPlane(plane, hit)) return null;
    return -hit.sub(start).dot(dir.crossVectors(axis, facing).normalize()) / radius;
  };

  const turn = (h: Held, m: Extract<Motion, { kind: "turn" }>, from: Vector2, to: Vector2) => {
    const at = h.at;
    axis.copy(m.axis).normalize();
    arm.copy(at).sub(m.center);
    arm.addScaledVector(axis, -arm.dot(axis));
    const radius = arm.length();
    if (radius < 1e-4) return null;
    facing.copy(at).sub(o.camera.getWorldPosition(eye)).normalize();
    const t = Math.min(1, Math.max(0, (Math.abs(facing.dot(axis)) - EDGE_ON.from) / (EDGE_ON.to - EDGE_ON.from)));
    const face = t * t * (3 - 2 * t);
    const edge = face < 1 ? rolled(at, from, to, radius) : 0;
    ray.setFromCamera(to, o.camera);
    const exact = face <= 0 ? 0 : m.arm ? crank(h, m, from, to, radius, m.arm) : around(at, m);
    return edge === null || exact === null ? null : face * exact + (1 - face) * edge;
  };

  const pull = (from: Vector2, to: Vector2) => {
    const h = held;
    if (!h) return false;
    const m = h.grip.motion;
    ray.setFromCamera(to, o.camera);
    const amount = m.kind === "turn" ? turn(h, m, from, to) : tangent(h.at, dir.copy(m.axis).normalize());
    if (amount === null) return false;
    const moved = h.grip.move(amount);
    if (held !== h) return false;
    const applied = typeof moved === "number" ? moved : amount;
    if (m.kind === "turn") h.at.sub(m.center).applyAxisAngle(axis, applied).add(m.center);
    else h.at.addScaledVector(dir, applied);
    const slip = applied - amount;
    if (m.kind === "turn" && m.arm && slip) {
      h.swept += slip;
      h.bent += slip;
      h.given = hand(h);
    }
    return Math.abs(slip) > 1e-9;
  };

  const outward = (at: Vector3, m: Extract<Motion, { kind: "turn" }>, lever: number) => {
    axis.copy(m.axis).normalize();
    arm.copy(at).sub(m.center);
    arm.addScaledVector(axis, -arm.dot(axis));
    const radius = arm.length();
    if (radius >= lever) return at;
    o.camera.getWorldDirection(facing).add(side.setFromMatrixColumn(o.camera.matrixWorld, 1));
    facing.addScaledVector(axis, -facing.dot(axis));
    arm.addScaledVector(facing.normalize(), lever - radius);
    return at.copy(m.center).add(arm.setLength(lever));
  };

  const begin = (t: Target, at: Vector3, e: PointerEvent) => {
    const m = t.grip!.motion;
    const last = project(at, new Vector2());
    if (m.kind === "turn" && m.arm) outward(at, m, m.arm);
    const touch = e.pointerType === "touch";
    const tap = tapper(touch ? SLOP.touch : SLOP.mouse);
    tap.start(e);
    held = { grip: t.grip!, at, reach: REACH + 0.5, pointer: e.pointerId, touch, last, path: new Vector3(), swept: 0, bent: 0, given: 0, tap, x: e.clientX, y: e.clientY };
    o.look.enabled = false;
    t.grip!.start?.(at.clone());
  };
  const letGo = (tap = false) => {
    if (!held) return;
    const g = held.grip;
    if (held.touch) o.look.touchAim(0.5, 0.5);
    held = null;
    o.look.enabled = true;
    g.end?.(tap);
  };
  const drop = () => letGo();

  const act = (source: Source) => {
    if (handUse(!!hovered) || o.intercept?.(source)) return true;
    if (!hovered?.act) return false;
    hovered.act();
    return true;
  };

  const finger = new Vector2();
  const offTake = takeTouch((x, y) => {
    if (o.look.paused || held) return false;
    toNdc(x, y, finger);
    return Math.abs(finger.x) <= 1 && Math.abs(finger.y) <= 1 && !!pickAt(finger, false);
  });
  const offJump = onJump(drop);

  const tap = { id: -1, x: 0, y: 0, test: tapper(SLOP.touch) };
  const press: { id: number; target: Target | null; free: boolean } = { id: -1, target: null, free: false };
  const captured = () => o.look.locked || !!document.pointerLockElement;
  const onDown = (e: PointerEvent) => {
    if (o.look.paused) return;
    if (e.pointerType === "touch") {
      if (onStick(e.pointerId) || tap.id >= 0) return;
      const r = o.surface.getBoundingClientRect();
      o.look.touchAim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      const found = pick() ?? bumped();
      hovered = found?.target ?? null;
      point = found?.point ?? null;
      if (held) return;
      if (found?.target.grip) {
        e.stopPropagation();
        begin(found.target, found.point, e);
        return;
      }
      Object.assign(tap, { id: e.pointerId, x: e.clientX, y: e.clientY });
      tap.test.start(e);
      return;
    }
    if (e.button !== 0 || held) return;
    const found = pick();
    hovered = found?.target ?? null;
    point = found?.point ?? null;
    if (!hovered?.grip || !point) return Object.assign(press, { id: e.pointerId, target: hovered, free: !captured() });
    if (!handUse(true) && !o.intercept?.("click")) begin(hovered, point.clone(), e);
  };
  const onMove = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.pointer) return;
    if (e.pointerType === "mouse" && (o.look.locked || o.look.locking || document.pointerLockElement)) {
      if (Math.abs(e.movementX) > LOOK.spike || Math.abs(e.movementY) > LOOK.spike) return;
      held.tap.move(Math.hypot(e.movementX, e.movementY));
      const r = o.surface.getBoundingClientRect();
      ndc.copy(held.last);
      ndc.x += (e.movementX * 2) / r.width;
      ndc.y -= (e.movementY * 2) / r.height;
      const from = before.copy(held.last);
      held.last.copy(ndc);
      if (pull(from, ndc) && held) project(held.at, held.last);
      return;
    }
    held.tap.move(Math.hypot(e.clientX - held.x, e.clientY - held.y));
    held.x = e.clientX;
    held.y = e.clientY;
    toNdc(e.clientX, e.clientY, ndc);
    const from = before.copy(held.last);
    held.last.copy(ndc);
    pull(from, ndc);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId === press.id) {
      press.id = -1;
      const found = pick();
      if (o.look.paused || (press.free && o.quietCapture?.() && (captured() || o.look.locking))) return;
      hovered = press.target;
      if ((found?.target ?? null) === press.target) {
        if (found) point = found.point;
        act("click");
      } else if (!handUse(!!press.target)) o.intercept?.("click");
    }
    const finger = e.pointerType === "touch" && (e.pointerId === tap.id || e.pointerId === held?.pointer);
    const up = e.type === "pointerup";
    if (held && e.pointerId === held.pointer) letGo(up && held.tap.tapped(e));
    else if (e.pointerId === tap.id) {
      tap.id = -1;
      tap.test.move(Math.hypot(e.clientX - tap.x, e.clientY - tap.y));
      if (up && tap.test.tapped(e)) act("tap");
    }
    if (finger) o.look.touchAim(0.5, 0.5);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!o.look.locked || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || (e.target instanceof Element && e.target.closest("[role=dialog]"))) return;
    if ((e.code === "KeyE" || e.code === "Enter") && document.activeElement !== key) {
      if (e.repeat || held) return;
      if (hovered?.act ? act("key") : handUse(false)) e.preventDefault();
      return;
    }
    if (e.key !== "Tab" || !key.isConnected || document.activeElement === key) return;
    e.preventDefault();
    key.focus();
  };

  o.surface.addEventListener("pointerdown", onDown);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("blur", drop);

  const placeName = (x: number, y: number, gap = 18, above = false) => {
    const w = o.surface.clientWidth;
    const h = o.surface.clientHeight;
    name.style.transform = key.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h + (above ? -gap : gap)}px) translate(-50%, ${above ? "-100%" : "0"})`;
  };

  const bounds = new Box3();
  const part = new Box3();
  const corner = new Vector3();
  const under = (object: Object3D, at: Vector3) => {
    const view = o.view ?? o.camera;
    bounds.makeEmpty();
    object.traverse((node) => {
      const g = (node as Object3D & { geometry?: BufferGeometry }).geometry;
      if (!g || !seen(node) || !solid(node)) return;
      if (!g.boundingBox) g.computeBoundingBox();
      bounds.union(part.copy(g.boundingBox!).applyMatrix4(node.matrixWorld));
    });
    if (bounds.isEmpty()) bounds.set(at, at);
    let left = Infinity;
    let right = -Infinity;
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).project(view);
      left = Math.min(left, corner.x);
      right = Math.max(right, corner.x);
      low = Math.min(low, corner.y);
      high = Math.max(high, corner.y);
    }
    const x = Math.min(0.9, Math.max(-0.9, (left + right) / 2));
    const room = (NAME_ROOM * 2) / o.surface.clientHeight;
    if (low < -1 + room && high < 1 - room) placeName(x, high, 6, true);
    else placeName(x, Math.max(-0.9, low), 6);
  };

  return {
    get hovered() {
      return hovered;
    },
    get point() {
      return point;
    },
    get gripping() {
      return !!held;
    },
    register(t: Target) {
      targets.set(t.id, t);
      return () => {
        targets.delete(t.id);
        if (hovered?.id === t.id) hovered = null;
      };
    },
    update() {
      if (held && (o.look.paused || o.camera.getWorldPosition(hit).distanceTo(held.at) > held.reach)) letGo();
      if (!held) {
        near = null;
        const found = pick() ?? bumped();
        hovered = found?.target ?? null;
        point = found?.point ?? null;
        assisted = !!found?.assisted;
      } else near = null;
      layer.dataset.hover = hovered?.id ?? "";
      layer.dataset.grip = held ? "1" : "";
      const touch = o.look.input === "touch" && !o.look.centered;
      if (held || touch) {
        if (held) project(held.at, ndc);
        else if (near) ndc.copy(near);
        else ndc.set(o.look.aim.x, o.look.aim.y);
        const r = o.surface.getBoundingClientRect();
        crosshair.el.style.translate = `${(ndc.x * r.width) / 2}px ${(-ndc.y * r.height) / 2}px`;
      } else crosshair.el.style.translate = "";
      crosshair.set(!o.look.paused && (o.look.centered || !!held || touch), held ? "held" : hovered?.grip ? "grab" : hovered ? "hot" : "");
      const label = !held && hovered?.label ? read(hovered.label) : "";
      keyed = label && hovered?.act ? hovered : null;
      if (keyed && !key.isConnected) list.append(key);
      else if (!keyed && key.isConnected) key.remove();
      name.style.opacity = label && document.activeElement !== key ? "1" : "0";
      if (label) {
        if (name.textContent !== label) name.textContent = label;
        if (keyed && key.textContent !== label) key.textContent = label;
        if ((assisted || hovered?.nameUnder) && hovered && point) under(hovered.object, point);
        else if (o.look.centered) placeName(0, 0);
        else if (near) placeName(ndc.x, ndc.y);
        else placeName(o.look.aim.x, o.look.aim.y);
      }
    },
    act,
    release: drop,
    dispose() {
      o.surface.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("blur", drop);
      offTake();
      offJump();
      drop();
      layer.remove();
      targets.clear();
    },
  };
}

export type Interact = ReturnType<typeof createInteract>;
