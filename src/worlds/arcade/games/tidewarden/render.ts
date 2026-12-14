import { palette, ramps } from "../../../../palette";
import { BEACON_BLAST, BEACON_R, HULL_MAX, BOMBS_MAX, PICKUP_LIFE, SHARD_LIFE, SHARDS_PER_MULT, TELEGRAPH, type Event, type Foe, type Kind, type Rock, type Sim } from "./sim";

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];

export const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";

const COLOR: Record<Kind, string> = {
  drifter: palette.go,
  darter: palette.gold,
  orbiter: palette.plum,
  hunter: palette.berry,
  splitter: palette.portal,
  warden: palette["plum-deep"],
};
const SIDES: Record<Kind, number> = { drifter: 6, darter: 3, orbiter: 5, hunter: 4, splitter: 8, warden: 10 };
const LOOK = 1.25;
const TIDES: [number, number, number][] = [[0.175, 0.2, 22], [0.825, 0.783, 18], [0.525, 0.5, 14]];

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
const light = (c: string, t: number) => mix(c, palette.cream, t);
const dark = (c: string, t: number) => mix(c, palette.space, t);

function path(ctx: Ctx, pts: Pt[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function facet(ctx: Ctx, pts: Pt[], fill: string) {
  path(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = fill;
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

function outline(ctx: Ctx, pts: Pt[], w: number) {
  path(ctx, pts);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = w;
  ctx.lineJoin = "round";
  ctx.stroke();
}

export function gem(ctx: Ctx, x: number, y: number, r: number, color: string, sides: number, turn: number, line = 2.2) {
  const pts: Pt[] = [];
  for (let i = 0; i < sides; i++) {
    const a = turn + (i / sides) * Math.PI * 2;
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  for (let i = 0; i < sides; i++) {
    const mid = turn + ((i + 0.5) / sides) * Math.PI * 2;
    const shade = Math.cos(mid + Math.PI * 0.75);
    facet(ctx, [[x, y], pts[i], pts[(i + 1) % sides]], shade > 0 ? light(color, shade * 0.35) : dark(color, -shade * 0.3));
  }
  if (line > 0) outline(ctx, pts, line);
}

function star(ctx: Ctx, x: number, y: number, r: number, color: string, turn: number) {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = turn + (i / 10) * Math.PI * 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  for (let i = 0; i < 10; i++) facet(ctx, [[x, y], pts[i], pts[(i + 1) % 10]], i % 2 ? dark(color, 0.12) : light(color, 0.3));
  outline(ctx, pts, 2.2);
}

function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 600) {
  ctx.font = `${weight} ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function ring(ctx: Ctx, x: number, y: number, r: number, color: string, w: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  spin: number;
  color: string;
}
interface Wave {
  x: number;
  y: number;
  r: number;
  max: number;
  life: number;
  color: string;
}
interface Float {
  x: number;
  y: number;
  s: string;
  life: number;
  color: string;
}

export interface View {
  events(es: Event[], s: Sim): void;
  frame(ctx: Ctx, cw: number, ch: number, s: Sim, dt: number, demo: boolean): void;
  layout(cw: number, ch: number, s: Sim): { k: number; ox: number; oy: number };
  reset(): void;
}

export function createView(calm: boolean): View {
  const sparks: Spark[] = [];
  const waves: Wave[] = [];
  const floats: Float[] = [];
  let shake = 0;
  let flash = 0;
  let flashColor: string = palette.berry;
  let banner = { title: "", n: 0, life: 0, top: "" };
  let clock = 0;

  const burst = (x: number, y: number, n: number, color: string, speed: number) => {
    for (let i = 0; i < n && sparks.length < 400; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.35, max: 0.85, size: 3 + Math.random() * 4, spin: Math.random() * 6, color });
    }
  };

  const layout = (cw: number, ch: number, s: Sim) => {
    const k = Math.min(cw / s.w, ch / s.h);
    return { k, ox: (cw - s.w * k) / 2, oy: (ch - s.h * k) / 2 };
  };

  return {
    layout,
    reset() {
      sparks.length = waves.length = floats.length = 0;
      shake = flash = 0;
      banner.life = 0;
    },
    events(es, s) {
      for (const e of es) {
        if (e.kind === "kill") {
          burst(e.x, e.y, e.foe === "warden" ? 60 : 12, COLOR[e.foe], e.foe === "warden" ? 360 : 220);
          waves.push({ x: e.x, y: e.y, r: 4, max: e.foe === "warden" ? 140 : 34, life: 0.3, color: light(COLOR[e.foe], 0.4) });
          if (e.points) floats.push({ x: e.x, y: e.y - 10, s: e.mult > 1 ? `${e.points} ×${e.mult}` : String(e.points), life: 0.8, color: e.mult > 1 ? palette.gold : palette.cream });
          if (e.foe === "warden") shake = Math.max(shake, 16);
          else shake = Math.max(shake, 2.5);
        } else if (e.kind === "hurt") burst(e.x, e.y, 3, palette.cream, 120);
        else if (e.kind === "hit") {
          shake = Math.max(shake, 12);
          flash = 1;
          flashColor = palette.berry;
          burst(e.x, e.y, 22, palette.cream, 300);
          waves.push({ x: e.x, y: e.y, r: 6, max: 110, life: 0.35, color: palette.berry });
          floats.push({ x: e.x, y: e.y - 26, s: e.hull > 0 ? `hull ${e.hull}` : "breached", life: 1.1, color: palette.berry });
        } else if (e.kind === "pickup") {
          const c = e.drop === "hull" ? palette.seafoam : e.drop === "power" ? palette.moon : palette.crystal;
          if (e.drop === "shard") continue;
          waves.push({ x: e.x, y: e.y, r: 6, max: 46, life: 0.3, color: c });
          floats.push({ x: e.x, y: e.y - 18, s: e.drop === "hull" ? "+hull" : e.drop === "power" ? `power ${s.player.power}` : "+bomb", life: 0.9, color: c });
        } else if (e.kind === "bomb") {
          shake = Math.max(shake, 10);
          waves.push({ x: e.x, y: e.y, r: 10, max: 270, life: 0.45, color: palette.crystal });
        } else if (e.kind === "boom") {
          shake = Math.max(shake, 7);
          waves.push({ x: e.x, y: e.y, r: 8, max: e.r, life: 0.3, color: palette.berry });
          burst(e.x, e.y, 18, palette.berry, 260);
        } else if (e.kind === "phase" && e.phase > 0) banner = { title: e.title, n: e.phase + 1, life: 2.6, top: `Wave ${e.phase + 1}` };
        else if (e.kind === "formation") banner = { title: e.title, n: 0, life: 2.2, top: "Incoming" };
        else if (e.kind === "shard") {
          burst(e.x, e.y, 3, palette.gold, 90);
          floats.push({ x: e.x, y: e.y - 12, s: `+${10 * e.mult}`, life: 0.5, color: palette["gold-hi"] });
        } else if (e.kind === "beacon") waves.push({ x: e.x, y: e.y, r: BEACON_R * 2, max: BEACON_R, life: 0.5, color: palette.seafoam });
        else if (e.kind === "lit") {
          shake = Math.max(shake, 9);
          flash = Math.max(flash, 0.4);
          flashColor = palette.seafoam;
          waves.push({ x: e.x, y: e.y, r: 10, max: BEACON_BLAST, life: 0.5, color: palette.seafoam });
          waves.push({ x: e.x, y: e.y, r: 4, max: BEACON_BLAST * 0.6, life: 0.4, color: palette.gold });
          burst(e.x, e.y, 30, palette.seafoam, 320);
          floats.push({ x: e.x, y: e.y - 30, s: `Beacon lit  +${e.points}`, life: 1.4, color: palette.seafoam });
        } else if (e.kind === "dim") {
          burst(e.x, e.y, 10, palette.dusk, 120);
          floats.push({ x: e.x, y: e.y - 20, s: "beacon lost", life: 1, color: palette.dusk });
        } else if (e.kind === "chip") burst(e.x, e.y, 3, palette.moon, 90);
        else if (e.kind === "combo") floats.push({ x: s.player.x, y: s.player.y - 34, s: `×${e.mult}`, life: 0.9, color: palette.gold });
        else if (e.kind === "fade") burst(e.x, e.y, 4, palette.dusk, 60);
      }
      if (calm) {
        shake = 0;
        flash = 0;
      }
    },
    frame(ctx, cw, ch, s, dt, demo) {
      clock += dt;
      const { k, ox, oy } = layout(cw, ch, s);
      ctx.fillStyle = palette.space;
      ctx.fillRect(0, 0, cw, ch);
      const sx = shake ? (Math.random() - 0.5) * shake * 2 : 0;
      const sy = shake ? (Math.random() - 0.5) * shake * 2 : 0;
      shake = Math.max(0, shake - dt * 40);
      ctx.save();
      ctx.translate(ox + sx * k, oy + sy * k);
      ctx.scale(k, k);
      ctx.beginPath();
      ctx.rect(0, 0, s.w, s.h);
      ctx.clip();
      ctx.fillStyle = palette.night;
      ctx.fillRect(0, 0, s.w, s.h);
      ctx.strokeStyle = palette.dusk;
      ctx.lineWidth = 2;
      for (const [sx, sy, sp] of TIDES) {
        for (let i = 0; i < 4; i++) {
          const r = ((clock * sp + i * 90) % 360) + 10;
          ctx.globalAlpha = 0.5 * (1 - r / 370);
          ring(ctx, sx * s.w, sy * s.h, r, palette.dusk, 2.5);
        }
      }
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1.5;
      for (let x = 50; x < s.w; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s.h);
        ctx.stroke();
      }
      for (let y = 50; y < s.h; y += 50) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s.w, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (const r of s.rocks) drawRock(ctx, r);

      if (s.beacon) {
        const b = s.beacon;
        const pulse = calm ? 0 : Math.sin(clock * 5) * 3;
        ctx.globalAlpha = 0.16 + 0.3 * b.charge;
        ctx.beginPath();
        ctx.arc(b.x, b.y, BEACON_R, 0, Math.PI * 2);
        ctx.fillStyle = palette.lagoon;
        ctx.fill();
        ctx.globalAlpha = 1;
        const blink = b.life < 3 && Math.sin(clock * 16) < 0;
        ring(ctx, b.x, b.y, BEACON_R + pulse, blink ? palette.dusk : palette.seafoam, 3);
        ctx.beginPath();
        ctx.arc(b.x, b.y, BEACON_R + 8, -Math.PI / 2, -Math.PI / 2 + b.charge * Math.PI * 2);
        ctx.strokeStyle = palette.gold;
        ctx.lineWidth = 6;
        ctx.stroke();
        gem(ctx, b.x, b.y, 16 + 6 * b.charge, b.charge > 0 ? palette.seafoam : palette.lagoon, 6, clock * (1 + 4 * b.charge), 2.5);
        gem(ctx, b.x, b.y, 6, palette.cream, 4, -clock * 3, 0);
        const left = Math.max(0, b.life);
        ctx.beginPath();
        ctx.arc(b.x, b.y, BEACON_R - 6, -Math.PI / 2, -Math.PI / 2 + (left / 14) * Math.PI * 2);
        ctx.strokeStyle = palette["turquoise-deep"];
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      for (const m of s.mines) {
        const t = 1 - m.fuse / 1.15;
        ctx.globalAlpha = 0.18 + 0.3 * t;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * t, 0, Math.PI * 2);
        ctx.fillStyle = palette.berry;
        ctx.fill();
        ctx.globalAlpha = 1;
        ring(ctx, m.x, m.y, m.r, palette.berry, 2.5 + (Math.sin(clock * 30) > 0 ? 1.5 : 0));
      }

      for (const pk of s.pickups) {
        if (pk.kind === "shard") {
          if (pk.life < 1 && Math.sin(clock * 24) < 0) continue;
          const g = 0.7 + 0.3 * Math.min(1, pk.life / SHARD_LIFE);
          gem(ctx, pk.x, pk.y, 10 * g, palette.gold, 4, clock * 4 + pk.id, 2);
          continue;
        }
        const blink = pk.life < 2.5 && !pk.pulled && Math.sin(clock * 18) < 0;
        if (blink) continue;
        const bob = Math.sin(clock * 4 + pk.id) * 2;
        const c = pk.kind === "hull" ? palette.seafoam : pk.kind === "power" ? palette.moon : palette.crystal;
        if (pk.kind === "power") star(ctx, pk.x, pk.y + bob, 13, c, clock * 2 + pk.id);
        else gem(ctx, pk.x, pk.y + bob, 10, c, pk.kind === "hull" ? 4 : 6, clock * 2 + pk.id, 2);
        if (pk.kind === "hull") {
          ctx.fillStyle = palette.ink;
          ctx.fillRect(pk.x - 1.5, pk.y + bob - 5, 3, 10);
          ctx.fillRect(pk.x - 5, pk.y + bob - 1.5, 10, 3);
        }
        if (!pk.pulled) {
          ctx.globalAlpha = 0.5;
          ring(ctx, pk.x, pk.y + bob, 15, c, 1.5);
          ctx.globalAlpha = 1;
          const left = pk.life / PICKUP_LIFE;
          ctx.beginPath();
          ctx.arc(pk.x, pk.y + bob, 15, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
          ctx.strokeStyle = c;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }

      for (const f of s.foes) drawFoe(ctx, f);

      for (const b of s.bolts) {
        gem(ctx, b.x, b.y, b.r + 1.5, palette.berry, 6, clock * 6, 1.5);
        gem(ctx, b.x, b.y, b.r * 0.45, palette.cream, 4, 0, 0);
      }
      ctx.lineCap = "round";
      for (const b of s.shots) {
        ctx.strokeStyle = palette.seafoam;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018);
        ctx.stroke();
      }

      const p = s.player;
      if (!s.over && !(p.invuln > 0 && Math.sin(clock * 40) < 0)) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.facing);
        ctx.scale(LOOK, LOOK);
        const nose: Pt = [16, 0];
        const lw: Pt = [-11, -12];
        const rw: Pt = [-11, 12];
        const tail: Pt = [-5, 0];
        facet(ctx, [nose, lw, tail], ramps.teal[2]);
        facet(ctx, [nose, tail, rw], ramps.teal[6]);
        facet(ctx, [[6, 0], [-2, -4], [-2, 4]], palette.cream);
        outline(ctx, [nose, lw, tail, rw], 2.4);
        ctx.restore();
        if (p.invuln > 0) {
          ctx.globalAlpha = 0.5;
          ring(ctx, p.x, p.y, 26, palette.seafoam, 2);
          ctx.globalAlpha = 1;
        }
      }

      for (const sp of sparks) {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.92;
        sp.vy *= 0.92;
        sp.life -= dt;
        sp.spin += dt * 8;
        ctx.globalAlpha = Math.max(0, sp.life / sp.max);
        gem(ctx, sp.x, sp.y, sp.size, sp.color, 3, sp.spin, 0);
      }
      ctx.globalAlpha = 1;
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
      for (const w of waves) {
        w.life -= dt;
        w.r += (w.max - w.r) * Math.min(1, dt * 14);
        ctx.globalAlpha = Math.max(0, w.life / 0.4);
        ring(ctx, w.x, w.y, w.r, w.color, 3);
      }
      ctx.globalAlpha = 1;
      for (let i = waves.length - 1; i >= 0; i--) if (waves[i].life <= 0) waves.splice(i, 1);
      for (const f of floats) {
        f.life -= dt;
        f.y -= dt * 36;
        ctx.globalAlpha = Math.min(1, f.life * 2.5);
        ctx.lineWidth = 4;
        ctx.strokeStyle = palette.ink;
        ctx.font = `700 15px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeText(f.s, f.x, f.y);
        text(ctx, f.s, f.x, f.y, 15, f.color, "center", 700);
      }
      ctx.globalAlpha = 1;
      for (let i = floats.length - 1; i >= 0; i--) if (floats[i].life <= 0) floats.splice(i, 1);

      if (flash > 0) {
        ctx.globalAlpha = flash * 0.3;
        ctx.fillStyle = flashColor;
        ctx.fillRect(0, 0, s.w, s.h);
        ctx.globalAlpha = 1;
        flash = Math.max(0, flash - dt * 4);
      }
      ctx.restore();

      if (demo) return;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(k, k);
      hud(ctx, s, clock);
      if (banner.life > 0) {
        banner.life -= dt;
        const t = Math.min(1, (2.6 - banner.life) * 5, banner.life * 3);
        const pop = calm ? 1 : 0.6 + 0.4 * t + Math.sin(Math.min(1, (2.6 - banner.life) * 4) * Math.PI) * 0.1;
        ctx.globalAlpha = Math.max(0, t);
        ctx.save();
        ctx.translate(s.w / 2, s.h * 0.3);
        ctx.scale(pop, pop);
        ctx.beginPath();
        ctx.roundRect(-190, -40, 380, 80, 24);
        ctx.fillStyle = palette.turquoise;
        ctx.fill();
        text(ctx, banner.top, 0, -14, 16, palette.seafoam, "center", 700);
        text(ctx, banner.title, 0, 12, 28, palette.moonlit);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },
  };
}

function drawRock(ctx: Ctx, r: Rock) {
  const n = 9;
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.x;
    const k = 0.86 + 0.14 * Math.abs(Math.sin(i * 2.7 + r.y));
    pts.push([r.x + Math.cos(a) * r.r * k, r.y + Math.sin(a) * r.r * k]);
  }
  for (let i = 0; i < n; i++) {
    const mid = r.x + ((i + 0.5) / n) * Math.PI * 2;
    const shade = Math.cos(mid + Math.PI * 0.75);
    facet(ctx, [[r.x - r.r * 0.15, r.y - r.r * 0.15], pts[i], pts[(i + 1) % n]], shade > 0.3 ? palette.dusk : shade > -0.3 ? dark(palette.dusk, 0.25) : dark(palette.dusk, 0.5));
  }
  outline(ctx, pts, 3);
}

function drawFoe(ctx: Ctx, f0: Foe) {
  const f = { ...f0, r: f0.r * LOOK };
  const c = f.flash > 0 ? palette.cream : COLOR[f.kind];
  if (f.wake > 0) {
    const t = 1 - f.wake / TELEGRAPH;
    ctx.globalAlpha = 0.35 + 0.4 * t;
    ctx.setLineDash([6, 6]);
    ring(ctx, f.x, f.y, f.r * (2.4 - 1.4 * Math.min(1, t)), COLOR[f.kind], 2.5);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    return;
  }
  const turn = f.kind === "hunter" ? f.heading : f.kind === "darter" ? f.heading : f.age * (f.kind === "orbiter" ? 2 : f.kind === "warden" ? 0.4 : 1);
  if (f.kind === "darter" && f.aim > 0) {
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x + Math.cos(f.heading) * 240, f.y + Math.sin(f.heading) * 240);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  if (f.kind === "hunter") {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.heading);
    const pts: Pt[] = [[f.r * 1.5, 0], [-f.r, -f.r], [-f.r * 0.4, 0], [-f.r, f.r]];
    facet(ctx, [pts[0], pts[1], pts[2]], light(c, 0.2));
    facet(ctx, [pts[0], pts[2], pts[3]], dark(c, 0.2));
    outline(ctx, pts, 2.2);
    ctx.restore();
  } else gem(ctx, f.x, f.y, f.r, c, SIDES[f.kind], turn, f.kind === "warden" ? 3 : 2.2);
  if (f.kind === "orbiter" || f.kind === "warden") gem(ctx, f.x, f.y, f.r * 0.42, palette.berry, 6, -turn, 1.6);
  if (f.kind === "splitter") gem(ctx, f.x, f.y, f.r * 0.45, palette.go, 6, -turn, 1.6);
  if (f.kind === "warden") {
    ctx.fillStyle = palette.ink;
    ctx.fillRect(f.x - 40, f.y - f.r - 16, 80, 8);
    ctx.fillStyle = palette.berry;
    ctx.fillRect(f.x - 39, f.y - f.r - 15, 78 * (f.hp / f.max), 6);
  }
}

function hud(ctx: Ctx, s: Sim, clock: number) {
  const p = s.player;
  ctx.lineWidth = 5;
  ctx.strokeStyle = palette.ink;
  ctx.font = `600 30px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const score = s.score.toLocaleString("en-US");
  ctx.strokeText(score, 18, 28);
  text(ctx, score, 18, 28, 30, palette.cream, "left");
  if (s.mult > 1) {
    const m = `×${s.mult}`;
    ctx.font = `700 22px ${FONT}`;
    ctx.strokeText(m, 18, 60);
    text(ctx, m, 18, 60, 22, palette.gold, "left", 700);
    ctx.fillStyle = palette.ink;
    ctx.fillRect(56, 56, 64, 8);
    ctx.fillStyle = palette.gold;
    ctx.fillRect(57, 57, 62 * Math.max(0, s.comboT / 2.6), 6);
  }
  const into = s.combo % SHARDS_PER_MULT;
  for (let i = 0; i < SHARDS_PER_MULT; i++) gem(ctx, 26 + i * 15, 86, 5, i < into ? palette.gold : palette.dusk, 4, 0, 1.4);
  if (s.lit) {
    ctx.font = `700 16px ${FONT}`;
    ctx.textAlign = "left";
    ctx.lineWidth = 4;
    ctx.strokeText(`${s.lit} lit`, 18, 112);
    text(ctx, `${s.lit} lit`, 18, 112, 16, palette.seafoam, "left", 700);
  }
  for (let i = 0; i < HULL_MAX; i++) {
    const x = s.w - 24 - i * 26;
    const on = i < p.hull;
    const low = p.hull === 1 && on && Math.sin(clock * 12) < 0;
    gem(ctx, x, 26, 10, on ? (low ? palette.berry : palette.lagoon) : palette.dusk, 6, Math.PI / 6, 2);
  }
  for (let i = 0; i < BOMBS_MAX; i++) {
    const x = s.w - 24 - i * 20;
    gem(ctx, x, 54, 6, i < p.bombs ? palette.crystal : palette.dusk, 4, 0, 1.6);
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < p.power ? palette.moon : palette.dusk;
    ctx.fillRect(s.w - 30 - i * 10, 70, 7, 7);
  }
  const t = Math.floor(s.t);
  const clockText = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}  ·  wave ${s.phase + 1}`;
  ctx.font = `600 16px ${FONT}`;
  ctx.textAlign = "center";
  ctx.lineWidth = 4;
  ctx.strokeText(clockText, s.w / 2, 24);
  text(ctx, clockText, s.w / 2, 24, 16, palette.seafoam);
}
