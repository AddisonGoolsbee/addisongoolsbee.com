import { releaseVelocity, type Sample, type Toy } from "./physics";
import { acquireStage, releaseStage, wakeStage as wake } from "../../engine/physics2d/loop";
import { freeFor, takeover } from "../../utils/takeover";
import { addBody, holdTap, setHovered, tap, type DestinationId } from "./destinations";

export interface Grabbable {
  el: HTMLElement;
  reach: number;
  toy: Toy;
  destination: DestinationId;
}

const IGNORE =
  'a, button, input, textarea, select, label, [contenteditable], img[alt="logo"], [data-testid="blurb"], [data-testid="changelog"], [data-testid="changelog-dimmer"], [data-collapse]';
const DRAG_SLOP = 6;

const items = new Set<Grabbable>();
export const pointer = { x: 0, y: 0 };

let press: {
  item: Grabbable;
  id: number;
  sx: number;
  sy: number;
  ax: number;
  ay: number;
  dragging: boolean;
  samples: Sample[];
} | null = null;
let hovered: Grabbable | null = null;
let staged = false;

function hit(x: number, y: number) {
  let best: Grabbable | null = null;
  let bestD = Infinity;
  for (const item of items) {
    const r = item.el.getBoundingClientRect();
    if (!r.width) continue;
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < item.el.offsetWidth * item.reach * item.toy.scale && d < bestD) {
      best = item;
      bestD = d;
    }
  }
  return best;
}

const ignored = (e: Event) => !!(e.target as Element | null)?.closest?.(IGNORE);
const elsewhere = () => takeover() === "backstage" || takeover() === "travel";

function setCursor(value: string) {
  document.documentElement.style.cursor = value;
}

function setHover(item: Grabbable | null) {
  if (item === hovered) return;
  if (hovered) hovered.toy.hover = false;
  hovered = item;
  setHovered(item?.destination ?? null);
  if (item) item.toy.hover = true;
  setCursor(item ? "grab" : "");
  wake();
}

function onDown(e: PointerEvent) {
  holdTap();
  if (press || (e.pointerType === "mouse" && e.button !== 0) || ignored(e) || elsewhere()) return;
  const item = hit(e.clientX, e.clientY);
  if (!item) return;
  press = {
    item,
    id: e.pointerId,
    sx: e.clientX,
    sy: e.clientY,
    ax: e.clientX - item.toy.x,
    ay: e.clientY - item.toy.y,
    dragging: false,
    samples: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }],
  };
  setCursor("grabbing");
}

function onMove(e: PointerEvent) {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  if (!press) {
    if (e.pointerType === "mouse") setHover(ignored(e) || elsewhere() ? null : hit(e.clientX, e.clientY));
    return;
  }
  if (e.pointerId !== press.id) return;
  const { toy } = press.item;
  if (!press.dragging && Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > DRAG_SLOP) {
    press.dragging = true;
    setHovered(null);
    toy.grab();
    if (!staged) {
      staged = true;
      void acquireStage("planets");
    }
  }
  press.samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  if (press.samples.length > 12) press.samples.shift();
  if (press.dragging) toy.hold(e.clientX - press.ax, e.clientY - press.ay);
  wake();
}

function onUp(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return;
  const { item, dragging, samples } = press;
  press = null;
  if (dragging) {
    const max = Math.min(window.innerWidth, window.innerHeight) * 2.4;
    const [vx, vy] = e.type === "pointercancel" ? [0, 0] : releaseVelocity(samples, max, e.timeStamp);
    item.toy.release(vx, vy);
  } else if (e.type !== "pointercancel") {
    const r = item.el.getBoundingClientRect();
    item.toy.poke(e.clientX - (r.left + r.width / 2));
    if (freeFor("travel")) tap(item.destination, e.timeStamp);
  }
  setCursor(e.pointerType === "mouse" && hit(e.clientX, e.clientY) ? "grab" : "");
  wake();
}

function onTouchMove(e: TouchEvent) {
  if (press) e.preventDefault();
}

function onLeave(e: MouseEvent) {
  if (!e.relatedTarget && !press) setHover(null);
}

function onSelectStart(e: Event) {
  if (press) e.preventDefault();
}

function listen(on: boolean) {
  const method = on ? "addEventListener" : "removeEventListener";
  window[method]("pointerdown", onDown as EventListener, { passive: true });
  window[method]("pointermove", onMove as EventListener, { passive: true });
  window[method]("pointerup", onUp as EventListener, { passive: true });
  window[method]("pointercancel", onUp as EventListener, { passive: true });
  window[method]("touchmove", onTouchMove as EventListener, { passive: false });
  document[method]("mouseout", onLeave as EventListener);
  document[method]("selectstart", onSelectStart);
}

export function grabbable(item: Grabbable) {
  if (!items.size) listen(true);
  items.add(item);
  const removeBody = addBody(item.destination, { el: item.el, reach: item.reach });
  return () => {
    removeBody();
    items.delete(item);
    if (hovered === item) setHover(null);
    if (press?.item === item) press = null;
    if (items.size) return;
    listen(false);
    if (staged) releaseStage("planets");
    staged = false;
  };
}
