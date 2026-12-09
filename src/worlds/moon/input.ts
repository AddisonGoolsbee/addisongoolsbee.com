export interface StickView {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface FrameInput {
  moveX: number;
  moveY: number;
  turn: number;
  look: number;
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  interact: boolean;
  active: boolean;
}

const MOUSE_LOCKED = 0.0022;
const MOUSE_DRAG = 0.0045;
const TOUCH_LOOK = 0.0065;
const KEY_TURN = 2.4;
const STICK = 56;
const DRAG_START = 6;
const LOCK_SETTLE = 160;
const LOCK_SPIKE = 250;

const FORWARD = ["KeyW", "ArrowUp"];
const BACK = ["KeyS", "ArrowDown"];
const LEFT = ["KeyA"];
const RIGHT = ["KeyD"];
const TURN_LEFT = ["ArrowLeft"];
const TURN_RIGHT = ["ArrowRight"];
const CAPTURED = new Set([...FORWARD, ...BACK, ...LEFT, ...RIGHT, ...TURN_LEFT, ...TURN_RIGHT, "Space", "KeyE", "Enter"]);

export function createInput(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  events: { gesture(): void; stick(view: StickView | null): void; lock(locked: boolean): void },
) {
  const keys = new Set<string>();
  let lookX = 0;
  let lookY = 0;
  let jumpPressed = false;
  let jumpHeld = false;
  let interact = false;
  let touchJump = false;
  let settleUntil = 0;
  let stick: (StickView & { id: number }) | null = null;
  const lookers = new Map<number, { x: number; y: number }>();
  let drag: { id: number; x: number; y: number; sx: number; sy: number; t: number; moving: boolean } | null = null;

  const held = (codes: string[]) => codes.some((c) => keys.has(c));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const control = (e.target as Element).closest?.("a, button") as HTMLElement | null;
    if (control && e.code === "Enter") return;
    if (control && e.code === "Space") control.blur();
    events.gesture();
    if (CAPTURED.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === "Space") {
      jumpPressed = true;
      jumpHeld = true;
    }
    if (e.code === "KeyE" || e.code === "Enter") interact = true;
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === "Space") e.preventDefault();
    keys.delete(e.code);
    if (e.code === "Space") jumpHeld = false;
  };
  const onBlur = () => {
    keys.clear();
    jumpHeld = false;
    stick = null;
    lookers.clear();
    drag = null;
    events.stick(null);
  };

  const locked = () => document.pointerLockElement === canvas;
  const onLockChange = () => {
    settleUntil = performance.now() + LOCK_SETTLE;
    events.lock(locked());
  };

  const onPointerDown = (e: PointerEvent) => {
    events.gesture();
    if (e.pointerType === "touch") {
      if (e.clientX < root.clientWidth * 0.45 && !stick) {
        stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        events.stick(stick);
      } else lookers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    if (e.button !== 0) return;
    if (locked()) {
      interact = true;
      return;
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moving: false };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (stick && e.pointerId === stick.id) {
      let dx = e.clientX - stick.x;
      let dy = e.clientY - stick.y;
      const d = Math.hypot(dx, dy);
      if (d > STICK) {
        stick.x += (dx / d) * (d - STICK);
        stick.y += (dy / d) * (d - STICK);
        dx = e.clientX - stick.x;
        dy = e.clientY - stick.y;
      }
      stick.dx = dx;
      stick.dy = dy;
      events.stick({ ...stick });
      return;
    }
    const looker = lookers.get(e.pointerId);
    if (looker) {
      if (lookers.size === 1) {
        lookX += (e.clientX - looker.x) * TOUCH_LOOK;
        lookY += (e.clientY - looker.y) * TOUCH_LOOK;
      }
      looker.x = e.clientX;
      looker.y = e.clientY;
      return;
    }
    if (locked()) {
      if (performance.now() < settleUntil || Math.abs(e.movementX) > LOCK_SPIKE || Math.abs(e.movementY) > LOCK_SPIKE) return;
      lookX += e.movementX * MOUSE_LOCKED;
      lookY += e.movementY * MOUSE_LOCKED;
      return;
    }
    if (drag && e.pointerId === drag.id) {
      if (!drag.moving && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < DRAG_START) return;
      drag.moving = true;
      lookX += (e.clientX - drag.x) * MOUSE_DRAG;
      lookY += (e.clientY - drag.y) * MOUSE_DRAG;
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (stick && e.pointerId === stick.id) {
      stick = null;
      events.stick(null);
    }
    lookers.delete(e.pointerId);
    if (drag && e.pointerId === drag.id) {
      const still = !drag.moving && performance.now() - drag.t < 450;
      drag = null;
      if (still) Promise.resolve(canvas.requestPointerLock()).catch(() => undefined);
    }
  };

  const onContext = (e: Event) => e.preventDefault();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  root.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  root.addEventListener("contextmenu", onContext);
  document.addEventListener("pointerlockchange", onLockChange);

  return {
    read(dt: number): FrameInput {
      let moveX = (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0);
      let moveY = (held(FORWARD) ? 1 : 0) - (held(BACK) ? 1 : 0);
      if (stick) {
        moveX += stick.dx / STICK;
        moveY -= stick.dy / STICK;
      }
      const turn = ((held(TURN_RIGHT) ? 1 : 0) - (held(TURN_LEFT) ? 1 : 0)) * KEY_TURN * dt + lookX;
      const frame: FrameInput = {
        moveX,
        moveY,
        turn,
        look: -lookY,
        sprint: keys.has("ShiftLeft") || keys.has("ShiftRight") || (!!stick && Math.hypot(stick.dx, stick.dy) > STICK * 0.97),
        jumpPressed,
        jumpHeld: jumpHeld || touchJump,
        interact,
        active: moveX !== 0 || moveY !== 0 || turn !== 0 || lookY !== 0,
      };
      lookX = lookY = 0;
      jumpPressed = interact = false;
      return frame;
    },
    touchJump(down: boolean) {
      events.gesture();
      if (down) jumpPressed = true;
      touchJump = down;
    },
    touchInteract() {
      events.gesture();
      interact = true;
    },
    locked,
    release() {
      if (locked()) document.exitPointerLock();
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      root.removeEventListener("contextmenu", onContext);
      document.removeEventListener("pointerlockchange", onLockChange);
      if (locked()) document.exitPointerLock();
    },
  };
}

export type Input = ReturnType<typeof createInput>;
