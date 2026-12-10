import type { Hud } from "./hud";

export const TURN = Math.PI / 4;
const WHEEL_NOTCH = 100;
const LINE_PX = 40;

export interface Handlers {
  aim(x: number, y: number): void;
  drop(): void;
  turn(dir: number): void;
  exhibit(): void;
  restart(): void;
  mute(): void;
  again(): void;
  leave(): void;
  unlock(): void;
  press(): boolean;
  judged(): boolean;
  viewing(): boolean;
  visible(shown: boolean): void;
}

const keyOf = (e: KeyboardEvent) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
const STEERING = ["ArrowLeft", "ArrowRight", "a", "d"];

export function bindInput(canvas: HTMLCanvasElement, hud: Hud, keys: Set<string>, signal: AbortSignal, on: Handlers) {
  let pressed = false;
  let wheel = 0;
  const aim = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    on.aim(e.clientX - r.left, e.clientY - r.top);
  };
  const opts = { signal };
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      on.unlock();
      if (on.press() || e.button === 2) return;
      pressed = true;
      canvas.setPointerCapture(e.pointerId);
      aim(e);
    },
    opts,
  );
  canvas.addEventListener("pointermove", aim, opts);
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (!pressed) return;
      pressed = false;
      aim(e);
      on.drop();
    },
    opts,
  );
  canvas.addEventListener("pointercancel", () => (pressed = false), opts);
  canvas.addEventListener(
    "contextmenu",
    (e) => {
      e.preventDefault();
      on.turn(1);
    },
    opts,
  );
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      wheel += e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * LINE_PX : e.deltaY;
      while (Math.abs(wheel) >= WHEEL_NOTCH) {
        on.turn(Math.sign(wheel));
        wheel -= Math.sign(wheel) * WHEEL_NOTCH;
      }
    },
    { signal, passive: false },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onButton = e.target instanceof HTMLButtonElement;
      const key = keyOf(e);
      on.unlock();
      if (key === "Escape") return on.leave();
      if (key === "m") {
        e.preventDefault();
        return on.mute();
      }
      if (on.judged()) {
        if (!onButton && (key === "Enter" || key === " ")) {
          e.preventDefault();
          on.again();
        }
        return;
      }
      if (on.viewing()) return;
      if (STEERING.includes(key)) keys.add(key);
      else if (key === "q" || key === "ArrowUp") on.turn(-1);
      else if (key === "e" || key === "r" || key === "ArrowDown") on.turn(1);
      else if (key === " ") on.drop();
      else if (key === "Enter" && !onButton) on.exhibit();
      else return;
      e.preventDefault();
    },
    opts,
  );
  window.addEventListener("keyup", (e) => keys.delete(keyOf(e)), opts);
  window.addEventListener("blur", () => keys.clear(), opts);
  document.addEventListener("visibilitychange", () => on.visible(!document.hidden), opts);
  hud.rotate.addEventListener("click", () => on.turn(1), opts);
  hud.restart.addEventListener("click", on.restart, opts);
  hud.mute.addEventListener("click", on.mute, opts);
  hud.exhibit.addEventListener("click", on.exhibit, opts);
  hud.again.addEventListener("click", on.again, opts);
  hud.leave.addEventListener("click", on.leave, opts);
}
