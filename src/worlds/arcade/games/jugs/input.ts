import type { Hud } from "./hud";

export const TURN = Math.PI / 12;
export const EIGHTH = Math.PI / 4;

export interface Handlers {
  aim(x: number, y: number): void;
  drop(): void;
  turn(by: number): void;
  exhibit(): void;
  again(): void;
  leave(): void;
  unlock(): void;
  press(): boolean;
  judged(): boolean;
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
      on.turn(EIGHTH);
    },
    opts,
  );
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      wheel += e.deltaY;
      while (Math.abs(wheel) >= 50) {
        on.turn(Math.sign(wheel) * TURN);
        wheel -= Math.sign(wheel) * 50;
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
      if (on.judged()) {
        if (!onButton && (key === "Enter" || key === " ")) {
          e.preventDefault();
          on.again();
        }
        return;
      }
      if (STEERING.includes(key)) keys.add(key);
      else if (key === "q" || key === "ArrowUp") on.turn(-TURN);
      else if (key === "e" || key === "ArrowDown") on.turn(TURN);
      else if (key === "r") on.turn(EIGHTH);
      else if (key === " " && !onButton) on.drop();
      else if (key === "Enter" && !onButton) on.exhibit();
      else return;
      e.preventDefault();
    },
    opts,
  );
  window.addEventListener("keyup", (e) => keys.delete(keyOf(e)), opts);
  window.addEventListener("blur", () => keys.clear(), opts);
  document.addEventListener("visibilitychange", () => on.visible(!document.hidden), opts);
  hud.rotate.addEventListener("click", () => on.turn(EIGHTH), opts);
  hud.exhibit.addEventListener("click", on.exhibit, opts);
  hud.again.addEventListener("click", on.again, opts);
  hud.leave.addEventListener("click", on.leave, opts);
}
