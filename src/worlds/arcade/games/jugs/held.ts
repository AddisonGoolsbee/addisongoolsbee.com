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
  private ax = 0;
  private ay = 0;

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
    this.water = localWater(FILL[item.kind], 0, rot);
  }

  get angle() {
    return this.rot + this.lean;
  }

  step(dt: number, aimX: number, holdY: number, rotTarget: number) {
    const zeta = this.bounce;
    const spring = (pos: number, vel: number, target: number, k: number) => k * (target - pos) - 2 * zeta * Math.sqrt(k) * vel;
    const ax = spring(this.x, this.vx, aimX, 170);
    const ay = spring(this.y, this.vy, holdY, 120);
    this.vx += ax * dt;
    this.x += this.vx * dt;
    this.vy += ay * dt;
    this.y += this.vy * dt;
    this.spin += spring(this.rot, this.spin, rotTarget, 160) * dt;
    this.rot += this.spin * dt;
    const leanAcc = -18 * this.lean - 3.2 * this.leanRate - (ax / UNITS_PER_M) * 1.4;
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
