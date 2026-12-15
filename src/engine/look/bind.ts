import { carried, passLock, touched } from "./carry";
import { Controls, isMoveKey } from "./controls";
import { LOOK, type Look } from "./look";
import { pauseTouch } from "./touch";

export interface BindOptions {
  controls?: Controls;
  claim?: (e: PointerEvent) => boolean;
  lock?: boolean;
}

export interface LookBinding {
  readonly locked: boolean;
  suspend(on: boolean): void;
  dispose(): void;
}

export interface LookHook {
  move(dx: number, dy: number): void;
  readonly yaw: number;
  readonly pitch: number;
  readonly locked: boolean;
}

declare global {
  interface Window {
    __look?: LookHook;
  }
}

interface Lender {
  lockable: boolean;
  lend(): void;
  back(again: boolean): void;
}

const lenders = new Set<Lender>();
let loans = 0;

export function borrowLook() {
  if (loans++ === 0) lenders.forEach((l) => l.lend());
  let done = false;
  return (again = true) => {
    if (done) return;
    done = true;
    if (--loans === 0) lenders.forEach((l) => l.back(again));
  };
}

export const looking = () => [...lenders].some((l) => l.lockable);

export const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function bindLook(el: HTMLElement, look: Look, o: BindOptions = {}): LookBinding {
  const lockable = (o.lock ?? look.mode === "first") && typeof el.requestPointerLock === "function";
  const touches = new Map<number, { x: number; y: number }>();
  let suspended = false;
  let borrowed = loans > 0;
  let relock = false;
  let wanted = false;
  const here = location.pathname;
  const off = () => suspended || borrowed;
  const pause = () => {
    look.paused = off();
    pauseTouch(el, look.paused);
  };
  pause();

  const relative = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return [(e.clientX - r.left) / Math.max(1, r.width), (e.clientY - r.top) / Math.max(1, r.height)] as const;
  };
  const lock = () => {
    if (!lockable || look.locked || document.pointerLockElement === el) return;
    if (off()) {
      wanted = true;
      return;
    }
    look.locking = true;
    const settle = () => {
      look.locking = false;
    };
    el.requestPointerLock().then(settle, settle);
  };
  const resume = (again = false) => {
    pause();
    if (!off() && (again || carried() || (wanted && navigator.userActivation.isActive))) lock();
    wanted = false;
  };
  const onLockChange = () => {
    if (off() && document.pointerLockElement === el) return document.exitPointerLock();
    const was = look.locked;
    look.locking = false;
    look.locked = document.pointerLockElement === el;
    if (look.locked) look.input = "mouse";
    else if (was) o.controls?.clear();
    if (lockable && carried()) lock();
  };
  const onMove = (e: PointerEvent) => {
    if (off()) return;
    if (e.pointerType === "touch") {
      const last = touches.get(e.pointerId);
      if (!last) return;
      if (touches.size === 1) look.move(e.clientX - last.x, e.clientY - last.y, LOOK.touchSpan / Math.max(1, el.clientWidth) / look.zoom);
      last.x = e.clientX;
      last.y = e.clientY;
      return;
    }
    if (!look.locked && !look.locking && document.pointerLockElement !== el) {
      const [nx, ny] = relative(e);
      look.pointer(nx, ny);
    }
    if (look.mode === "orbit" ? !look.dragging : !look.locked && document.pointerLockElement !== el) return;
    // Chrome sends one huge movement, and moves at 0,0, while a lock is being taken; a real hand never moves this far in one event.
    if (Math.abs(e.movementX) > LOOK.spike || Math.abs(e.movementY) > LOOK.spike) return;
    look.move(e.movementX, e.movementY);
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      if (document.pointerLockElement === el) return document.exitPointerLock();
      if (off() || o.claim?.(e)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [nx, ny] = relative(e);
      look.touchAim(nx, ny);
      if (look.mode === "orbit") look.grab();
      return;
    }
    if (e.button !== 0) return;
    if (look.mode === "orbit") {
      look.grab();
      el.setPointerCapture(e.pointerId);
    } else lock();
  };
  const onUp = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    if (look.mode === "orbit" && touches.size === 0) look.release();
  };
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType !== "touch") look.leave();
  };
  const stop = () => {
    look.leave();
    look.release();
    touches.clear();
    o.controls?.clear();
  };
  const onHidden = () => document.hidden && stop();
  const onKey = (e: KeyboardEvent) => {
    if (!o.controls || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
    const down = e.type === "keydown";
    if (down && off()) return;
    if (o.controls.press(e.code, down, e.repeat)) e.preventDefault();
    if (down && isMoveKey(e.code) && !touched()) lock();
  };

  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("blur", stop);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  document.addEventListener("visibilitychange", onHidden);
  document.addEventListener("pointerlockchange", onLockChange);
  const hook: LookHook = {
    move: (dx, dy) => look.move(dx, dy),
    get yaw() {
      return look.yaw;
    },
    get pitch() {
      return look.pitch;
    },
    get locked() {
      return look.locked;
    },
  };
  if (import.meta.env.DEV) window.__look = hook;
  const lender: Lender = {
    lockable,
    lend() {
      borrowed = true;
      pause();
      relock = document.pointerLockElement === el;
      stop();
      if (relock) document.exitPointerLock();
    },
    back(give) {
      borrowed = false;
      const again = relock && give;
      relock = false;
      if (!give) wanted = false;
      resume(again);
    },
  };
  lenders.add(lender);
  if (carried()) {
    if (lockable) lock();
    else document.exitPointerLock();
  }

  return {
    get locked() {
      return look.locked;
    },
    suspend(on: boolean) {
      suspended = on;
      if (!on) return resume();
      pause();
      o.controls?.clear();
      if (document.pointerLockElement === el) document.exitPointerLock();
    },
    dispose() {
      lenders.delete(lender);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("blur", stop);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      document.removeEventListener("visibilitychange", onHidden);
      document.removeEventListener("pointerlockchange", onLockChange);
      if (document.pointerLockElement === el) passLock(here);
      look.locked = false;
      if (window.__look === hook) delete window.__look;
    },
  };
}
