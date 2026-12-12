export const LOOK = {
  mouse: 0.0022,
  touchSpan: 1.6,
  pitch: (89 * Math.PI) / 180,
  spike: 400,
  inertia: 5,
};

export type LookMode = "first" | "orbit";
export type InputKind = "mouse" | "touch";

export interface LookOptions {
  mode?: LookMode;
  yaw?: number;
  pitch?: number;
  pitchRange?: [number, number];
  yawRange?: [number, number];
  sensitivity?: number;
}

export class Look {
  readonly mode: LookMode;
  yaw: number;
  pitch: number;
  pitchRange: [number, number];
  yawRange: [number, number] | null;
  sensitivity: number;
  zoom = 1;
  enabled = true;
  paused = false;
  locked = false;
  locking = false;
  dragging = false;
  input: InputKind = "mouse";
  hovering = false;
  readonly aim = { x: 0, y: 0 };
  private spin = { yaw: 0, pitch: 0 };
  private frame = { yaw: 0, pitch: 0 };

  constructor(o: LookOptions = {}) {
    this.mode = o.mode ?? "first";
    this.yaw = o.yaw ?? 0;
    this.pitch = o.pitch ?? 0;
    this.pitchRange = o.pitchRange ?? [-LOOK.pitch, LOOK.pitch];
    this.yawRange = o.yawRange ?? null;
    this.sensitivity = o.sensitivity ?? LOOK.mouse;
    this.clamp();
  }

  get centered() {
    return this.locked;
  }

  move(dx: number, dy: number, rate = this.sensitivity / this.zoom) {
    if (!this.enabled) return;
    const before = { yaw: this.yaw, pitch: this.pitch };
    this.turn(-dx * rate, -dy * rate);
    this.frame.yaw += this.yaw - before.yaw;
    this.frame.pitch += this.pitch - before.pitch;
  }

  pointer(nx: number, ny: number) {
    this.hovering = true;
    this.input = "mouse";
    this.aim.x = nx * 2 - 1;
    this.aim.y = 1 - ny * 2;
  }

  touchAim(nx: number, ny: number) {
    this.input = "touch";
    this.aim.x = nx * 2 - 1;
    this.aim.y = 1 - ny * 2;
  }

  leave() {
    this.hovering = false;
  }

  grab() {
    this.dragging = true;
    this.spin.yaw = this.spin.pitch = 0;
  }

  release() {
    this.dragging = false;
  }

  set(yaw: number, pitch: number) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.spin.yaw = this.spin.pitch = 0;
    this.clamp();
  }

  turn(dyaw: number, dpitch: number) {
    this.yaw += dyaw;
    this.pitch += dpitch;
    this.clamp();
  }

  get coasting() {
    return this.mode === "orbit" && !this.dragging && Math.hypot(this.spin.yaw, this.spin.pitch) > 1e-3;
  }

  update(dt: number) {
    if (this.mode !== "orbit" || dt <= 0) return;
    if (this.dragging) {
      const k = Math.min(1, dt * 20);
      this.spin.yaw += (this.frame.yaw / dt - this.spin.yaw) * k;
      this.spin.pitch += (this.frame.pitch / dt - this.spin.pitch) * k;
    } else if (this.enabled) {
      this.turn(this.spin.yaw * dt, this.spin.pitch * dt);
      const decay = Math.exp(-LOOK.inertia * dt);
      this.spin.yaw *= decay;
      this.spin.pitch *= decay;
    }
    this.frame.yaw = this.frame.pitch = 0;
  }

  private clamp() {
    const [lo, hi] = this.pitchRange;
    this.pitch = Math.max(lo, Math.min(hi, this.pitch));
    if (this.yawRange) this.yaw = Math.max(this.yawRange[0], Math.min(this.yawRange[1], this.yaw));
  }
}
