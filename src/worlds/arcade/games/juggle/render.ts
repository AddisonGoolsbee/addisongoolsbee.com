import type { Ball, Juggle, Miss } from "./engine";
import { ballColor, type Effects } from "./effects";
import { BALL_R, CATCH_X, HAND_Y, apexHeight, type Hand } from "./physics";
import { flightTime, multiplier } from "./rhythm";

const INK = "#1a2138";
const SKIN = "#f3f2ee";
const SKIN_SHADE = "#cfcabd";
const SKIN_LIT = "#ffffff";
const SLEEVE = "#115e59";
const SLEEVE_LIT = "#1b847c";
const TEAL = "#2dd4bf";
const GOLD = "#ffcf3f";
const STAR = "#e8edff";
const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";

const HAND: [number, number][] = [
  [0.15, 0.075], [0.175, 0.005], [0.145, -0.08], [0.06, -0.13], [-0.05, -0.12], [-0.13, -0.065],
  [-0.165, 0.015], [-0.175, 0.085], [-0.125, 0.095], [-0.095, 0.035], [0, 0.005], [0.09, 0.03], [0.11, 0.085],
];
const HAND_SHADE: [number, number][] = [[0.175, 0.005], [0.145, -0.08], [0.06, -0.13], [0.0, -0.06], [0.09, 0.03], [0.11, 0.085], [0.15, 0.075]];
const HAND_LIT: [number, number][] = [[-0.13, -0.065], [-0.165, 0.015], [-0.175, 0.085], [-0.125, 0.095], [-0.095, 0.035], [-0.05, -0.04]];

const mix = (hex: string, to: number, k: number) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${c.map((v) => Math.round(v + (to - v) * k)).join(",")})`;
};

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ViewOptions {
  calm: boolean;
  touch: boolean;
}

export function createView(canvas: HTMLCanvasElement, opts: ViewOptions) {
  const ctx = canvas.getContext("2d")!;
  const bg = document.createElement("canvas");
  const glow = new Map<string, HTMLCanvasElement>();
  const shades = new Map<string, [string, string, string]>();
  let W = 1;
  let H = 1;
  let dpr = 1;
  let scale = 0;
  let stretch = 1;
  let across = 0;

  const floorPx = () => H - Math.max(26, H * 0.075);
  const topPad = () => (H < 560 ? 64 : 92);
  const sx = (x: number) => W / 2 + x * across;
  const sy = (y: number) => floorPx() - y * scale;

  const targetScale = (balls: number) => {
    const span = HAND_Y + apexHeight(flightTime(balls)) + BALL_R + 0.45;
    return Math.min((floorPx() - topPad()) / span, (W * 0.46) / ((CATCH_X + 0.4) * stretch));
  };

  const glowFor = (color: string) => {
    let g = glow.get(color);
    if (!g) {
      g = document.createElement("canvas");
      g.width = g.height = 64;
      const c = g.getContext("2d")!;
      const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, color);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      c.globalAlpha = 0.55;
      c.fillStyle = grad;
      c.fillRect(0, 0, 64, 64);
      glow.set(color, g);
    }
    return g;
  };

  const shadeFor = (color: string) => {
    let s = shades.get(color);
    if (!s) {
      s = [mix(color, 255, 0.35), color, mix(color, 0, 0.3)];
      shades.set(color, s);
    }
    return s;
  };

  function paintBackground() {
    bg.width = canvas.width;
    bg.height = canvas.height;
    const c = bg.getContext("2d")!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const floor = floorPx();
    const sky = c.createLinearGradient(0, 0, 0, floor);
    sky.addColorStop(0, "#0a0e1f");
    sky.addColorStop(1, "#070a17");
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);
    const rand = mulberry(0x7a991e);
    for (let i = 0; i < Math.min(220, (W * H) / 3500); i++) {
      c.globalAlpha = 0.15 + rand() * 0.55;
      c.fillStyle = rand() < 0.2 ? "#fff0d4" : STAR;
      const r = 0.5 + rand() ** 5 * 1.6;
      c.beginPath();
      c.arc(rand() * W, rand() * floor, r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    for (const spread of [1, 0.8, 0.6]) {
      const beam = c.createLinearGradient(0, 0, 0, floor);
      beam.addColorStop(0, "rgba(255,241,201,0.05)");
      beam.addColorStop(1, "rgba(255,241,201,0.012)");
      c.fillStyle = beam;
      c.beginPath();
      c.moveTo(W / 2 - 50 * spread, 0);
      c.lineTo(W / 2 + 50 * spread, 0);
      c.lineTo(W / 2 + Math.min(W * 0.42, 520) * spread, floor);
      c.lineTo(W / 2 - Math.min(W * 0.42, 520) * spread, floor);
      c.closePath();
      c.fill();
    }
    const ground = c.createLinearGradient(0, floor, 0, H);
    ground.addColorStop(0, "#0f2a33");
    ground.addColorStop(1, "#05070f");
    c.fillStyle = ground;
    c.fillRect(0, floor, W, H - floor);
    const pool = c.createRadialGradient(W / 2, floor + 4, 0, W / 2, floor + 4, Math.min(W * 0.45, 560));
    pool.addColorStop(0, "rgba(255,241,201,0.16)");
    pool.addColorStop(1, "rgba(255,241,201,0)");
    c.save();
    c.translate(0, floor);
    c.scale(1, 0.12);
    c.fillStyle = pool;
    c.fillRect(0, -H * 4, W, H * 8);
    c.restore();
    c.strokeStyle = "rgba(45,212,191,0.14)";
    c.lineWidth = 1;
    for (let k = -12; k <= 12; k++) {
      c.beginPath();
      c.moveTo(W / 2 + k * 26, floor);
      c.lineTo(W / 2 + k * W * 0.11, H + 4);
      c.stroke();
    }
    c.strokeStyle = "rgba(45,212,191,0.5)";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, floor);
    c.lineTo(W, floor);
    c.stroke();
  }

  function polygon(points: [number, number][], ox: number, oy: number, k: number, flip: number) {
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      const px = ox + x * k * flip;
      const py = oy - y * k;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.closePath();
  }

  function drawArm(hand: Hand, hx: number, hy: number, k: number) {
    const side = hand ? 1 : -1;
    const wx = hx + side * 0.01 * k;
    const wy = hy + 0.1 * k;
    const ex = hx + side * 0.42 * k;
    const ey = Math.max(H + 0.15 * k, wy + 0.9 * k);
    const ww = 0.07 * k;
    const ew = 0.12 * k;
    const quad = (t0: number, t1: number) => {
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const ax = lerp(wx, ex, t0), ay = lerp(wy, ey, t0), aw = lerp(ww, ew, t0);
      const bx = lerp(wx, ex, t1), by = lerp(wy, ey, t1), bw = lerp(ww, ew, t1);
      const nx = -(by - ay), ny = bx - ax;
      const n = Math.hypot(nx, ny) || 1;
      ctx.beginPath();
      ctx.moveTo(ax + (nx / n) * aw, ay + (ny / n) * aw);
      ctx.lineTo(bx + (nx / n) * bw, by + (ny / n) * bw);
      ctx.lineTo(bx - (nx / n) * bw, by - (ny / n) * bw);
      ctx.lineTo(ax - (nx / n) * aw, ay - (ny / n) * aw);
      ctx.closePath();
    };
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    quad(0, 0.5);
    ctx.fillStyle = SKIN_SHADE;
    ctx.fill();
    ctx.stroke();
    quad(0.42, 1);
    ctx.fillStyle = SLEEVE;
    ctx.fill();
    ctx.stroke();
    quad(0.42, 0.5);
    ctx.fillStyle = SLEEVE_LIT;
    ctx.fill();
  }

  function drawHand(hand: Hand, fx: Effects, k: number, due: boolean) {
    const m = fx.hands[hand];
    const side = hand ? 1 : -1;
    const hx = sx(side * (CATCH_X - m.x));
    const hy = sy(HAND_Y + m.y) + 0.075 * k;
    drawArm(hand, hx, hy, k);
    const flip = hand ? 1 : -1;
    if (m.glow > 0 || due) {
      const g = glowFor(due ? "#ffffff" : GOLD);
      const size = 0.7 * k;
      ctx.globalAlpha = Math.max(m.glow, due ? 0.8 : 0);
      ctx.drawImage(g, hx - size / 2, hy - size / 2, size, size);
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    polygon(HAND, hx, hy, k, flip);
    ctx.fillStyle = SKIN;
    ctx.fill();
    polygon(HAND_SHADE, hx, hy, k, flip);
    ctx.fillStyle = m.whiff > 0 ? mix("#ff4d6d", 255, 1 - m.whiff * 0.6) : SKIN_SHADE;
    ctx.fill();
    polygon(HAND_LIT, hx, hy, k, flip);
    ctx.fillStyle = SKIN_LIT;
    ctx.fill();
    polygon(HAND, hx, hy, k, flip);
    ctx.stroke();
  }

  function drawBall(b: Ball, x: number, y: number, r: number, spin: number, squash: number) {
    const color = ballColor(b.id);
    const [lit, base, dark] = shadeFor(color);
    const g = glowFor(color);
    ctx.drawImage(g, x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
    const ax = 1 + squash * 0.3;
    const ay = 1 - squash * 0.3;
    const pts: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const a = spin + (i / 8) * Math.PI * 2;
      pts.push([x + Math.cos(a) * r * ax, y + Math.sin(a) * r * ay + squash * r * 0.3]);
    }
    for (let i = 0; i < 8; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % 8];
      const mx = (x1 + x2) / 2 - x;
      const my = (y1 + y2) / 2 - y;
      const light = (-mx * 0.6 - my * 0.8) / r;
      ctx.beginPath();
      ctx.moveTo(x, y + squash * r * 0.3);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fillStyle = light > 0.35 ? lit : light < -0.3 ? dark : base;
      ctx.fill();
    }
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  function keycap(x: number, y: number, label: string, alpha: number, hot: boolean) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${opts.touch ? 15 : 20}px ${FONT}`;
    const w = Math.max(36, ctx.measureText(label).width + 20);
    const h = 34;
    ctx.fillStyle = hot ? GOLD : "rgba(232,237,255,0.12)";
    ctx.strokeStyle = hot ? GOLD : "rgba(232,237,255,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hot ? INK : STAR;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 1);
    ctx.globalAlpha = 1;
  }

  function missMark(miss: Miss, k: number, r: number) {
    const side = miss.hand ? 1 : -1;
    const x = sx(side * CATCH_X);
    const y = sy(HAND_Y);
    ctx.strokeStyle = "#ff4d6d";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.25 + 0.12 * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const text = miss.early !== null ? `${miss.early.toFixed(2)} s early` : miss.late !== null ? `${miss.late.toFixed(2)} s late` : "missed";
    ctx.font = `700 ${W < 520 ? 15 : 18}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ty = y + r * 1.25 + 0.12 * k + 18;
    const tx = Math.min(W - 60, Math.max(60, x));
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.strokeText(text, tx, ty);
    ctx.fillStyle = "#ff4d6d";
    ctx.fillText(text, tx, ty);
  }

  function hud(j: Juggle, fx: Effects) {
    const small = W < 520;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    if (j.phase !== "ready") {
      ctx.font = `700 ${small ? 34 : 46}px ${FONT}`;
      ctx.fillStyle = STAR;
      ctx.fillText(String(j.score), W / 2, small ? 10 : 14);
      const mult = multiplier(j.combo);
      const y = small ? 50 : 66;
      ctx.font = `700 ${small ? 14 : 16}px ${FONT}`;
      ctx.fillStyle = mult > 1 ? GOLD : "rgba(232,237,255,0.55)";
      ctx.fillText(`×${mult}  ·  ${j.combo} combo`, W / 2, y);
      const barW = small ? 90 : 120;
      ctx.fillStyle = "rgba(232,237,255,0.12)";
      ctx.fillRect(W / 2 - barW / 2, y + 20, barW, 3);
      ctx.fillStyle = GOLD;
      ctx.fillRect(W / 2 - barW / 2, y + 20, barW * (mult >= 8 ? 1 : (j.combo % 10) / 10), 3);
    }
    const dot = small ? 5 : 6;
    for (let i = 0; i < j.count; i++) {
      const x = 18 + i * (dot * 2 + 6) + dot;
      ctx.beginPath();
      ctx.arc(x, 22, dot, 0, Math.PI * 2);
      ctx.fillStyle = ballColor(j.balls[i].id);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }

  function banner(j: Juggle, fx: Effects) {
    if (!fx.banner) return;
    const small = W < 520;
    const a = fx.banner.age;
    const pop = 1 + 0.45 * Math.exp(-a * 7) * Math.cos(a * 18);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1.6 - a) * 3);
    ctx.translate(W / 2, sy(HAND_Y + apexHeight(flightTime(j.count)) * 0.55));
    ctx.scale(pop, pop);
    ctx.font = `700 ${small ? 30 : 44}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.strokeText(fx.banner.text, 0, 0);
    ctx.fillStyle = GOLD;
    ctx.fillText(fx.banner.text, 0, 0);
    ctx.restore();
  }

  return {
    resize(width: number, height: number, ratio: number) {
      W = Math.max(1, width);
      H = Math.max(1, height);
      dpr = ratio;
      stretch = Math.min(2.2, Math.max(1, (W / H) * 1.05));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      scale = 0;
      paintBackground();
    },

    draw(j: Juggle, fx: Effects, dt: number, preview: number, hints: number) {
      const target = targetScale(j.count);
      scale = scale === 0 || opts.calm ? target : scale + (target - scale) * (1 - Math.exp(-dt * 2.4));
      across = Math.min((W * 0.46) / (CATCH_X + 0.4), Math.max(scale * stretch, (W * 0.13) / CATCH_X));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(bg, 0, 0);
      const shake = fx.shake * 9;
      ctx.setTransform(dpr, 0, 0, dpr, shake ? (Math.random() - 0.5) * shake * dpr : 0, shake ? (Math.random() - 0.5) * shake * dpr : 0);

      const k = Math.max(scale, 190);
      const r = Math.max(BALL_R * scale, Math.min(W, H) * 0.017);
      const floor = floorPx();
      const t = j.time;
      const zone = j.zone();

      for (const rp of fx.ripples) {
        const u = rp.age / rp.life;
        ctx.globalAlpha = (1 - u) * 0.6;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = 3 * (1 - u) + 1;
        ctx.beginPath();
        ctx.arc(sx(rp.x), sy(rp.y), r + u * rp.reach * k, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, floor + 1, W, H - floor);
      ctx.clip();
      ctx.globalAlpha = 0.16;
      for (const b of j.balls) {
        const p = j.position(b);
        ctx.fillStyle = ballColor(b.id);
        ctx.beginPath();
        ctx.arc(sx(p.x), floor + p.y * scale * 0.6, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      for (const b of j.balls) {
        if (b.mode !== "flying" || j.phase !== "playing") continue;
        const color = ballColor(b.id);
        const alpha = b.tossed ? 0.6 : preview;
        if (alpha > 0.01) {
          ctx.fillStyle = color;
          const start = Math.max(t, b.launch);
          for (let s = Math.ceil(start / 0.045) * 0.045; s < b.arrive; s += 0.045) {
            const p = j.position(b, s);
            ctx.globalAlpha = alpha * Math.min(1, (s - t) * 4 + 0.2);
            ctx.beginPath();
            ctx.arc(sx(p.x), sy(p.y), 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        const due = b.arrive - t;
        if (due > 0 && due < 0.55) {
          const p = j.position(b, b.arrive);
          ctx.globalAlpha = (1 - due / 0.55) * 0.85;
          ctx.strokeStyle = zone[b.hand] ? "#ffffff" : color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx(p.x), sy(p.y), r * 1.25 + due * k * 0.9, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      banner(j, fx);
      drawHand(0, fx, k, zone[0]);
      drawHand(1, fx, k, zone[1]);
      if (j.miss) missMark(j.miss, k, r);

      for (const b of j.balls) {
        if (b.mode === "flying" && t > b.launch) {
          ctx.strokeStyle = ballColor(b.id);
          ctx.lineCap = "round";
          let prev = j.position(b, t);
          for (let i = 1; i <= 6; i++) {
            const p = j.position(b, Math.max(b.launch, t - i * 0.018));
            ctx.globalAlpha = 0.32 * (1 - i / 7);
            ctx.lineWidth = r * 1.6 * (1 - i / 7);
            ctx.beginPath();
            ctx.moveTo(sx(prev.x), sy(prev.y));
            ctx.lineTo(sx(p.x), sy(p.y));
            ctx.stroke();
            prev = p;
          }
          ctx.globalAlpha = 1;
        }
        const p = j.position(b);
        const since = fx.clock - (fx.squash.get(b.id) ?? -9);
        const squash = since < 0.25 ? Math.exp(-since * 14) * Math.cos(since * 30) * 0.8 : 0;
        const ground = b.mode === "loose" && p.y <= BALL_R + 1e-3 ? 0.25 : 0;
        drawBall(b, sx(p.x), sy(p.y), r, b.spin * t, squash + ground);
      }

      for (const p of fx.particles) {
        const u = p.age / p.life;
        ctx.globalAlpha = 1 - u * u;
        ctx.fillStyle = p.color;
        const size = p.size * k * (1 - u * 0.5);
        const x = sx(p.x);
        const y = sy(p.y);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(p.rot) * size, y + Math.sin(p.rot) * size);
        ctx.lineTo(x + Math.cos(p.rot + 2.3) * size, y + Math.sin(p.rot + 2.3) * size);
        ctx.lineTo(x + Math.cos(p.rot + 4.1) * size * 0.7, y + Math.sin(p.rot + 4.1) * size * 0.7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const p of fx.popups) {
        const u = p.age / p.life;
        const pop = 1 + 0.5 * Math.exp(-p.age * 12);
        ctx.globalAlpha = 1 - u * u;
        ctx.font = `700 ${Math.round(p.size * pop)}px ${FONT}`;
        const x = sx(p.x);
        const y = sy(p.y) - u * 0.5 * k;
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.strokeText(p.text, x, y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, x, y);
      }
      ctx.globalAlpha = 1;

      const capY = sy(HAND_Y) - 0.05 * k;
      const ready = j.phase === "ready";
      const pulse = 0.75 + 0.25 * Math.sin(fx.clock * 6);
      for (const hand of [0, 1] as Hand[]) {
        const side = hand ? 1 : -1;
        const x = Math.min(W - 34, Math.max(34, sx(side * CATCH_X) + side * 0.36 * k));
        const hot = ready ? hand === 1 : zone[hand];
        const label = hot && !ready ? "now" : opts.touch ? "tap" : hand ? "→" : "←";
        keycap(x, capY, label, ready ? (hand ? pulse : 0.45) : hints * (hot ? 1 : 0.55), hot);
      }

      hud(j, fx);
      if (fx.flash > 0) {
        ctx.globalAlpha = fx.flash * 0.3;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    },
  };
}
