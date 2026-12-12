import { palette } from "../../../../palette";
import { CELL, COLS, CRYSTAL, H, index, RIFT, ROWS, W, WALL } from "./arenas";
import type { Kind } from "./kinds";
import { facets, hash, mix, poly, ring, shadeRamp } from "./paint";
import { clamp, TAU } from "./rng";
import { MINE_RADIUS, type Event, type Mine, type Shell, type Tank, type World } from "./world";

export const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";
export const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-6 * t) * Math.cos(11 * t));

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  rot: number;
  spin: number;
  smoke: boolean;
}

interface Wave {
  x: number;
  y: number;
  from: number;
  to: number;
  life: number;
  max: number;
  color: string;
  width: number;
}

export interface Frame {
  world: World;
  grow: number;
  dim: number;
  reticle: { x: number; y: number } | null;
  sticks: { x: number; y: number; dx: number; dy: number }[];
  pads: boolean;
}

const HULL = [16, -6, 16, 6, 10, 11, -11, 11, -15, 7, -15, -7, -11, -11, 10, -11];
const TURRET = ring(6, 8.5, Math.PI / 6);
const MINE = ring(8, 10, Math.PI / 8);
const SHARD = [0, -1, 0.9, 0.7, -0.8, 0.6];

function layer(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

export function createView(canvas: HTMLCanvasElement, calm: boolean) {
  const ctx = canvas.getContext("2d")!;
  let scale = 1;
  let [floor, fctx] = layer(1, 1);
  let [walls, wctx] = layer(1, 1);
  let grid: Uint8Array | null = null;
  let wallsDirty = true;
  let bits: Bit[] = [];
  let waves: Wave[] = [];
  let shake = 0;
  let flash = 0;
  let clock = 0;
  let floats: { x: number; y: number; text: string; life: number }[] = [];
  const recoil = new Map<number, number>();

  const ramps = new Map<Kind, string[]>();
  const rampOf = (k: Kind) => {
    let r = ramps.get(k);
    if (!r) ramps.set(k, (r = shadeRamp(k.color, k.trim)));
    return r;
  };
  const wallTones = [mix(palette.dusk, palette.muted, 0.35), mix(palette.dusk, palette.starlight, 0.42), mix(palette.dusk, palette.ink, 0.45), mix(palette.ink, palette.space, 0.25), mix(palette.dusk, palette.starlight, 0.2)];
  const rimTones = [mix(palette.ink, palette.night, 0.4), mix(palette.ink, palette.dusk, 0.6), mix(palette.ink, palette.space, 0.3), mix(palette.ink, palette.space, 0.5), mix(palette.ink, palette.dusk, 0.35)];

  function paintFloor(g: Uint8Array) {
    fctx.setTransform(scale, 0, 0, scale, 0, 0);
    fctx.fillStyle = palette.abyss;
    fctx.fillRect(0, 0, W, H);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const x = c * CELL;
        const y = r * CELL;
        if (g[index(c, r)] === RIFT) {
          fctx.fillStyle = palette.space;
          fctx.fillRect(x, y, CELL, CELL);
          for (let s = 0; s < 4; s++) {
            const sx = x + hash(c, r, s) * CELL;
            const sy = y + hash(r, c, s + 9) * CELL;
            fctx.fillStyle = s === 0 ? palette.crystal : palette.starlight;
            fctx.globalAlpha = 0.35 + hash(c, s, r) * 0.6;
            fctx.fillRect(sx, sy, s === 0 ? 2 : 1.4, s === 0 ? 2 : 1.4);
          }
          fctx.globalAlpha = 1;
          continue;
        }
        const base = mix(palette.abyss, palette.night, 0.55 + hash(c, r, 1) * 0.12);
        fctx.fillStyle = base;
        fctx.fillRect(x, y, CELL, CELL);
        fctx.fillStyle = "rgba(232,237,255,0.025)";
        fctx.beginPath();
        if (hash(c, r) < 0.5) {
          fctx.moveTo(x, y);
          fctx.lineTo(x + CELL, y);
          fctx.lineTo(x, y + CELL);
        } else {
          fctx.moveTo(x + CELL, y);
          fctx.lineTo(x + CELL, y + CELL);
          fctx.lineTo(x, y);
        }
        fctx.fill();
      }
    fctx.strokeStyle = "rgba(232,237,255,0.03)";
    fctx.lineWidth = 1;
    fctx.beginPath();
    for (let c = 0; c <= COLS; c += 2) {
      fctx.moveTo(c * CELL, 0);
      fctx.lineTo(c * CELL, H);
    }
    for (let r = 0; r <= ROWS; r += 2) {
      fctx.moveTo(0, r * CELL);
      fctx.lineTo(W, r * CELL);
    }
    fctx.stroke();
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        if (g[index(c, r)] !== RIFT) continue;
        fctx.strokeStyle = palette.crystal;
        fctx.globalAlpha = 0.28;
        fctx.lineWidth = 2;
        const x = c * CELL;
        const y = r * CELL;
        const edge = (dc: number, dr: number, x0: number, y0: number, x1: number, y1: number) => {
          const v = g[index(c + dc, r + dr)];
          if (v === RIFT || v === WALL) return;
          fctx.beginPath();
          fctx.moveTo(x0, y0);
          fctx.lineTo(x1, y1);
          fctx.stroke();
        };
        edge(0, -1, x, y + 1, x + CELL, y + 1);
        edge(0, 1, x, y + CELL - 1, x + CELL, y + CELL - 1);
        edge(-1, 0, x + 1, y, x + 1, y + CELL);
        edge(1, 0, x + CELL - 1, y, x + CELL - 1, y + CELL);
        fctx.globalAlpha = 1;
      }
  }

  function paintWalls(g: Uint8Array) {
    wallsDirty = false;
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.drawImage(floor, 0, 0);
    wctx.setTransform(scale, 0, 0, scale, 0, 0);
    const solid = (c: number, r: number) => c < 0 || r < 0 || c >= COLS || r >= ROWS || g[index(c, r)] === WALL || g[index(c, r)] === CRYSTAL;
    wctx.fillStyle = "rgba(2,3,10,0.45)";
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) if (solid(c, r)) wctx.fillRect(c * CELL + 6, r * CELL + 7, CELL, CELL);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const v = g[index(c, r)];
        const x = c * CELL;
        const y = r * CELL;
        const border = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
        if (v === WALL) {
          const tone = border ? rimTones : wallTones;
          const open = [!solid(c, r - 1), !solid(c + 1, r), !solid(c, r + 1), !solid(c - 1, r)];
          const b = border ? 5 : 7;
          const x1 = x + CELL;
          const y1 = y + CELL;
          wctx.fillStyle = tone[0];
          wctx.fillRect(x, y, CELL, CELL);
          if (!border && hash(c, r, 4) < 0.5) {
            wctx.fillStyle = "rgba(232,237,255,0.035)";
            wctx.beginPath();
            wctx.moveTo(x, y);
            wctx.lineTo(x1, y);
            wctx.lineTo(x, y1);
            wctx.fill();
          }
          const bevel = (side: number, pts: number[]) => {
            if (!open[side]) return;
            wctx.fillStyle = tone[side + 1];
            poly(wctx, pts);
            wctx.fill();
          };
          const l = open[3] ? b : 0;
          const rr = open[1] ? b : 0;
          const t = open[0] ? b : 0;
          const d = open[2] ? b + 3 : 0;
          bevel(0, [x, y, x1, y, x1 - rr, y + b, x + l, y + b]);
          bevel(1, [x1, y, x1, y1, x1 - b, y1 - d, x1 - b, y + t]);
          bevel(2, [x, y1, x1, y1, x1 - rr, y1 - b - 3, x + l, y1 - b - 3]);
          bevel(3, [x, y, x + b, y + t, x + b, y1 - d, x, y1]);
        } else if (v === CRYSTAL) {
          const lip = solid(c, r + 1) ? 0 : 6;
          const cx = x + CELL * (0.35 + hash(c, r, 5) * 0.3);
          const cy = y + (CELL - lip) * (0.35 + hash(c, r, 6) * 0.3);
          const corners = [x + 2, y + 2, x + CELL - 2, y + 2, x + CELL - 2, y + CELL - lip - 1, x + 2, y + CELL - lip - 1];
          const tones = [palette.seafoam, mix(palette.crystal, palette.starlight, 0.3), palette.crystal, mix(palette.crystal, palette.plum, 0.45)];
          for (let i = 0; i < 4; i++) {
            wctx.fillStyle = tones[i];
            wctx.globalAlpha = 0.82;
            wctx.beginPath();
            wctx.moveTo(cx, cy);
            wctx.lineTo(corners[i * 2], corners[i * 2 + 1]);
            wctx.lineTo(corners[((i + 1) % 4) * 2], corners[((i + 1) % 4) * 2 + 1]);
            wctx.fill();
          }
          wctx.globalAlpha = 1;
          if (lip) {
            wctx.fillStyle = palette["lagoon-deep"];
            wctx.fillRect(x + 2, y + CELL - lip - 1, CELL - 4, lip);
          }
          wctx.strokeStyle = "rgba(255,253,246,0.7)";
          wctx.lineWidth = 1.2;
          wctx.beginPath();
          wctx.moveTo(x + 7, y + 12);
          wctx.lineTo(x + 13, y + 6);
          wctx.stroke();
        }
      }
  }

  const add = (b: Partial<Bit> & { x: number; y: number }) =>
    bits.push({ vx: 0, vy: 0, life: 0.5, size: 3, color: palette.cream, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 12, smoke: false, ...b, max: b.life ?? 0.5 } as Bit);

  const burst = (x: number, y: number, n: number, colors: string[], speed: number, life: number, size: number) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = speed * (0.25 + Math.random() * 0.75);
      add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.4 + Math.random() * 0.6), size: size * (0.5 + Math.random() * 0.8), color: colors[i % colors.length] });
    }
  };

  function absorb(world: World, events: Event[]) {
    for (const e of events) {
      if (e.type === "tread") {
        const nx = -Math.sin(e.body) * 11;
        const ny = Math.cos(e.body) * 11;
        for (const g of [fctx, wctx]) {
          g.setTransform(scale, 0, 0, scale, 0, 0);
          g.strokeStyle = "rgba(2,3,10,0.2)";
          g.lineWidth = 4;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(e.x0 + nx, e.y0 + ny);
          g.lineTo(e.x1 + nx, e.y1 + ny);
          g.moveTo(e.x0 - nx, e.y0 - ny);
          g.lineTo(e.x1 - nx, e.y1 - ny);
          g.stroke();
        }
      } else if (e.type === "fire") {
        recoil.set(e.tank, 1);
        burst(e.x, e.y, 5, [palette.moon, palette.gold], 2.4, 0.25, 3);
        if (!calm) shake = Math.max(shake, e.player ? 1.6 : 1);
      } else if (e.type === "bounce") {
        burst(e.x, e.y, 4, [palette.cream], 2, 0.2, 2.2);
        waves.push({ x: e.x, y: e.y, from: 2, to: 12, life: 0.18, max: 0.18, color: palette.cream, width: 1.5 });
      } else if (e.type === "clash") {
        burst(e.x, e.y, 10, [palette.gold, palette.moon], 3, 0.3, 3);
        waves.push({ x: e.x, y: e.y, from: 4, to: 22, life: 0.25, max: 0.25, color: palette.gold, width: 2 });
      } else if (e.type === "fizzle") burst(e.x, e.y, e.rocket ? 12 : 6, e.rocket ? [palette.berry, palette.moon, palette.gold] : [palette.moon], e.rocket ? 3 : 2.2, 0.28, 2.6);
      else if (e.type === "break") {
        wallsDirty = true;
        const x = e.c * CELL + CELL / 2;
        const y = e.r * CELL + CELL / 2;
        burst(x, y, 12, [palette.crystal, palette.seafoam, palette.starlight], 3.2, 0.7, 6);
      } else if (e.type === "boom") {
        burst(e.x, e.y, 40, [palette.cream, palette.gold, palette.berry, palette.dusk], 6.5, 0.8, 7);
        for (let i = 0; i < 8; i++) add({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, life: 0.9 + Math.random() * 0.5, size: 9 + Math.random() * 7, color: palette.muted, smoke: true });
        waves.push({ x: e.x, y: e.y, from: 6, to: MINE_RADIUS + 6, life: 0.35, max: 0.35, color: palette.gold, width: 4 });
        if (!calm) {
          shake = Math.max(shake, 11);
          flash = Math.max(flash, 0.35);
        }
      } else if (e.type === "pop") {
        burst(e.x, e.y, 26, [e.color, palette.cream, palette.gold, mix(e.color, palette.ink, 0.5)], 5, 0.75, 6);
        waves.push({ x: e.x, y: e.y, from: 8, to: 46, life: 0.4, max: 0.4, color: e.color, width: 3 });
        const scorch = ring(7, 17, hash(e.x | 0, e.y | 0) * TAU).map((v, i) => v + (i % 2 ? e.y : e.x));
        for (const g of [fctx, wctx]) {
          g.setTransform(scale, 0, 0, scale, 0, 0);
          g.fillStyle = "rgba(2,3,10,0.35)";
          poly(g, scorch);
          g.fill();
        }
        if (!calm) shake = Math.max(shake, e.player ? 12 : 7);
      } else if (e.type === "mine") waves.push({ x: e.x, y: e.y, from: 10, to: 22, life: 0.3, max: 0.3, color: palette.gold, width: 2 });
      else if (e.type === "clear") {
        const p = world.player;
        burst(p.x, p.y, 30, [palette.gold, palette.seafoam, palette.cream, palette.crystal], 5.5, 1.1, 6);
      }
    }
  }

  function drawTank(t: Tank, grow: number) {
    const ramp = rampOf(t.kind);
    const kick = recoil.get(t.id) ?? 0;
    const size = spring(clamp(grow * 1.8 - (t.player ? 0 : 0.25 + (t.id % 5) * 0.08), 0, 4));
    if (size <= 0.01) return;
    let alpha = 1;
    if (t.kind.cloak) {
      const moving = Math.hypot(t.vx, t.vy) > 5 ? 0.07 + 0.05 * Math.sin(clock * 9 + t.id) : 0.03;
      alpha = Math.max(moving, clamp(t.seen / 0.5, 0, 1));
    }
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(size, size);
    ctx.globalAlpha = alpha;
    if (t.player) {
      ctx.fillStyle = palette.lagoon;
      ctx.globalAlpha = 0.16 + 0.05 * Math.sin(clock * 3);
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = alpha;
    }
    ctx.fillStyle = "rgba(2,3,10,0.4)";
    ctx.beginPath();
    ctx.ellipse(3, 5, 18, 15, 0, 0, TAU);
    ctx.fill();
    ctx.rotate(t.body);
    const tread = mix(t.kind.color, palette.ink, 0.72);
    ctx.fillStyle = tread;
    ctx.beginPath();
    ctx.roundRect(-16, -16, 32, 8, 3);
    ctx.roundRect(-16, 8, 32, 8, 3);
    ctx.fill();
    ctx.fillStyle = "rgba(232,237,255,0.12)";
    const roll = ((t.tread.x + t.tread.y) * 0.6) % 6;
    for (let i = -15 + roll; i < 15; i += 6) {
      ctx.fillRect(i, -15, 1.6, 6);
      ctx.fillRect(i, 9, 1.6, 6);
    }
    facets(ctx, HULL, t.body, ramp, -2, 0);
    ctx.rotate(t.turret - t.body);
    const back = kick * 5;
    ctx.fillStyle = ramp[1];
    ctx.fillRect(2 - back, -3, 22, 6);
    ctx.fillStyle = ramp[5];
    ctx.fillRect(2 - back, -3, 22, 2);
    ctx.fillStyle = ramp[0];
    ctx.fillRect(21 - back, -4, 5, 8);
    facets(ctx, TURRET, t.turret, ramp);
    ctx.fillStyle = t.kind.trim;
    ctx.beginPath();
    ctx.arc(-1.5, 0, 2.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawShell(b: Shell) {
    const tint = b.owner.player ? palette.seafoam : b.owner.kind.trim;
    const n = b.trail.length / 2;
    if (n > 1) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = b.rocket ? palette.muted : tint;
      const half = Math.floor(n / 2);
      for (const [from, width, alpha] of [[0, b.rocket ? 5 : 1.5, 0.22], [half, b.rocket ? 3.5 : 3, 0.45]]) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(b.trail[from * 2], b.trail[from * 2 + 1]);
        for (let i = from + 1; i < n; i++) ctx.lineTo(b.trail[i * 2], b.trail[i * 2 + 1]);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (b.rocket) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx));
      ctx.fillStyle = Math.sin(clock * 60) > 0 ? palette.berry : palette.moon;
      poly(ctx, [-6, -3, -13 - Math.random() * 5, 0, -6, 3]);
      ctx.fill();
      ctx.fillStyle = b.owner.kind.color;
      poly(ctx, [9, 0, -6, -4, -6, 4]);
      ctx.fill();
      ctx.fillStyle = palette.cream;
      poly(ctx, [9, 0, 0, -1.5, 0, 1.5]);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = palette.cream;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = b.owner.player ? palette.lagoon : b.owner.kind.color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawMine(m: Mine) {
    const near = m.t < 1.2;
    const blink = Math.sin((3.2 - m.t) * (near ? 26 : 9)) > 0;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.fillStyle = "rgba(2,3,10,0.35)";
    ctx.beginPath();
    ctx.arc(2, 3, 11, 0, TAU);
    ctx.fill();
    facets(ctx, MINE, 0, shadeRamp(mix(m.owner.kind.color, palette.ink, 0.55), palette.muted));
    ctx.fillStyle = blink ? palette.gold : palette["gold-deep"];
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, TAU);
    ctx.fill();
    if (near) {
      ctx.strokeStyle = palette.berry;
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(clock * 22);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, MINE_RADIUS, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawBits(dt: number) {
    const step = dt * 60;
    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i];
      p.life -= dt;
      if (p.life <= 0) {
        bits.splice(i, 1);
        continue;
      }
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.rot += p.spin * dt;
      const k = p.life / p.max;
      if (p.smoke) {
        ctx.globalAlpha = k * 0.35;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - k * 0.6), 0, TAU);
        ctx.fill();
        continue;
      }
      ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.fillStyle = p.color;
      const s = p.size;
      const c = Math.cos(p.rot) * s;
      const n = Math.sin(p.rot) * s;
      ctx.beginPath();
      for (let j = 0; j < 3; j++) {
        const x = SHARD[j * 2];
        const y = SHARD[j * 2 + 1];
        const px = p.x + x * c - y * n;
        const py = p.y + x * n + y * c;
        if (j) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.fill();
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const r = waves[i];
      r.life -= dt;
      if (r.life <= 0) {
        waves.splice(i, 1);
        continue;
      }
      const k = 1 - r.life / r.max;
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.from + (r.to - r.from) * (1 - (1 - k) * (1 - k)), 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats(dt: number) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life += dt;
      if (f.life > 1.1) {
        floats.splice(i, 1);
        continue;
      }
      const s = spring(f.life * 1.5);
      ctx.globalAlpha = clamp((1.1 - f.life) / 0.3, 0, 1);
      ctx.font = `700 ${18 * s}px ${FONT}`;
      ctx.fillStyle = palette.ink;
      ctx.fillText(f.text, f.x + 1.5, f.y - 22 - f.life * 26 + 2);
      ctx.fillStyle = palette.gold;
      ctx.fillText(f.text, f.x, f.y - 22 - f.life * 26);
    }
    ctx.globalAlpha = 1;
  }

  function drawReticle(world: World, at: { x: number; y: number }) {
    const p = world.player;
    if (p.alive) {
      ctx.strokeStyle = palette.seafoam;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.turret) * 26, p.y + Math.sin(p.turret) * 26);
      ctx.lineTo(at.x, at.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 9, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + clock * 0.8;
      ctx.beginPath();
      ctx.moveTo(at.x + Math.cos(a) * 12, at.y + Math.sin(a) * 12);
      ctx.lineTo(at.x + Math.cos(a) * 16, at.y + Math.sin(a) * 16);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawPads(f: Frame) {
    const spots = [
      { x: 110, y: H - 110 },
      { x: W - 110, y: H - 110 },
    ];
    ctx.lineWidth = 3;
    for (const [i, s] of spots.entries()) {
      if (f.sticks.some((k) => (k.x < W / 2) === (i === 0))) continue;
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = palette.starlight;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 62, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = palette.starlight;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 22, 0, TAU);
      ctx.fill();
    }
    for (const k of f.sticks) {
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = k.x < W / 2 ? palette.seafoam : palette.gold;
      ctx.beginPath();
      ctx.arc(k.x, k.y, 62, 0, TAU);
      ctx.stroke();
      const len = Math.min(62, Math.hypot(k.dx, k.dy));
      const a = Math.atan2(k.dy, k.dx);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(k.x + Math.cos(a) * len, k.y + Math.sin(a) * len, 24, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return {
    resize(cssW: number, cssH: number, dpr: number) {
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      scale = canvas.width / W;
      [floor, fctx] = layer(canvas.width, canvas.height);
      [walls, wctx] = layer(canvas.width, canvas.height);
      grid = null;
    },
    absorb,
    reset() {
      grid = null;
      bits = [];
      waves = [];
      floats = [];
      recoil.clear();
    },
    float(x: number, y: number, text: string) {
      floats.push({ x, y, text, life: 0 });
    },
    draw(f: Frame, dt: number) {
      clock += dt;
      const world = f.world;
      if (grid !== world.grid) {
        grid = world.grid;
        paintFloor(grid);
        wallsDirty = true;
      }
      if (wallsDirty) paintWalls(world.grid);
      shake = Math.max(0, shake - dt * 38);
      flash = Math.max(0, flash - dt * 2.5);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const sx = shake ? (Math.random() - 0.5) * shake * scale : 0;
      const sy = shake ? (Math.random() - 0.5) * shake * scale : 0;
      if (shake) {
        ctx.fillStyle = palette.space;
        const ex = Math.ceil(Math.abs(sx)) + 1;
        const ey = Math.ceil(Math.abs(sy)) + 1;
        ctx.fillRect(sx > 0 ? 0 : canvas.width - ex, 0, ex, canvas.height);
        ctx.fillRect(0, sy > 0 ? 0 : canvas.height - ey, canvas.width, ey);
      }
      ctx.drawImage(walls, sx, sy);
      ctx.setTransform(scale, 0, 0, scale, sx, sy);
      for (const m of world.mines) drawMine(m);
      for (const [id, v] of recoil) {
        const next = v - dt * 7;
        if (next <= 0) recoil.delete(id);
        else recoil.set(id, next);
      }
      for (const t of world.tanks) if (t.alive) drawTank(t, f.grow);
      for (const b of world.shells) drawShell(b);
      drawBits(dt);
      drawFloats(dt);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      if (flash > 0) {
        ctx.fillStyle = palette.cream;
        ctx.globalAlpha = flash * 0.25;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      if (f.dim > 0) {
        ctx.fillStyle = palette.space;
        ctx.globalAlpha = f.dim;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      if (f.reticle) drawReticle(world, f.reticle);
      if (f.pads) drawPads(f);
    },
    ctx: () => ctx,
    scale: () => scale,
  };
}
