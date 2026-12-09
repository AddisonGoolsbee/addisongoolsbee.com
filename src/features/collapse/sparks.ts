const CAP = 420;

export class Sparks {
  count = 0;
  private x = new Float32Array(CAP);
  private y = new Float32Array(CAP);
  private vx = new Float32Array(CAP);
  private vy = new Float32Array(CAP);
  private life = new Float32Array(CAP);
  private span = new Float32Array(CAP);
  private size = new Float32Array(CAP);
  private dust = new Uint8Array(CAP);

  constructor(private random: () => number) {}

  burst(x: number, y: number, nx: number, ny: number, strength: number) {
    const r = this.random;
    const sparks = Math.round(Math.min(14, strength * 1.1));
    const puffs = Math.round(Math.min(6, 1 + strength * 0.35));
    for (let i = 0; i < puffs; i++) {
      const a = r() * Math.PI * 2;
      const s = 20 + r() * 50;
      this.add(x, y, Math.cos(a) * s + nx * 30, Math.sin(a) * s * 0.5 - 18, 0.5 + r() * 0.5, 3 + r() * 4 + strength * 0.3, 1);
    }
    if (strength < 7) return;
    for (let i = 0; i < sparks; i++) {
      const spread = (r() - 0.5) * 2.4;
      const c = Math.cos(spread);
      const s = Math.sin(spread);
      const dx = nx * c - ny * s;
      const dy = nx * s + ny * c;
      const v = 160 + r() * 260 + strength * 18;
      const side = r() < 0.5 ? -1 : 1;
      this.add(x, y, dx * v * side - ny * 40, dy * v * side - 120 * r(), 0.25 + r() * 0.35, 1 + r() * 1.2, 0);
    }
  }

  private add(x: number, y: number, vx: number, vy: number, life: number, size: number, dust: number) {
    if (this.count >= CAP) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = this.span[i] = life;
    this.size[i] = size;
    this.dust[i] = dust;
  }

  step(dt: number, gx: number, gy: number) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.count--;
        this.move(this.count, i);
        continue;
      }
      const drag = this.dust[i] ? Math.exp(-dt * 3.5) : Math.exp(-dt * 1.2);
      const g = this.dust[i] ? 60 : 900;
      this.vx[i] = this.vx[i] * drag + gx * g * dt;
      this.vy[i] = this.vy[i] * drag + gy * g * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      i++;
    }
  }

  private move(from: number, to: number) {
    this.x[to] = this.x[from];
    this.y[to] = this.y[from];
    this.vx[to] = this.vx[from];
    this.vy[to] = this.vy[from];
    this.life[to] = this.life[from];
    this.span[to] = this.span[from];
    this.size[to] = this.size[from];
    this.dust[to] = this.dust[from];
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.count; i++) {
      const k = this.life[i] / this.span[i];
      if (this.dust[i]) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = `rgba(232, 237, 255, ${0.22 * k})`;
        ctx.beginPath();
        ctx.arc(this.x[i], this.y[i], this.size[i] * (1.8 - k), 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(255, ${190 + 60 * k}, ${60 + 140 * k}, ${k})`;
      ctx.lineWidth = this.size[i];
      ctx.beginPath();
      ctx.moveTo(this.x[i], this.y[i]);
      ctx.lineTo(this.x[i] - this.vx[i] * 0.03, this.y[i] - this.vy[i] * 0.03);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }
}
