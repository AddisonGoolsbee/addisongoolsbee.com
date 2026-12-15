export interface MoveInput {
  x: number;
  z: number;
  run: boolean;
  jump: boolean;
  crouch?: boolean;
}

export const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

const RUN = new Set(["ShiftLeft", "ShiftRight"]);
const CROUCH = "KeyC";

export const isMoveKey = (code: string) => code in MOVE_KEYS || code === "Space";

const jumpers = new Set<() => void>();

export function onJump(fn: () => void) {
  jumpers.add(fn);
  return () => jumpers.delete(fn);
}

export class Controls {
  readonly held = new Set<string>();
  readonly stick = { x: 0, y: 0 };
  private pressed = new Set<string>();
  private jumpHeld = false;
  private jumpTapped = false;
  private jumpWas = false;
  private jumpUp = false;

  get touchJump() {
    return this.jumpHeld;
  }

  set touchJump(on: boolean) {
    if (on && !this.jumpHeld) jumpers.forEach((fn) => fn());
    if (!on && this.jumpHeld) this.jumpUp = true;
    this.jumpHeld = on;
    if (on) this.jumpTapped = true;
  }

  press(code: string, down: boolean, repeat = false) {
    if (!(code in MOVE_KEYS) && code !== "Space" && code !== CROUCH && !RUN.has(code)) return false;
    if (down && repeat && this.held.has(code)) return true;
    if (down) {
      if (code === "Space" && !this.held.has(code)) jumpers.forEach((fn) => fn());
      this.held.add(code);
      this.pressed.add(code);
    } else {
      if (code === "Space" && this.held.has(code)) this.jumpUp = true;
      this.held.delete(code);
    }
    return true;
  }

  clear() {
    this.held.clear();
    this.pressed.clear();
    this.stick.x = this.stick.y = 0;
    this.jumpHeld = this.jumpTapped = this.jumpWas = this.jumpUp = false;
  }

  get moving() {
    return [...this.held, ...this.pressed].some((c) => c in MOVE_KEYS) || Math.hypot(this.stick.x, this.stick.y) > 0.15;
  }

  read(out: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false }) {
    const keys = new Set([...this.held, ...this.pressed]);
    this.pressed.clear();
    let x = this.stick.x;
    let z = 0 - this.stick.y;
    for (const code of keys) {
      const k = MOVE_KEYS[code];
      if (!k) continue;
      x += k[0];
      z += k[1];
    }
    const len = Math.hypot(x, z);
    out.x = len > 1 ? x / len : x;
    out.z = len > 1 ? z / len : z;
    out.run = keys.has("ShiftLeft") || keys.has("ShiftRight") || Math.hypot(this.stick.x, this.stick.y) > 0.97;
    const tapped = this.jumpTapped;
    out.jump = keys.has("Space") || this.jumpHeld || tapped;
    this.jumpTapped = false;
    if (out.jump && this.jumpWas && this.jumpUp) {
      out.jump = false;
      if (keys.has("Space")) this.pressed.add("Space");
      this.jumpTapped = tapped || this.jumpHeld;
    }
    this.jumpUp = false;
    this.jumpWas = out.jump;
    out.crouch = keys.has(CROUCH);
    return out;
  }
}
