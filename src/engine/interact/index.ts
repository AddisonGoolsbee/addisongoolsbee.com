import { Box3, Raycaster, Vector2, Vector3, type Camera, type Object3D } from "three";
import type { InputKind, Look } from "../look";

type Text = string | (() => string);

export interface Hold {
  start(source: Source): void;
  drag?(dx: number, dy: number): void;
  end(): void;
}

export interface Target {
  id: string;
  label: Text;
  verb: Text;
  object: Object3D;
  act?: () => void;
  hold?: Hold;
  reach?: number;
  anchor?: (out: Vector3) => Vector3;
  enabled?: () => boolean;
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

export type Source = "click" | "key" | "tap";

const read = (t: Text) => (typeof t === "string" ? t : t());
const phrase = (t: Target) => `${read(t.verb)} ${read(t.label).toLowerCase()}`;

export const keyFor = (input: InputKind) => (input === "touch" ? "Tap" : "Click");

const CHIP =
  "absolute left-0 top-0 flex items-center gap-2 whitespace-nowrap rounded-full bg-moonlit text-ink font-display font-medium text-sm sm:text-base pl-1.5 pr-3.5 py-1 shadow-float ring-1 ring-ink/10 pointer-events-none transition-opacity duration-150";
const KBD = "rounded-full bg-ink text-moonlit px-2 py-0.5 text-xs font-semibold leading-none";
const POP = "motion-safe:animate-pop-in";

export function createInteract(o: InteractOptions) {
  const targets = new Map<string, Target & { top: number }>();
  const ray = new Raycaster();
  const ndc = new Vector2();
  const anchor = new Vector3();
  const reach = o.reach ?? 6;
  let hovered: (Target & { top: number }) | null = null;
  let focused: string | null = null;
  let note: { key: string; text: string } | null = null;

  const layer = document.createElement("div");
  layer.className = "absolute inset-0 pointer-events-none overflow-hidden";
  layer.dataset.testid = "interact";
  const chip = document.createElement("div");
  chip.className = CHIP;
  chip.style.opacity = "0";
  chip.dataset.testid = "interact-label";
  const inner = document.createElement("div");
  inner.className = "flex items-center gap-2";
  const kbd = document.createElement("kbd");
  kbd.className = KBD;
  const text = document.createElement("span");
  inner.append(kbd, text);
  chip.append(inner);
  const tap = document.createElement("button");
  tap.type = "button";
  tap.className = "absolute inset-0 rounded-full pointer-events-auto";
  tap.style.display = "none";
  tap.setAttribute("aria-hidden", "true");
  tap.tabIndex = -1;
  chip.append(tap);
  const dot = document.createElement("div");
  dot.dataset.testid = "crosshair";
  dot.className = "absolute left-1/2 top-1/2 -ml-2 -mt-2 w-4 h-4 transition-transform duration-200 ease-spring";
  for (const bar of ["left-0 top-[7px] w-4 h-0.5", "left-[7px] top-0 w-0.5 h-4"]) {
    const line = document.createElement("div");
    line.className = `absolute rounded-full bg-current ${bar}`;
    line.style.boxShadow = "0 0 0 1px rgba(5,7,15,0.5)";
    dot.append(line);
  }
  const list = document.createElement("div");
  list.className = "sr-only";
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Things you can reach");
  layer.append(dot, chip);
  o.root.append(layer, list);

  const buttons = new Map<string, HTMLButtonElement>();

  const show = (t: (Target & { top: number }) | null, popped: boolean) => {
    const input = o.look.input;
    const label = note ?? (t ? { key: keyFor(input), text: phrase(t) } : null);
    layer.dataset.hover = t?.id ?? "";
    chip.style.opacity = label ? "1" : "0";
    tap.style.display = t && input === "touch" && !note ? "block" : "none";
    if (!label) return;
    if (kbd.textContent !== label.key) kbd.textContent = label.key;
    if (text.textContent !== label.text) text.textContent = label.text;
    if (popped) {
      inner.classList.remove(POP);
      void inner.offsetWidth;
      inner.classList.add(POP);
    }
  };

  const place = () => {
    const w = o.surface.clientWidth;
    const h = o.surface.clientHeight;
    if (hovered) {
      if (hovered.anchor) hovered.anchor(anchor);
      else hovered.object.getWorldPosition(anchor).y += hovered.top;
      anchor.project(o.camera);
      const visible = anchor.z < 1;
      const x = Math.min(w - 90, Math.max(90, ((anchor.x + 1) / 2) * w));
      const y = Math.min(h - 16, Math.max(48, ((1 - anchor.y) / 2) * h - 14));
      chip.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      if (!visible) chip.style.opacity = "0";
    } else if (note) {
      chip.style.transform = `translate(${w / 2}px, ${h - 72}px) translate(-50%, -100%)`;
    }
  };

  const pick = () => {
    const input = o.look.input;
    if (focused) return targets.get(focused) ?? null;
    const centered = o.look.centered;
    if (!centered && input === "mouse" && !o.look.hovering) return null;
    ndc.set(centered ? 0 : o.look.aim.x, centered ? 0 : o.look.aim.y);
    ray.setFromCamera(ndc, o.camera);
    const live = [...targets.values()].filter((t) => t.enabled?.() ?? true);
    const hits = ray.intersectObjects([...live.map((t) => t.object), ...(o.occluders ?? [])], true);
    for (const hit of hits) {
      let node: Object3D | null = hit.object;
      while (node && !live.some((t) => t.object === node)) node = node.parent;
      const t = live.find((x) => x.object === node);
      return t && hit.distance <= (t.reach ?? reach) ? t : null;
    }
    return null;
  };

  let holding: Hold | null = null;
  const act = (source: Source) => {
    if (o.intercept?.(source)) return true;
    if (!hovered) return false;
    hovered.act?.();
    if (hovered.hold) {
      holding = hovered.hold;
      holding.start(source);
      if (holding.drag) o.look.enabled = false;
    }
    return true;
  };
  const letGo = () => {
    if (!holding) return;
    const h = holding;
    holding = null;
    o.look.enabled = true;
    h.end();
  };
  const onDrag = (e: PointerEvent) => {
    if (holding?.drag && e.pointerType !== "touch") holding.drag(e.movementX, e.movementY);
  };

  const onTap = (e: PointerEvent) => {
    const r = o.surface.getBoundingClientRect();
    o.look.touchAim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    const t = pick();
    if (t) {
      hovered = t;
      show(t, true);
    }
  };
  const down = { at: 0, x: 0, y: 0 };
  const onTapUp = (e: PointerEvent) => {
    if (holding) return letGo();
    if (e.pointerType !== "touch" || e.timeStamp - down.at > 350) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return;
    act("tap");
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") {
      if (e.button === 0) act("click");
      return;
    }
    down.at = e.timeStamp;
    down.x = e.clientX;
    down.y = e.clientY;
    onTap(e);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "KeyE" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
    if (act("key")) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === "KeyE") letGo();
  };
  tap.addEventListener("click", () => act("tap"));
  o.surface.addEventListener("pointerdown", onDown);
  o.surface.addEventListener("pointerup", onTapUp);
  o.surface.addEventListener("pointermove", onDrag);
  window.addEventListener("pointerup", letGo);
  window.addEventListener("blur", letGo);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);

  return {
    get hovered() {
      return hovered;
    },
    register(t: Target) {
      const box = new Box3().setFromObject(t.object);
      const center = t.object.getWorldPosition(new Vector3());
      const top = box.isEmpty() ? 0.3 : box.max.y - center.y + 0.12;
      targets.set(t.id, { ...t, top });
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = phrase(t);
      b.addEventListener("focus", () => (focused = t.id));
      b.addEventListener("blur", () => focused === t.id && (focused = null));
      b.addEventListener("click", () => {
        hovered = targets.get(t.id) ?? null;
        act("key");
      });
      buttons.set(t.id, b);
      list.append(b);
      return () => {
        targets.delete(t.id);
        buttons.get(t.id)?.remove();
        buttons.delete(t.id);
        if (hovered?.id === t.id) hovered = null;
      };
    },
    note(next: { key: string; text: string } | null) {
      const changed = next?.text !== note?.text || next?.key !== note?.key;
      note = next;
      if (changed) show(hovered, true);
    },
    update() {
      const next = note ? null : pick();
      const changed = next?.id !== hovered?.id;
      hovered = next;
      dot.style.opacity = o.look.centered ? "1" : "0";
      dot.style.color = hovered ? "#ffcf3f" : "rgba(232,237,255,0.8)";
      dot.style.transform = hovered ? "scale(1.35) rotate(45deg)" : "scale(1)";
      show(hovered, changed && !!hovered);
      if (hovered) {
        const b = buttons.get(hovered.id)!;
        const words = phrase(hovered);
        if (b.textContent !== words) b.textContent = words;
      }
      place();
    },
    act,
    dispose() {
      o.surface.removeEventListener("pointerdown", onDown);
      o.surface.removeEventListener("pointerup", onTapUp);
      o.surface.removeEventListener("pointermove", onDrag);
      window.removeEventListener("pointerup", letGo);
      window.removeEventListener("blur", letGo);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      letGo();
      layer.remove();
      list.remove();
      targets.clear();
    },
  };
}

export type Interact = ReturnType<typeof createInteract>;
