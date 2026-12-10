export const LOOK = {
  mouse: 0.0024,
  touch: 0.0052,
  maxDelta: 140,
  edge: 0.12,
  edgeYaw: 2.6,
  edgePitch: 1.1,
  keyYaw: 2.2,
  keyPitch: 1.4,
  omega: 34,
  zeta: 0.72,
};

export type LookMode = "first" | "orbit";
export type InputKind = "mouse" | "touch" | "keys";

export interface LookOptions {
  mode?: LookMode;
  yaw?: number;
  pitch?: number;
  pitchRange?: [number, number];
  yawRange?: [number, number];
  reduced?: boolean;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

export function edgeStrength(t: number, zone = LOOK.edge) {
  if (t < zone) return -(((zone - Math.max(0, t)) / zone) ** 2);
  if (t > 1 - zone) return ((Math.min(1, t) - (1 - zone)) / zone) ** 2;
  return 0;
}

export class Look {
  readonly mode: LookMode;
  yaw: number;
  pitch: number;
  targetYaw: number;
  targetPitch: number;
  pitchRange: [number, number];
  yawRange: [number, number] | null;
  reduced: boolean;
  enabled = true;
  input: InputKind = "mouse";
  readonly aim = { x: 0, y: 0 };
  hovering = false;
  private vy = 0;
  private vp = 0;
  private edgeX = 0;
  private edgeY = 0;
  private held = new Set<string>();

  constructor(o: LookOptions = {}) {
    this.mode = o.mode ?? "first";
    this.yaw = this.targetYaw = o.yaw ?? 0;
    this.pitch = this.targetPitch = o.pitch ?? 0;
    this.pitchRange = o.pitchRange ?? [-1.35, 1.35];
    this.yawRange = o.yawRange ?? null;
    this.reduced = !!o.reduced;
  }

  move(dx: number, dy: number, kind: "mouse" | "touch") {
    if (!this.enabled) return;
    this.input = kind;
    const k = kind === "touch" ? LOOK.touch : LOOK.mouse;
    const cx = Math.max(-LOOK.maxDelta, Math.min(LOOK.maxDelta, dx));
    const cy = Math.max(-LOOK.maxDelta, Math.min(LOOK.maxDelta, dy));
    this.turn(-cx * k, -cy * k);
  }

  pointer(nx: number, ny: number) {
    this.hovering = true;
    this.input = "mouse";
    this.aim.x = nx * 2 - 1;
    this.aim.y = 1 - ny * 2;
    this.edgeX = this.reduced ? 0 : edgeStrength(nx);
    this.edgeY = this.reduced ? 0 : edgeStrength(ny);
  }

  touchAim(nx: number, ny: number) {
    this.input = "touch";
    this.aim.x = nx * 2 - 1;
    this.aim.y = 1 - ny * 2;
  }

  leave() {
    this.hovering = false;
    this.edgeX = this.edgeY = 0;
    this.held.clear();
  }

  key(code: string, down: boolean) {
    if (!(code in KEYS)) return false;
    if (down) {
      this.held.add(code);
      this.input = "keys";
      this.aim.x = this.aim.y = 0;
    } else this.held.delete(code);
    return true;
  }

  get turning() {
    return this.edgeX !== 0 || this.edgeY !== 0 || this.held.size > 0;
  }

  get settled() {
    return !this.turning && Math.abs(this.targetYaw - this.yaw) < 1e-4 && Math.abs(this.targetPitch - this.pitch) < 1e-4;
  }

  set(yaw: number, pitch: number) {
    this.yaw = this.targetYaw = yaw;
    this.pitch = this.targetPitch = pitch;
    this.vy = this.vp = 0;
    this.clamp();
  }

  turn(dyaw: number, dpitch: number) {
    this.targetYaw += dyaw;
    this.targetPitch += dpitch;
    this.clamp();
  }

  private clamp() {
    const [lo, hi] = this.pitchRange;
    this.targetPitch = Math.max(lo, Math.min(hi, this.targetPitch));
    if (this.yawRange) this.targetYaw = Math.max(this.yawRange[0], Math.min(this.yawRange[1], this.targetYaw));
  }

  update(dt: number) {
    if (!this.enabled) return;
    let ky = 0;
    let kp = 0;
    for (const code of this.held) {
      ky += KEYS[code][0];
      kp += KEYS[code][1];
    }
    this.turn(
      (ky * LOOK.keyYaw - this.edgeX * LOOK.edgeYaw) * dt,
      (kp * LOOK.keyPitch - this.edgeY * LOOK.edgePitch) * dt,
    );
    if (this.reduced) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.vy = this.vp = 0;
      return;
    }
    const w = LOOK.omega;
    const c = 2 * LOOK.zeta * w;
    for (let left = Math.min(dt, 0.1); left > 1e-9; ) {
      const h = Math.min(left, 1 / 240);
      this.vy += (w * w * (this.targetYaw - this.yaw) - c * this.vy) * h;
      this.vp += (w * w * (this.targetPitch - this.pitch) - c * this.vp) * h;
      this.yaw += this.vy * h;
      this.pitch += this.vp * h;
      left -= h;
    }
  }
}
