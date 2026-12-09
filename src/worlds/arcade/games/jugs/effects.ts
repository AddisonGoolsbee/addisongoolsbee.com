import { PLINTH, type Vec } from "./geometry";
import { FLOOR_Y, GRAVITY } from "./physics";

export interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
}

export interface Cap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  gilded: boolean;
}

export interface Puddle {
  x: number;
  y: number;
  volume: number;
}

const G = GRAVITY * 1e6;

export class Effects {
  drops: Drop[] = [];
  puffs: Puff[] = [];
  caps: Cap[] = [];
  puddles: Puddle[] = [];

  constructor(private readonly scale: number) {}

  clear() {
    this.drops = [];
    this.puffs = [];
    this.caps = [];
    this.puddles = [];
  }

  splash(at: Vec, dir: Vec, count: number, speed: number) {
    for (let i = 0; i < Math.round(count * this.scale); i++) {
      const spread = (Math.random() - 0.5) * 0.9;
      const c = Math.cos(spread);
      const s = Math.sin(spread);
      const v = speed * (0.55 + Math.random() * 0.6);
      this.drops.push({
        x: at.x,
        y: at.y,
        vx: (dir.x * c - dir.y * s) * v,
        vy: (dir.x * s + dir.y * c) * v,
        r: 1.4 + Math.random() * 2.4,
      });
    }
  }

  dust(at: Vec, count: number, strength: number) {
    for (let i = 0; i < Math.round(count * this.scale); i++) {
      this.puffs.push({
        x: at.x + (Math.random() - 0.5) * 30,
        y: at.y,
        vx: (Math.random() - 0.5) * 160 * strength,
        vy: -Math.random() * 60 * strength,
        r: 4 + Math.random() * 6,
        life: 1,
      });
    }
  }

  popCap(at: Vec, vel: Vec, gilded: boolean) {
    this.caps.push({ x: at.x, y: at.y, vx: vel.x, vy: vel.y, angle: 0, spin: (Math.random() - 0.5) * 30, gilded });
  }

  update(dt: number) {
    for (const d of this.drops) {
      d.vy += G * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
    this.drops = this.drops.filter((d) => {
      const onPlinth = d.x > PLINTH.left && d.x < PLINTH.right && d.y >= PLINTH.top && d.y - d.vy * dt < PLINTH.top;
      if (onPlinth || d.y >= FLOOR_Y) {
        this.pool(d.x, onPlinth ? PLINTH.top : FLOOR_Y, d.r * d.r);
        return false;
      }
      return Math.abs(d.x) < 4000;
    });
    for (const p of this.puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.5 * dt;
      p.vy *= 1 - 2.5 * dt;
      p.r += 22 * dt;
      p.life -= dt * 1.1;
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const c of this.caps) {
      c.vy += G * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.angle += c.spin * dt;
      if (c.y > FLOOR_Y - 4 && c.vy > 0) {
        c.y = FLOOR_Y - 4;
        c.vy *= -0.35;
        c.vx *= 0.6;
        c.spin *= 0.5;
      }
    }
  }

  private pool(x: number, y: number, volume: number) {
    const near = this.puddles.find((p) => p.y === y && Math.abs(p.x - x) < 14 + Math.sqrt(p.volume) * 1.6);
    if (near) {
      near.x += ((x - near.x) * volume) / (near.volume + volume);
      near.volume = Math.min(near.volume + volume, 9000);
    } else if (this.puddles.length < 24) this.puddles.push({ x, y, volume });
  }
}
