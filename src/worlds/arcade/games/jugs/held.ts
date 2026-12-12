import type { Upcoming } from "./queue";
import { FILL } from "./physics";
import { localWater, sloshTarget, stepSlosh, waveAmplitude, type Slosh, type Water } from "./slosh";

const UNITS_PER_M = 200;

export class Held {
  x: number;
  vx = 0;
  y: number;
  vy = 0;
  rot = 0;
  spin = 0;
  lean = 0;
  leanRate = 0;
  slosh: Slosh = { tilt: 0, rate: 0 };
  water: Water;
  wave = 0;
  ready = 0.45;
  release?: number;
  private ax = 0;
  private ay = 0;
  private rotTarget: number;

  constructor(
    readonly item: Upcoming,
    x: number,
    y: number,
    rot: number,
    private readonly bounce: number,
  ) {
    this.x = x;
    this.y = y;
    this.rot = rot;
    this.rotTarget = rot;
    this.water = localWater(FILL[item.kind], 0, rot);
  }

  get angle() {
    return this.rot + this.lean;
  }

  get steady() {
    return (
      this.release !== undefined &&
      Math.abs(this.x - this.release) < 1 &&
      Math.abs(this.vx) < 30 &&
      Math.abs(this.lean) < 0.02 &&
      Math.abs(this.leanRate) < 0.2 &&
      Math.abs(this.rot - this.rotTarget) < 0.01 &&
      Math.abs(this.spin) < 0.2
    );
  }

  step(dt: number, aimX: number, holdY: number, rotTarget: number) {
    const settling = this.release !== undefined;
    const zeta = settling ? 1 : this.bounce;
    const spring = (pos: number, vel: number, target: number, k: number) => k * (target - pos) - 2 * zeta * Math.sqrt(k) * vel;
    this.rotTarget = rotTarget;
    const ax = spring(this.x, this.vx, this.release ?? aimX, settling ? 600 : 170);
    const ay = spring(this.y, this.vy, holdY, 120);
    this.vx += ax * dt;
    this.x += this.vx * dt;
    this.vy += ay * dt;
    this.y += this.vy * dt;
    this.spin += spring(this.rot, this.spin, rotTarget, settling ? 400 : 160) * dt;
    this.rot += this.spin * dt;
    const leanAcc = settling ? -400 * this.lean - 40 * this.leanRate : -18 * this.lean - 3.2 * this.leanRate - (ax / UNITS_PER_M) * 1.4;
    this.leanRate += leanAcc * dt;
    this.lean = Math.max(-0.7, Math.min(0.7, this.lean + this.leanRate * dt));
    this.ready = Math.max(0, this.ready - dt);
    this.ax += (ax / UNITS_PER_M - this.ax) * 0.3;
    this.ay += (ay / UNITS_PER_M - this.ay) * 0.3;
    const fill = FILL[this.item.kind];
    const target = sloshTarget(this.ax, this.ay);
    stepSlosh(this.slosh, target, dt, fill);
    this.wave = waveAmplitude(this.slosh, target);
    this.water = localWater(fill, this.slosh.tilt, this.angle);
  }
}
