import { MOUSE_SENS, TOUCH_SENS } from "./look";

export interface InputHandlers {
  press(x: number, y: number, touch: boolean): boolean;
  drag(dx: number, dy: number, x: number, y: number): void;
  release(): void;
  key(code: string, down: boolean, repeat: boolean): boolean;
  gesture(): void;
}

const STICK_RADIUS = 56;

export class Input {
  readonly keys = new Set<string>();
  cursor = { x: 0, y: 0, inside: false };
  stick = { x: 0, y: 0, ox: 0, oy: 0, active: false };
  private lookX = 0;
  private lookY = 0;
  private stickId = -1;
  private lookers = new Map<number, { x: number; y: number }>();
  private grab: number | null = null;
  private last: { x: number; y: number } | null = null;
  private cleanup: (() => void)[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly h: InputHandlers,
  ) {
    const on = <K extends keyof (WindowEventMap & DocumentEventMap)>(target: Window | HTMLElement | Document, type: K, fn: (e: (WindowEventMap & DocumentEventMap)[K]) => void) => {
      target.addEventListener(type, fn as EventListener);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener));
    };
    on(window, "keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.code === "Enter" || e.code === "Space") && (e.target as HTMLElement).closest?.("a,button,input,textarea")) return;
      if ((e.target as HTMLElement).closest?.("input,textarea")) return;
      h.gesture();
      if (h.key(e.code, true, e.repeat)) e.preventDefault();
      this.keys.add(e.code);
    });
    on(window, "keyup", (e) => {
      this.keys.delete(e.code);
      h.key(e.code, false, false);
    });
    on(window, "blur", () => this.reset());
    on(document, "visibilitychange", () => this.reset());
    on(document.documentElement, "mouseleave", () => {
      this.cursor.inside = false;
      this.last = null;
    });
    on(root, "pointerdown", (e) => this.down(e));
    on(window, "pointermove", (e) => this.move(e));
    on(window, "pointerup", (e) => this.up(e));
    on(window, "pointercancel", (e) => this.up(e));
    on(root, "contextmenu", (e) => e.preventDefault());
  }

  private reset() {
    this.keys.clear();
    this.cursor.inside = false;
    this.last = null;
    this.lookers.clear();
    this.endStick();
    if (this.grab !== null) {
      this.grab = null;
      this.h.release();
    }
  }

  private endStick() {
    this.stickId = -1;
    this.stick = { x: 0, y: 0, ox: 0, oy: 0, active: false };
  }

  private down(e: PointerEvent) {
    this.h.gesture();
    const touch = e.pointerType === "touch";
    if (!touch && e.button !== 0) return;
    if (touch && this.stickId < 0 && e.clientX < this.root.clientWidth * 0.42 && e.clientY > this.root.clientHeight * 0.35) {
      this.stickId = e.pointerId;
      this.stick = { x: 0, y: 0, ox: e.clientX, oy: e.clientY, active: true };
      return;
    }
    if (this.grab === null && this.h.press(e.clientX, e.clientY, touch)) {
      this.grab = e.pointerId;
      this.last = { x: e.clientX, y: e.clientY };
      return;
    }
    if (touch) this.lookers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  private move(e: PointerEvent) {
    if (e.pointerId === this.stickId) {
      let dx = e.clientX - this.stick.ox;
      let dy = e.clientY - this.stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > STICK_RADIUS) {
        this.stick.ox += (dx / d) * (d - STICK_RADIUS);
        this.stick.oy += (dy / d) * (d - STICK_RADIUS);
        dx = e.clientX - this.stick.ox;
        dy = e.clientY - this.stick.oy;
      }
      this.stick.x = dx / STICK_RADIUS;
      this.stick.y = dy / STICK_RADIUS;
      return;
    }
    if (e.pointerId === this.grab) {
      const last = this.last ?? { x: e.clientX, y: e.clientY };
      this.h.drag(e.clientX - last.x, e.clientY - last.y, e.clientX, e.clientY);
      this.last = { x: e.clientX, y: e.clientY };
      if (e.pointerType === "mouse") this.cursor = { x: e.clientX, y: e.clientY, inside: true };
      return;
    }
    const looker = this.lookers.get(e.pointerId);
    if (looker) {
      this.lookX += (e.clientX - looker.x) * TOUCH_SENS;
      this.lookY += (e.clientY - looker.y) * TOUCH_SENS;
      looker.x = e.clientX;
      looker.y = e.clientY;
      return;
    }
    if (e.pointerType !== "mouse") return;
    if (this.cursor.inside && this.last) {
      this.lookX += (e.clientX - this.last.x) * MOUSE_SENS;
      this.lookY += (e.clientY - this.last.y) * MOUSE_SENS;
    }
    this.cursor = { x: e.clientX, y: e.clientY, inside: true };
    this.last = { x: e.clientX, y: e.clientY };
  }

  private up(e: PointerEvent) {
    if (e.pointerId === this.stickId) this.endStick();
    this.lookers.delete(e.pointerId);
    if (e.pointerId === this.grab) {
      this.grab = null;
      this.h.release();
    }
  }

  get grabbing() {
    return this.grab !== null;
  }

  takeLook() {
    const out = { dx: this.lookX, dy: this.lookY };
    this.lookX = this.lookY = 0;
    return out;
  }

  held(...codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  destroy() {
    this.cleanup.forEach((fn) => fn());
  }
}
