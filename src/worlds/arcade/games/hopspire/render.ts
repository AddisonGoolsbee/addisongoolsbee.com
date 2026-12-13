import { BACKDROP, BELL, CAMPS, campSpot, sectionAt, SECTIONS, SPARKS } from "./mountain";
import { gripLeft, LEG, type Rig } from "./rig";
import type { Point, Shape, Terrain } from "./terrain";
import { C, css, hash, mix, RIM, ROCK, type RGB } from "./look";

export const VIEW = 16;
const CELL = 2.6;

export interface Camera {
  x: number;
  y: number;
  width: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: RGB;
}

export interface Frame {
  rig: Rig;
  cam: Camera;
  time: number;
  particles: Particle[];
  trail: number[] | null;
  trailShow: number;
  bellRing: number;
  calm: boolean;
  drumPulse: Map<Shape, number>;
  sparks: Set<number>;
  camp: number;
  campFlash: number;
  carried: number | null;
}

const bounds = (pts: readonly Point[]) => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
};

const rockAt = (y: number) => {
  const i = sectionAt(y);
  const next = Math.min(SECTIONS.length - 1, i + 1);
  const span = next === i ? 1 : SECTIONS[next].from - SECTIONS[i].from;
  const t = next === i ? 0 : Math.max(0, (y - SECTIONS[next].from + 4) / 4);
  return span > 0 ? mix(ROCK[i], ROCK[next], Math.min(1, t)) : ROCK[i];
};

export function createRenderer(canvas: HTMLCanvasElement, terrain: Terrain) {
  const ctx = canvas.getContext("2d")!;
  const rock = terrain.shapes.filter((s) => s.mat === "rock").map((s) => ({ s, b: bounds(s.points) }));
  const special = terrain.shapes.filter((s) => s.mat !== "rock").map((s) => ({ s, b: bounds(s.points) }));
  const backdrop = bounds(BACKDROP);
  const stars = Array.from({ length: 140 }, (_, i) => ({ x: hash(i, 1), y: hash(i, 2), z: 0.02 + hash(i, 3) * 0.12, r: hash(i, 4) }));
  const spires = Array.from({ length: 9 }, (_, i) => ({ x: -140 + i * 34 + hash(i, 7) * 20, h: 40 + hash(i, 8) * 90, w: 8 + hash(i, 9) * 10 }));
  let w = 1;
  let h = 1;
  let dpr = 1;
  let scale = 1;
  let cam: Camera = { x: 0, y: 0, width: VIEW };

  const sx = (x: number) => (x - cam.x) * scale + w / 2;
  const sy = (y: number) => h / 2 - (y - cam.y) * scale;
  const path = (pts: readonly Point[]) => {
    ctx.moveTo(sx(pts[0][0]), sy(pts[0][1]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(sx(pts[i][0]), sy(pts[i][1]));
    ctx.closePath();
  };
  const visible = (b: { x0: number; y0: number; x1: number; y1: number }, pad = 1) => {
    const hw = w / 2 / scale + pad;
    const hh = h / 2 / scale + pad;
    return b.x1 > cam.x - hw && b.x0 < cam.x + hw && b.y1 > cam.y - hh && b.y0 < cam.y + hh;
  };

  function lattice(dark: number, vary: number, tint: (y: number) => RGB) {
    const hw = w / 2 / scale + CELL;
    const hh = h / 2 / scale + CELL;
    const i0 = Math.floor((cam.x - hw) / CELL);
    const i1 = Math.ceil((cam.x + hw) / CELL);
    const j0 = Math.floor((cam.y - hh) / CELL);
    const j1 = Math.ceil((cam.y + hh) / CELL);
    const step = Math.max(1, Math.ceil((i1 - i0) / 40));
    const g = CELL * step;
    const pt = (i: number, j: number): Point => [i * CELL + (hash(i, j, 1) - 0.5) * g * 0.7, j * CELL + (hash(i, j, 2) - 0.5) * g * 0.7];
    for (let i = i0 - (i0 % step); i <= i1; i += step)
      for (let j = j0 - (j0 % step); j <= j1; j += step) {
        const a = pt(i, j);
        const b = pt(i + step, j);
        const c = pt(i + step, j + step);
        const d = pt(i, j + step);
        const base = tint(j * CELL);
        for (const [k, tri] of [
          [0, [a, b, c]],
          [1, [a, c, d]],
        ] as [number, Point[]][]) {
          const shade = dark * (1 - vary + hash(i, j, 3 + k) * vary * 1.6 + (k ? vary * 0.25 : 0));
          ctx.fillStyle = css(base, shade);
          ctx.beginPath();
          path(tri);
          ctx.fill();
        }
      }
  }

  function sky(f: Frame) {
    const top = Math.min(1, Math.max(0, cam.y / 200));
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, css(mix(C.night, C.space, top * 0.8)));
    g.addColorStop(1, css(mix(mix(C.dusk, C.night, 0.55), C.space, top * 0.7)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const par = f.calm ? 0 : 1;
    for (const s of stars) {
      const px = (((s.x * w * 1.3 - cam.x * scale * s.z * par) % (w * 1.3)) + w * 1.3) % (w * 1.3) - w * 0.15;
      const py = (((s.y * h * 1.3 + cam.y * scale * s.z * par) % (h * 1.3)) + h * 1.3) % (h * 1.3) - h * 0.15;
      const tw = f.calm ? 1 : 0.6 + 0.4 * Math.sin(f.time * (1 + s.r * 2) + s.r * 40);
      ctx.fillStyle = css(C.starlight, 1, (0.25 + s.r * 0.6) * tw * (0.5 + top * 0.5));
      const r = (0.6 + s.r * 1.2) * dpr;
      ctx.fillRect(px - r / 2, py - r / 2, r, r);
    }
    const pz = f.calm ? 0 : 0.02;
    const px = w * 0.8 - cam.x * scale * pz;
    const py = h * 0.26;
    const pr = Math.min(w, h) * 0.11;
    const ring = (back: boolean) => {
      ctx.strokeStyle = css(mix(C.lagoon, C.night, 0.6), 0.4);
      ctx.lineWidth = pr * 0.09;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.7, pr * 0.38, -0.32, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
      ctx.stroke();
    };
    ring(true);
    const N = 10;
    const inner = (i: number): Point => {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      return [px + Math.cos(a) * pr * 0.55, py + Math.sin(a) * pr * 0.55];
    };
    const outer = (i: number): Point => {
      const a = (i / N) * Math.PI * 2;
      return [px + Math.cos(a) * pr, py + Math.sin(a) * pr];
    };
    const facet = (pts: Point[], a: number, k: number) => {
      const lit = Math.max(0, Math.cos(a + 2.4)) * k;
      ctx.fillStyle = css(mix(mix(mix(C.night, C["plum-deep"], 0.7), C.portal, 0.04 + 0.3 * lit), C.night, 0.4));
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.closePath();
      ctx.fill();
    };
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      facet([outer(i), outer(i + 1), inner(i)], a, 0.8);
      facet([inner(i), outer(i + 1), inner(i + 1)], a + Math.PI / N, 0.95);
      facet([[px, py], inner(i), inner(i + 1)], a + Math.PI / N, 1);
    }
    ring(false);
    const fz = f.calm ? 0 : 0.25;
    const fs = scale * 0.45;
    for (const sp of spires) {
      const bx = w / 2 + (sp.x - cam.x * fz) * fs;
      const base = h / 2 + (cam.y * fz + 30) * fs;
      if (base - sp.h * fs > h) continue;
      ctx.fillStyle = css(mix(C.night, C.dusk, 0.3), 0.75);
      ctx.beginPath();
      ctx.moveTo(bx - sp.w * fs, h);
      ctx.lineTo(bx - sp.w * fs * 0.5, base - sp.h * fs * 0.7);
      ctx.lineTo(bx, base - sp.h * fs);
      ctx.lineTo(bx + sp.w * fs * 0.6, base - sp.h * fs * 0.6);
      ctx.lineTo(bx + sp.w * fs, h);
      ctx.fill();
    }
  }

  function terrainLayer(f: Frame) {
    const far = cam.width > 40;
    if (visible(backdrop, 2)) {
      ctx.save();
      ctx.beginPath();
      path(BACKDROP);
      if (far) {
        ctx.fillStyle = css(mix(rockAt(100), C.night, 0.45), 0.34);
        ctx.fill();
      } else {
        ctx.clip();
        lattice(0.34, 0.12, (y) => mix(rockAt(y), C.night, 0.45));
      }
      ctx.restore();
    }
    const shown = rock.filter((r) => visible(r.b));
    if (shown.length) {
      if (far)
        for (const r of shown) {
          ctx.fillStyle = css(rockAt((r.b.y0 + r.b.y1) / 2));
          ctx.beginPath();
          path(r.s.points);
          ctx.fill();
        }
      else {
        ctx.save();
        ctx.beginPath();
        for (const r of shown) path(r.s.points);
        ctx.clip();
        lattice(1, 0.22, rockAt);
        ctx.restore();
      }
      ctx.lineWidth = Math.max(1.5, scale * 0.09);
      ctx.lineCap = "round";
      for (const r of shown) {
        const color = RIM[sectionAt(r.b.y1)];
        ctx.strokeStyle = css(color, 1, 0.85);
        ctx.beginPath();
        const p = r.s.points;
        for (let i = 0; i < p.length; i++) {
          const [ax, ay] = p[i];
          const [bx, by] = p[(i + 1) % p.length];
          const len = Math.hypot(bx - ax, by - ay);
          if (len === 0 || (ax - bx) / len < 0.55) continue;
          ctx.moveTo(sx(ax), sy(ay));
          ctx.lineTo(sx(bx), sy(by));
        }
        ctx.stroke();
      }
    }
    for (const { s, b } of special) {
      if (!visible(b)) continue;
      if (s.mat === "ice") {
        const big = b.x1 - b.x0 > 6;
        ctx.save();
        ctx.beginPath();
        path(s.points);
        ctx.fillStyle = css(mix(C.crystal, C.night, big ? 0.72 : 0.25), 1, big ? 0.95 : 0.6);
        ctx.fill();
        ctx.strokeStyle = css(C.starlight, 1, big ? 0.5 : 0.9);
        ctx.lineWidth = Math.max(1, scale * 0.06);
        ctx.stroke();
        ctx.clip();
        ctx.fillStyle = css(C.starlight, 1, big ? 0.08 : 0.3);
        const span = b.x1 - b.x0 + (b.y1 - b.y0);
        const g = f.calm ? 0.4 : (f.time * 0.15 + b.x0 * 0.05) % 1;
        for (let k = 0; k < (big ? 5 : 1); k++) {
          const mx = b.x0 - (b.y1 - b.y0) + span * ((g + k * 0.21) % 1);
          ctx.beginPath();
          ctx.moveTo(sx(mx), sy(b.y0));
          ctx.lineTo(sx(mx + 0.6), sy(b.y0));
          ctx.lineTo(sx(mx + 0.6 + (b.y1 - b.y0)), sy(b.y1));
          ctx.lineTo(sx(mx + (b.y1 - b.y0)), sy(b.y1));
          ctx.fill();
        }
        ctx.restore();
      } else {
        const pulse = f.drumPulse.get(s) ?? 0;
        ctx.fillStyle = css(C["plum-deep"]);
        ctx.beginPath();
        path(s.points);
        ctx.fill();
        const cx = (b.x0 + b.x1) / 2;
        const half = (b.x1 - b.x0) / 2;
        const bulge = 0.18 + pulse * 0.35;
        ctx.fillStyle = css(mix(C.berry, C.gold, pulse * 0.6));
        ctx.beginPath();
        ctx.moveTo(sx(b.x0), sy(b.y1));
        ctx.quadraticCurveTo(sx(cx), sy(b.y1 + bulge * (f.calm ? 0.5 : 1)), sx(b.x1), sy(b.y1));
        ctx.lineTo(sx(b.x1 - 0.15), sy(b.y1 - 0.18));
        ctx.lineTo(sx(b.x0 + 0.15), sy(b.y1 - 0.18));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = css(C.gold);
        for (const x of [cx - half * 0.7, cx, cx + half * 0.7]) ctx.fillRect(sx(x) - scale * 0.06, sy(b.y0 + 0.1), scale * 0.12, scale * 0.12);
      }
    }
  }

  function bell(f: Frame) {
    const [bx, by] = BELL;
    if (!visible({ x0: bx - 3, x1: bx + 3, y0: by - 3, y1: by + 3 }, 2)) return;
    const swing = f.calm ? 0 : Math.sin(f.time * 1.6) * 0.06 + Math.sin(f.time * 9) * f.bellRing * 0.35;
    const glow = ctx.createRadialGradient(sx(bx), sy(by), 0, sx(bx), sy(by), scale * (3 + f.bellRing * 2));
    glow.addColorStop(0, css(C.gold, 1, 0.35 + f.bellRing * 0.3));
    glow.addColorStop(1, css(C.gold, 1, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx(bx) - scale * 6, sy(by) - scale * 6, scale * 12, scale * 12);
    ctx.save();
    ctx.translate(sx(bx), sy(by + 1.1));
    ctx.rotate(swing);
    const s = scale;
    const shape: [number, number, RGB][] = [
      [-0.5, 0, C.gold],
      [0.5, 0, C["gold-deep"]],
    ];
    for (const [side, , color] of shape) {
      ctx.fillStyle = css(color);
      ctx.beginPath();
      ctx.moveTo(0, 0.25 * s);
      ctx.lineTo(side * 0.7 * s, 0.6 * s);
      ctx.lineTo(side * 1.0 * s, 1.7 * s);
      ctx.lineTo(side * 1.35 * s, 2.1 * s);
      ctx.lineTo(0, 2.1 * s);
      ctx.fill();
    }
    ctx.fillStyle = css(C.moon);
    ctx.beginPath();
    ctx.arc(0, 2.25 * s, 0.22 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function sparks(f: Frame) {
    for (const [i, [x, y]] of SPARKS.entries()) {
      if (!visible({ x0: x - 1, x1: x + 1, y0: y - 1, y1: y + 1 })) continue;
      const got = f.sparks.has(i);
      const pulse = f.calm ? 1 : 0.8 + 0.2 * Math.sin(f.time * 3 + i);
      const r = scale * (got ? 0.18 : 0.34) * pulse;
      if (!got) {
        const glow = ctx.createRadialGradient(sx(x), sy(y), 0, sx(x), sy(y), scale * 1.1);
        glow.addColorStop(0, css(C.gold, 1, 0.45));
        glow.addColorStop(1, css(C.gold, 1, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(sx(x) - scale * 1.2, sy(y) - scale * 1.2, scale * 2.4, scale * 2.4);
      }
      ctx.save();
      ctx.translate(sx(x), sy(y));
      ctx.rotate(f.calm ? 0 : f.time * 0.6 + i);
      ctx.fillStyle = css(got ? C.muted : C.gold, 1, got ? 0.5 : 1);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const d = k % 2 ? r * 0.32 : r;
        if (k) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        else ctx.moveTo(d, 0);
      }
      ctx.fill();
      ctx.restore();
    }
  }

  function lanterns(f: Frame) {
    for (let i = 1; i < CAMPS.length; i++) {
      const [x, y] = campSpot(CAMPS[i]);
      const px = Math.min(CAMPS[i].x1 - 0.3, x + 1.1);
      if (!visible({ x0: px - 1, x1: px + 1, y0: y, y1: y + 2.4 })) continue;
      const lit = i <= f.camp;
      const now = i === f.camp ? f.campFlash : 0;
      ctx.fillStyle = css(C.ink);
      ctx.fillRect(sx(px) - scale * 0.05, sy(y + 1.9), scale * 0.1, scale * 1.9);
      ctx.fillRect(sx(px) - scale * 0.05, sy(y + 1.9), scale * 0.45, scale * 0.1);
      const lx = px + 0.4;
      const ly = y + 1.45 + (f.calm ? 0 : Math.sin(f.time * 2 + i) * 0.04);
      const r = scale * (0.22 + now * 0.25);
      ctx.fillStyle = css(lit ? C.gold : C.dusk);
      ctx.beginPath();
      ctx.moveTo(sx(lx), sy(ly) - r * 1.3);
      ctx.lineTo(sx(lx) + r, sy(ly));
      ctx.lineTo(sx(lx), sy(ly) + r * 1.3);
      ctx.lineTo(sx(lx) - r, sy(ly));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = css(C.ink);
      ctx.lineWidth = Math.max(1.5, scale * 0.06);
      ctx.stroke();
      if (lit) {
        ctx.fillStyle = css(C.cream);
        ctx.fillRect(sx(lx) - r * 0.25, sy(ly) - r * 0.5, r * 0.5, r);
      }
      if (now > 0) {
        ctx.strokeStyle = css(C.gold, 1, now);
        ctx.lineWidth = Math.max(2, scale * 0.08);
        ctx.beginPath();
        ctx.arc(sx(lx), sy(ly), scale * (0.6 + (1 - now) * 2.2), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function bubble(r: Rig, f: Frame) {
    if (f.carried === null) return;
    const u = f.carried;
    const wob = f.calm ? 0 : Math.sin(f.time * 9) * 0.05;
    ctx.strokeStyle = css(C.seafoam, 1, 0.9);
    ctx.fillStyle = css(C.lagoon, 1, 0.18);
    ctx.lineWidth = Math.max(2, scale * 0.08);
    ctx.beginPath();
    ctx.ellipse(sx(r.x), sy(r.y - 0.3), scale * (1.25 + wob), scale * (1.25 - wob), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = css(C.cream, 1, 0.8);
    ctx.beginPath();
    ctx.arc(sx(r.x - 0.5), sy(r.y + 0.3), scale * 0.16, 0, Math.PI * 2);
    ctx.fill();
    if (u < 0.15 && !f.calm) {
      ctx.strokeStyle = css(C.gold, 1, 1 - u / 0.15);
      ctx.beginPath();
      ctx.arc(sx(r.x), sy(r.y - 0.3), scale * (1.3 + u * 12), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function rider(r: Rig, f: Frame) {
    const g = gripLeft(r);
    const strain = g === null ? 0 : Math.max(0, 1 - g / 0.5);
    const shake = f.calm ? 0 : Math.sin(f.time * 75) * 0.035 * strain * scale;
    ctx.save();
    ctx.translate(sx(r.x) + shake * r.nx, sy(r.y));
    ctx.rotate(r.a);
    const s = scale;
    const Y = (y: number) => -y * s;
    const foot = -(LEG - r.squash);
    const peg = -0.42 + r.squash * 0.25;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = css(C.ink);
    ctx.lineWidth = 0.08 * s;
    ctx.beginPath();
    ctx.moveTo(0, Y(foot + 0.06));
    ctx.lineTo(0, Y(0.45));
    ctx.stroke();
    ctx.strokeStyle = css(mix(C.crystal, C.berry, strain));
    ctx.lineWidth = 0.05 * s;
    ctx.beginPath();
    const coilTop = peg - 0.04;
    const coilBot = foot + 0.12;
    const n = 7;
    ctx.moveTo(0, Y(coilBot));
    for (let i = 1; i <= n; i++) ctx.lineTo((i % 2 ? 0.1 : -0.1) * s, Y(coilBot + ((coilTop - coilBot) * i) / n));
    ctx.lineTo(0, Y(coilTop));
    ctx.stroke();
    ctx.fillStyle = css(C.ink);
    ctx.beginPath();
    ctx.ellipse(0, Y(foot + 0.04), 0.07 * s, 0.05 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = css(C.gold);
    ctx.lineWidth = 0.07 * s;
    ctx.beginPath();
    ctx.moveTo(-0.16 * s, Y(peg));
    ctx.lineTo(0.16 * s, Y(peg));
    ctx.moveTo(-0.24 * s, Y(0.45));
    ctx.lineTo(0.24 * s, Y(0.45));
    ctx.stroke();
    const knee = 0.15 + r.squash * 0.55;
    ctx.strokeStyle = css(C["plum-deep"]);
    ctx.lineWidth = 0.11 * s;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 0.12 * s, Y(peg + 0.03));
      ctx.lineTo(side * knee * s, Y((peg + 0.0) / 2 - 0.02));
      ctx.lineTo(side * 0.08 * s, Y(0.0));
    }
    ctx.stroke();
    const torso: [number, number][] = [
      [-0.2, 0.0],
      [0.2, 0.0],
      [0.24, 0.2],
      [0.18, 0.4],
      [-0.18, 0.4],
      [-0.24, 0.2],
    ];
    ctx.fillStyle = css(C.lagoon);
    ctx.beginPath();
    torso.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, Y(y)) : ctx.moveTo(x * s, Y(y))));
    ctx.fill();
    ctx.fillStyle = css(C["lagoon-deep"]);
    ctx.beginPath();
    ctx.moveTo(0, Y(0));
    ctx.lineTo(0.2 * s, Y(0));
    ctx.lineTo(0.24 * s, Y(0.2));
    ctx.lineTo(0.18 * s, Y(0.4));
    ctx.lineTo(0.02 * s, Y(0.4));
    ctx.fill();
    ctx.strokeStyle = css(C.lagoon);
    ctx.lineWidth = 0.08 * s;
    ctx.beginPath();
    ctx.moveTo(-0.17 * s, Y(0.36));
    ctx.lineTo(-0.24 * s, Y(0.45));
    ctx.moveTo(0.17 * s, Y(0.36));
    ctx.lineTo(0.24 * s, Y(0.45));
    ctx.stroke();
    const fright = r.mode === "air" && r.vy < -14;
    const head: [number, number][] = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      return [Math.cos(a) * 0.21, 0.64 + Math.sin(a) * 0.2];
    });
    ctx.fillStyle = css(C.paper);
    ctx.beginPath();
    head.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, Y(y)) : ctx.moveTo(x * s, Y(y))));
    ctx.fill();
    ctx.fillStyle = css(C["paper-dim"]);
    ctx.beginPath();
    ctx.moveTo(0, Y(0.44));
    head.slice(4).forEach(([x, y]) => ctx.lineTo(x * s, Y(y)));
    ctx.lineTo(head[0][0] * s, Y(head[0][1]));
    ctx.fill();
    ctx.fillStyle = css(fright ? C.berry : C.ink);
    ctx.beginPath();
    ctx.moveTo(-0.15 * s, Y(0.7));
    ctx.lineTo(0.17 * s, Y(0.72));
    ctx.lineTo(0.15 * s, Y(0.6));
    ctx.lineTo(-0.13 * s, Y(0.6));
    ctx.fill();
    ctx.fillStyle = css(C.crystal);
    ctx.fillRect(0.02 * s, Y(0.7), 0.07 * s, 0.05 * s);
    ctx.strokeStyle = css(C.ink);
    ctx.lineWidth = 0.035 * s;
    ctx.beginPath();
    ctx.moveTo(0.05 * s, Y(0.83));
    ctx.lineTo(0.12 * s, Y(1.0));
    ctx.stroke();
    ctx.fillStyle = css(fright && !f.calm && Math.floor(f.time * 10) % 2 ? C.berry : C.gold);
    ctx.beginPath();
    ctx.arc(0.12 * s, Y(1.0), 0.055 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function particles(f: Frame) {
    for (const p of f.particles) {
      const k = p.life / p.max;
      ctx.fillStyle = css(p.color, 1, Math.min(1, k * 1.4));
      const r = p.size * scale * (0.5 + k * 0.5);
      ctx.beginPath();
      ctx.moveTo(sx(p.x), sy(p.y) - r);
      ctx.lineTo(sx(p.x) + r, sy(p.y) + r * 0.7);
      ctx.lineTo(sx(p.x) - r, sy(p.y) + r * 0.7);
      ctx.fill();
    }
  }

  function trail(f: Frame) {
    const t = f.trail;
    if (!t || t.length < 4) return;
    const n = Math.floor((t.length / 2) * f.trailShow);
    ctx.lineWidth = Math.max(1.5, 2 * dpr);
    ctx.lineCap = "round";
    for (let i = 1; i < n; i++) {
      const x0 = t[i * 2 - 2] / 10;
      const y0 = t[i * 2 - 1] / 10;
      const x1 = t[i * 2] / 10;
      const y1 = t[i * 2 + 1] / 10;
      ctx.strokeStyle = css(y1 < y0 - 2 ? C.berry : C.gold, 1, 0.9);
      ctx.beginPath();
      ctx.moveTo(sx(x0), sy(y0));
      ctx.lineTo(sx(x1), sy(y1));
      ctx.stroke();
    }
  }

  return {
    resize(width: number, height: number, ratio: number) {
      dpr = ratio;
      w = Math.max(1, Math.round(width * ratio));
      h = Math.max(1, Math.round(height * ratio));
      canvas.width = w;
      canvas.height = h;
    },
    draw(f: Frame) {
      cam = f.cam;
      scale = w / cam.width;
      sky(f);
      terrainLayer(f);
      bell(f);
      sparks(f);
      lanterns(f);
      trail(f);
      particles(f);
      rider(f.rig, f);
      bubble(f.rig, f);
    },
    toScreen(x: number, y: number) {
      return [sx(x) / dpr, sy(y) / dpr];
    },
  };
}
