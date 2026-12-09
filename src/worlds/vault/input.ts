export interface PointerHandlers {
  down(x: number, y: number, touch: boolean): "drag" | "dial" | "none";
  look(dx: number, dy: number, source: "mouse" | "touch"): void;
  dial(x: number, y: number): void;
  release(): void;
  tap(x: number, y: number): void;
  hover(x: number, y: number): void;
}

export class Input {
  readonly keys = new Set<string>();
  stick = { x: 0, y: 0 };
  private pointers = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; kind: "drag" | "dial" | "none" }>();
  private cleanup: (() => void)[] = [];

  constructor(
    el: HTMLElement,
    handlers: PointerHandlers,
    private readonly onKey: (code: string, repeat: boolean) => boolean,
    private readonly onGesture: () => void,
  ) {
    const on = <K extends keyof WindowEventMap>(target: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    on(window, "keydown", (e) => {
      this.onGesture();
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.code === "Enter" || e.code === "Space") && (e.target as HTMLElement).closest?.("a,button")) return;
      if (this.onKey(e.code, e.repeat)) e.preventDefault();
      this.keys.add(e.code);
    });
    on(window, "keyup", (e) => this.keys.delete(e.code));
    on(window, "blur", () => {
      this.keys.clear();
      this.pointers.clear();
      handlers.hover(-1, -1);
    });
    on(el, "pointerdown", (e) => {
      this.onGesture();
      if (e.button !== 0) return;
      const touch = e.pointerType !== "mouse";
      el.setPointerCapture(e.pointerId);
      const kind = handlers.down(e.clientX, e.clientY, touch);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), kind });
    });
    on(el, "pointermove", (e) => {
      const p = this.pointers.get(e.pointerId);
      const mouse = e.pointerType === "mouse";
      if (mouse) {
        handlers.hover(e.clientX, e.clientY);
        if (!p || p.kind === "drag") handlers.look(e.movementX, e.movementY, "mouse");
      }
      if (!p) return;
      if (p.kind === "dial") handlers.dial(e.clientX, e.clientY);
      else if (p.kind === "drag" && !mouse) handlers.look(e.clientX - p.x, e.clientY - p.y, "touch");
      p.x = e.clientX;
      p.y = e.clientY;
    });
    const end = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      if (p.kind === "dial") handlers.release();
      else if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 8 && (e.pointerType === "mouse" || performance.now() - p.t < 400)) handlers.tap(e.clientX, e.clientY);
    };
    on(el, "pointerup", end);
    on(el, "pointerleave", () => handlers.hover(-1, -1));
    on(el, "pointercancel", end);
  }

  get pressed() {
    return this.pointers.size > 0;
  }

  held(...codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  destroy() {
    this.cleanup.forEach((fn) => fn());
  }
}
