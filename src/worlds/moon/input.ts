import { Controls, Look, bindLook, createCrosshair } from "../../engine/look";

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

const STICK = 56;
const STICK_ZONE = 0.45;
const CAPTURED = new Set(["Space", "KeyE", "Enter"]);
const HUD = "a, button, [data-hud]";

export function createInput(root: HTMLElement, canvas: HTMLCanvasElement, events: { gesture(): void; stick(view: StickView | null): void }) {
  const look = new Look({ pitchRange: [-Infinity, Infinity] });
  const controls = new Controls();
  const crosshair = createCrosshair(root);
  let jumpPressed = false;
  let interact = false;
  let touchJump = false;
  let cursor: (Cursor & { scene: boolean }) | null = null;
  let stick: (StickView & { id: number }) | null = null;
  let yaw = 0;
  let pitch = 0;

  const onScene = (e: Event) => !(e.target as Element).closest?.(HUD) && root.contains(e.target as Node);
  const binding = bindLook(canvas, look, { controls, claim: (e) => e.clientX < root.clientWidth * STICK_ZONE });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const control = (e.target as Element).closest?.("a, button") as HTMLElement | null;
    if (control && e.code === "Enter") return;
    if (control && e.code === "Space") control.blur();
    events.gesture();
    if (CAPTURED.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === "Space") jumpPressed = true;
    if (e.code === "KeyE" || e.code === "Enter") interact = true;
  };
  const stop = () => {
    stick = null;
    cursor = null;
    events.stick(null);
  };
  const onLeave = (e: MouseEvent) => {
    if (!e.relatedTarget) cursor = null;
  };

  const onPointerDown = (e: PointerEvent) => {
    events.gesture();
    if (e.pointerType === "touch") {
      if (e.clientX < root.clientWidth * STICK_ZONE && !stick) {
        stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        events.stick(stick);
      }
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
    if (e.pointerType !== "mouse" || look.locked) return;
    const rect = root.getBoundingClientRect();
    cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top, scene: onScene(e) };
  };

  const onPointerUp = (e: PointerEvent) => {
    if (stick && e.pointerId === stick.id) {
      stick = null;
      events.stick(null);
    }
  };

  const onContext = (e: Event) => e.preventDefault();
  const onVisibility = () => {
    if (document.hidden) stop();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", onVisibility);
  document.addEventListener("mouseout", onLeave);
  root.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  root.addEventListener("contextmenu", onContext);

  return {
    read(): FrameInput {
      const keys = controls.read();
      let moveX = keys.x;
      let moveY = keys.z;
      if (stick) {
        moveX += stick.dx / STICK;
        moveY -= stick.dy / STICK;
      }
      const turn = yaw - look.yaw;
      const lookDelta = look.pitch - pitch;
      yaw = look.yaw;
      pitch = look.pitch;
      const frame: FrameInput = {
        moveX,
        moveY,
        turn,
        look: lookDelta,
        sprint: keys.run || (!!stick && Math.hypot(stick.dx, stick.dy) > STICK * 0.97),
        jumpPressed,
        jumpHeld: keys.jump || touchJump,
        interact,
        active: moveX !== 0 || moveY !== 0 || turn !== 0 || lookDelta !== 0,
      };
      jumpPressed = interact = false;
      return frame;
    },
    cursor(): Cursor | null {
      if (look.locked) return null;
      return cursor && { x: cursor.x, y: cursor.y };
    },
    get locked() {
      return look.locked;
    },
    reticle(visible: boolean, hot: boolean) {
      crosshair.set(visible, hot);
    },
    suspend(on: boolean) {
      binding.suspend(on);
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
      binding.dispose();
      crosshair.dispose();
      window.removeEventListener("keydown", onKeyDown);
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
