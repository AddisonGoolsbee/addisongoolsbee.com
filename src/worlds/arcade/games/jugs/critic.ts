import { FLOOR_Y } from "./physics";

export interface CriticLook {
  x: number;
  facing: number;
  stride: number;
  tilt: number;
  writing: number;
  lift: number;
}

export const FEET = 26;

export class Critic {
  x = 0;
  private target = 0;
  private stride = 0;
  private tilt = 0;
  private writing = 0;
  private lift = 0;
  present = false;

  arrive(from: number, to: number) {
    this.present = true;
    this.x = from;
    this.target = to;
    this.writing = 0;
    this.tilt = 0;
    this.lift = 0;
  }

  leave() {
    this.present = false;
  }

  get standing() {
    return Math.abs(this.target - this.x) < 1;
  }

  update(dt: number, writing: boolean, ground: (x: number) => number) {
    if (!this.present) return;
    this.lift += (ground(this.x) - this.lift) * (1 - Math.exp(-dt * 14));
    const gap = this.target - this.x;
    const step = Math.sign(gap) * Math.min(Math.abs(gap), 150 * dt);
    this.x += step;
    this.stride = this.standing ? this.stride * (1 - dt * 8) : this.stride + dt * 7.5;
    this.tilt += ((this.standing ? -0.22 : 0) - this.tilt) * (1 - Math.exp(-dt * 4));
    this.writing = writing ? this.writing + dt : 0;
  }

  look(): CriticLook | undefined {
    if (!this.present) return undefined;
    return { x: this.x, facing: Math.sign(this.target - this.x) || Math.sign(-this.x) || 1, stride: this.stride, tilt: this.tilt, writing: this.writing, lift: this.lift };
  }
}

const INK = "#1a2138";

export function drawCritic(ctx: CanvasRenderingContext2D, c: CriticLook) {
  const swing = Math.sin(c.stride) * 0.34;
  const bob = Math.abs(Math.cos(c.stride)) * 3;
  const hip = -150 - bob;
  ctx.save();
  ctx.translate(c.x, FLOOR_Y - 3 - c.lift);
  ctx.fillStyle = "rgba(26,33,56,0.18)";
  ctx.beginPath();
  ctx.ellipse(0, 3, 46, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(c.facing, 1);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 12;
  ctx.beginPath();
  for (const [s, side] of [
    [swing, -9],
    [-swing, 9],
  ]) {
    ctx.moveTo(side, hip);
    ctx.lineTo(side + Math.sin(s) * 146, hip + Math.cos(s) * 146);
    ctx.lineTo(side + Math.sin(s) * 146 + 15, hip + Math.cos(s) * 146);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-20, -292 - bob);
  ctx.quadraticCurveTo(-30, -292 - bob, -31, -270 - bob);
  ctx.lineTo(-36, -128 - bob);
  ctx.lineTo(34, -128 - bob);
  ctx.lineTo(28, -270 - bob);
  ctx.quadraticCurveTo(27, -292 - bob, 16, -292 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-6, -304 - bob, 12, 16);
  ctx.save();
  ctx.translate(2, -322 - bob);
  ctx.rotate(c.tilt);
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 21, 0, 0, Math.PI * 2);
  ctx.moveTo(15, -4);
  ctx.lineTo(25, 4);
  ctx.lineTo(15, 8);
  ctx.fill();
  ctx.fillStyle = "#115e59";
  ctx.beginPath();
  ctx.ellipse(-3, -17, 22, 8, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-5, -29, 5, 6);
  ctx.strokeStyle = "#f3f2ee";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(11, -2, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  const scribble = c.writing > 0 ? Math.sin(c.writing * 20) * 3 : 0;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(14, -278 - bob);
  ctx.lineTo(30, -226 - bob);
  ctx.lineTo(44 + scribble, -244 - bob);
  ctx.moveTo(-14, -278 - bob);
  ctx.lineTo(-20, -214 - bob + swing * 30);
  ctx.stroke();
  ctx.save();
  ctx.translate(50, -252 - bob);
  ctx.rotate(-0.3);
  ctx.fillStyle = "#f3f2ee";
  ctx.fillRect(-2, -16, 22, 30);
  ctx.fillStyle = "rgba(26,33,56,0.35)";
  for (let y = -10; y < 10; y += 5) ctx.fillRect(2, y, 14, 1.2);
  ctx.restore();
  ctx.restore();
}
