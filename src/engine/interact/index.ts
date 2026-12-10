import { Box3, Plane, Raycaster, Vector2, Vector3, type Camera, type Intersection, type Object3D } from "three";
import { handUse } from "../hand";
import { LOOK, createCrosshair, type Look } from "../look";

type Text = string | (() => string);

export type Motion = { kind: "turn"; axis: Vector3; center: Vector3 } | { kind: "slide"; axis: Vector3 };

export interface Grip {
  motion: Motion;
  move(amount: number): number | void;
  start?(point: Vector3): void;
  end?(): void;
}

export interface Target {
  id: string;
  object: Object3D;
  label?: Text;
  act?: () => void;
  grip?: Grip;
  reach?: number;
  enabled?: () => boolean;
  thin?: boolean;
}

export interface InteractOptions {
  root: HTMLElement;
  surface: HTMLElement;
  camera: Camera;
  look: Look;
  reach?: number;
  intercept?: (source: Source) => boolean;
  occluders?: Object3D[];
}

export type Source = "click" | "tap" | "key";

const read = (t: Text) => (typeof t === "string" ? t : t());
const NAME = "absolute left-0 top-0 whitespace-nowrap rounded-full bg-night/70 text-starlight font-display text-sm px-2.5 py-0.5 pointer-events-none transition-opacity duration-150";
const STEEP = 0.35;
const EDGE_ON = 0.1;
const THIN_PICK = 0.05;

const isThin = (object: Object3D) => {
  const o = object as Object3D & { isLine?: boolean; isPoints?: boolean; isSprite?: boolean };
  return !!(o.isLine || o.isPoints || o.isSprite);
};

export function createInteract(o: InteractOptions) {
  const targets = new Map<string, Target>();
  const ray = new Raycaster();
  ray.params.Line.threshold = THIN_PICK;
  ray.params.Points.threshold = THIN_PICK;
  const ndc = new Vector2();
  const reach = o.reach ?? 2.5;
  let hovered: Target | null = null;
  let point: Vector3 | null = null;
  let focused: string | null = null;

  const layer = document.createElement("div");
  layer.className = "absolute inset-0 pointer-events-none overflow-hidden";
  layer.dataset.testid = "interact";
  const name = document.createElement("div");
  name.className = NAME;
  name.style.opacity = "0";
  name.dataset.testid = "interact-label";
  const list = document.createElement("div");
  list.className = "sr-only";
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Things you can reach");
  const crosshair = createCrosshair(layer);
  layer.append(name);
  o.root.append(layer, list);
  const buttons = new Map<string, HTMLButtonElement>();

  const enabled = (t: Target) => t.enabled?.() ?? true;

  const toNdc = (x: number, y: number, out: Vector2) => {
    const r = o.surface.getBoundingClientRect();
    return out.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
  };

  const pick = (): { target: Target; point: Vector3 } | null => {
    if (focused) {
      const t = targets.get(focused);
      return t ? { target: t, point: t.object.getWorldPosition(new Vector3()) } : null;
    }
    const centered = o.look.centered;
    if (!centered && o.look.input === "mouse" && !o.look.hovering) return null;
    ndc.set(centered ? 0 : o.look.aim.x, centered ? 0 : o.look.aim.y);
    ray.setFromCamera(ndc, o.camera);
    const live = [...targets.values()].filter(enabled);
    const owner = (hit: Intersection) => {
      let node: Object3D | null = hit.object;
      while (node && !live.some((t) => t.object === node)) node = node.parent;
      return live.find((x) => x.object === node);
    };
    for (const hit of ray.intersectObjects([...live.map((t) => t.object), ...(o.occluders ?? [])], true)) {
      const t = owner(hit);
      if (isThin(hit.object) && !t?.thin) continue;
      return t && hit.distance <= (t.reach ?? reach) ? { target: t, point: hit.point.clone() } : null;
    }
    return null;
  };

  const box = new Box3();
  const eye = new Vector3();
  const reachable = (t: Target) => enabled(t) && box.setFromObject(t.object).distanceToPoint(o.camera.getWorldPosition(eye)) <= (t.reach ?? reach);

  interface Held {
    grip: Grip;
    at: Vector3;
    reach: number;
    pointer: number;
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

  const turn = (at: Vector3, m: Extract<Motion, { kind: "turn" }>) => {
    axis.copy(m.axis).normalize();
    arm.copy(at).sub(m.center);
    arm.addScaledVector(axis, -arm.dot(axis));
    const radius = arm.length();
    if (radius < 1e-4) return null;
    if (Math.abs(ray.ray.direction.dot(axis)) < EDGE_ON) {
      const along = tangent(at, dir.crossVectors(axis, arm).normalize());
      return along === null ? null : along / radius;
    }
    plane.setFromNormalAndCoplanarPoint(axis, at);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    toward.copy(hit).sub(m.center);
    toward.addScaledVector(axis, -toward.dot(axis));
    if (toward.lengthSq() < 1e-8) return null;
    return Math.atan2(dir.crossVectors(arm, toward).dot(axis), arm.dot(toward));
  };

  const pull = (to: Vector2) => {
    const h = held;
    if (!h) return;
    const m = h.grip.motion;
    ray.setFromCamera(to, o.camera);
    const amount = m.kind === "turn" ? turn(h.at, m) : tangent(h.at, dir.copy(m.axis).normalize());
    if (amount === null) return;
    const moved = h.grip.move(amount);
    if (held !== h) return;
    const applied = typeof moved === "number" ? moved : amount;
    if (m.kind === "turn") h.at.sub(m.center).applyAxisAngle(axis, applied).add(m.center);
    else h.at.addScaledVector(dir, applied);
  };

  const begin = (t: Target, at: Vector3, pointer: number) => {
    held = { grip: t.grip!, at, reach: (t.reach ?? reach) + 0.5, pointer };
    o.look.enabled = false;
    t.grip!.start?.(at.clone());
  };
  const letGo = () => {
    if (!held) return;
    const g = held.grip;
    held = null;
    o.look.enabled = true;
    g.end?.();
  };

  const act = (source: Source) => {
    if (handUse(!!hovered) || o.intercept?.(source)) return true;
    if (!hovered?.act) return false;
    hovered.act();
    return true;
  };

  const tap = { id: -1, at: 0, x: 0, y: 0 };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      const r = o.surface.getBoundingClientRect();
      o.look.touchAim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      const found = pick();
      hovered = found?.target ?? null;
      point = found?.point ?? null;
      if (held) return;
      if (found?.target.grip) {
        e.stopPropagation();
        begin(found.target, found.point, e.pointerId);
        return;
      }
      Object.assign(tap, { id: e.pointerId, at: e.timeStamp, x: e.clientX, y: e.clientY });
      return;
    }
    if (e.button !== 0 || held) return;
    if (handUse(!!hovered) || o.intercept?.("click")) return;
    if (hovered?.grip && point) begin(hovered, point.clone(), e.pointerId);
    else hovered?.act?.();
  };
  const onMove = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.pointer) return;
    if (e.pointerType === "mouse" && o.look.locked) {
      if (Math.abs(e.movementX) > LOOK.spike || Math.abs(e.movementY) > LOOK.spike) return;
      const r = o.surface.getBoundingClientRect();
      project(held.at, ndc);
      ndc.x += (e.movementX * 2) / r.width;
      ndc.y -= (e.movementY * 2) / r.height;
    } else toNdc(e.clientX, e.clientY, ndc);
    pull(ndc);
  };
  const onUp = (e: PointerEvent) => {
    if (held && e.pointerId === held.pointer) letGo();
    else if (e.pointerId === tap.id) {
      tap.id = -1;
      if (e.timeStamp - tap.at <= 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= 12) act("tap");
    }
    if (e.pointerType === "touch") hovered = point = null;
  };

  o.surface.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("blur", letGo);

  const placeName = (x: number, y: number) => {
    const w = o.surface.clientWidth;
    const h = o.surface.clientHeight;
    name.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h + 18}px) translate(-50%, 0)`;
  };

  return {
    get hovered() {
      return hovered;
    },
    get gripping() {
      return !!held;
    },
    register(t: Target) {
      targets.set(t.id, t);
      if (t.act && t.label) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = read(t.label);
        b.addEventListener("focus", () => (focused = t.id));
        b.addEventListener("blur", () => focused === t.id && (focused = null));
        b.addEventListener("click", () => {
          const now = targets.get(t.id);
          if (!now || !reachable(now)) return;
          hovered = now;
          act("key");
        });
        buttons.set(t.id, b);
      }
      return () => {
        targets.delete(t.id);
        buttons.get(t.id)?.remove();
        buttons.delete(t.id);
        if (hovered?.id === t.id) hovered = null;
      };
    },
    update() {
      if (held && o.camera.getWorldPosition(hit).distanceTo(held.at) > held.reach) letGo();
      if (!held && o.look.input === "mouse") {
        const found = pick();
        hovered = found?.target ?? null;
        point = found?.point ?? null;
      }
      for (const [id, b] of buttons) {
        const t = targets.get(id)!;
        const show = reachable(t);
        if (show && !b.isConnected) list.append(b);
        else if (!show && b.isConnected) b.remove();
      }
      layer.dataset.hover = hovered?.id ?? "";
      layer.dataset.grip = held ? "1" : "";
      if (held) {
        project(held.at, ndc);
        const r = o.surface.getBoundingClientRect();
        crosshair.el.style.translate = `${(ndc.x * r.width) / 2}px ${(-ndc.y * r.height) / 2}px`;
      } else crosshair.el.style.translate = "";
      crosshair.set(o.look.centered || !!held, !!hovered);
      const label = !held && hovered?.label ? read(hovered.label) : "";
      name.style.opacity = label ? "1" : "0";
      if (label) {
        if (name.textContent !== label) name.textContent = label;
        const b = buttons.get(hovered!.id);
        if (b && b.textContent !== label) b.textContent = label;
        if (o.look.centered) placeName(0, 0);
        else placeName(o.look.aim.x, o.look.aim.y);
      }
    },
    act,
    release: letGo,
    dispose() {
      o.surface.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("blur", letGo);
      letGo();
      layer.remove();
      list.remove();
      targets.clear();
    },
  };
}

export type Interact = ReturnType<typeof createInteract>;
