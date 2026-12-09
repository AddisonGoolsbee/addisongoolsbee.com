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

export interface Cursor {
  x: number;
  y: number;
}

const MOUSE_LOOK = 0.0032;
const TOUCH_LOOK = 0.0065;
const KEY_TURN = 2.4;
const STICK = 56;
const SMOOTH = 22;
const EDGE = 0.12;
const EDGE_TURN = 2.4;
const EDGE_PITCH = 1.3;

const FORWARD = ["KeyW", "ArrowUp"];
const BACK = ["KeyS", "ArrowDown"];
const LEFT = ["KeyA"];
const RIGHT = ["KeyD"];
const TURN_LEFT = ["ArrowLeft"];
const TURN_RIGHT = ["ArrowRight"];
const CAPTURED = new Set([...FORWARD, ...BACK, ...LEFT, ...RIGHT, ...TURN_LEFT, ...TURN_RIGHT, "Space", "KeyE", "Enter"]);
const HUD = "a, button, [data-hud]";

export function edgeTurn(at: number, size: number) {
  const band = size * EDGE;
  if (at < band) return -(band - Math.max(0, at)) / band;
  if (at > size - band) return (Math.min(size, at) - (size - band)) / band;
  return 0;
}

export function createInput(root: HTMLElement, reducedMotion: boolean, events: { gesture(): void; stick(view: StickView | null): void }) {
  const keys = new Set<string>();
  let lookX = 0;
  let lookY = 0;
  let mouseX = 0;
  let mouseY = 0;
  let jumpPressed = false;
  let jumpHeld = false;
  let interact = false;
  let touchJump = false;
  let cursor: (Cursor & { scene: boolean }) | null = null;
  let stick: (StickView & { id: number }) | null = null;
  const lookers = new Map<number, { x: number; y: number }>();

  const held = (codes: string[]) => codes.some((c) => keys.has(c));
  const onScene = (e: Event) => !(e.target as Element).closest?.(HUD) && root.contains(e.target as Node);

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
  const stop = () => {
    keys.clear();
    jumpHeld = false;
    stick = null;
    lookers.clear();
    cursor = null;
    mouseX = mouseY = 0;
    events.stick(null);
  };
  const onLeave = (e: MouseEvent) => {
    if (!e.relatedTarget) cursor = null;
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
    if (e.button === 0 && onScene(e)) interact = true;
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
    if (e.pointerType !== "mouse") return;
    const rect = root.getBoundingClientRect();
    const scene = onScene(e);
    const first = !cursor;
    cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top, scene };
    if (scene && !first) {
      mouseX += e.movementX * MOUSE_LOOK;
      mouseY += e.movementY * MOUSE_LOOK;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (stick && e.pointerId === stick.id) {
      stick = null;
      events.stick(null);
    }
    lookers.delete(e.pointerId);
  };

  const onContext = (e: Event) => e.preventDefault();
  const onVisibility = () => {
    if (document.hidden) stop();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("mouseout", onLeave);
  root.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  root.addEventListener("contextmenu", onContext);

  return {
    read(dt: number): FrameInput {
      let moveX = (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0);
      let moveY = (held(FORWARD) ? 1 : 0) - (held(BACK) ? 1 : 0);
      if (stick) {
        moveX += stick.dx / STICK;
        moveY -= stick.dy / STICK;
      }
      const k = reducedMotion ? 1 : 1 - Math.exp(-SMOOTH * dt);
      const mx = mouseX * k;
      const my = mouseY * k;
      mouseX -= mx;
      mouseY -= my;
      let edgeX = 0;
      let edgeY = 0;
      if (cursor?.scene && !reducedMotion) {
        edgeX = edgeTurn(cursor.x, root.clientWidth) * EDGE_TURN * dt;
        edgeY = edgeTurn(cursor.y, root.clientHeight) * EDGE_PITCH * dt;
      }
      const turn = ((held(TURN_RIGHT) ? 1 : 0) - (held(TURN_LEFT) ? 1 : 0)) * KEY_TURN * dt + lookX + mx + edgeX;
      const pitch = lookY + my + edgeY;
      const frame: FrameInput = {
        moveX,
        moveY,
        turn,
        look: -pitch,
        sprint: keys.has("ShiftLeft") || keys.has("ShiftRight") || (!!stick && Math.hypot(stick.dx, stick.dy) > STICK * 0.97),
        jumpPressed,
        jumpHeld: jumpHeld || touchJump,
        interact,
        active: moveX !== 0 || moveY !== 0 || turn !== 0 || pitch !== 0,
      };
      lookX = lookY = 0;
      jumpPressed = interact = false;
      return frame;
    },
    cursor(): Cursor | null {
      return cursor && { x: cursor.x, y: cursor.y };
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
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("mouseout", onLeave);
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      root.removeEventListener("contextmenu", onContext);
    },
  };
}

export type Input = ReturnType<typeof createInput>;
