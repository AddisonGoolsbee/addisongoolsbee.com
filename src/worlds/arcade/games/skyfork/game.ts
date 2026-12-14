import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { think } from "./brain";
import { screen, type Press, type Screen } from "./frame";
import { darken, gem, keycap, lighten, poly, rounded, Shake, Shards, Spring, text, type Ctx } from "./paint";
import { BODY, FEATURES, GROUND, LIVES, Storm, STEP, W, type Event, type Runner } from "./sim";
import { sounds } from "./sound";

const KEYS: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  Space: "jump",
  KeyZ: "jump",
  ArrowUp: "jump",
  KeyW: "jump",
  Enter: "jump",
  KeyX: "dash",
  ShiftLeft: "dash",
  ShiftRight: "dash",
};

type Pop = { text: string; x: number; y: number; life: number; color: string; size: number };
type Banner = { title: string; line: string; left: number };

const CLOUDS = Array.from({ length: 7 }, (_, i) => ({ x: (i * 0.173 + 0.05) % 1, y: 0.25 + ((i * 37) % 10) / 14, r: 0.07 + ((i * 53) % 7) / 100, v: 0.008 + ((i * 29) % 5) / 400 }));
const HILLS = Array.from({ length: 11 }, (_, i) => 0.55 + 0.35 * Math.abs(Math.sin(i * 2.3 + 0.7)));

const buttons = (s: Screen) => {
  const r = Math.max(s.h * 0.085, 30);
  return { r, dash: { x: s.w - r * 1.3, y: s.h - r * 1.3 }, jump: { x: s.w - r * 3.6, y: s.h - r * 1.2 } };
};

const mount: ArcadeMount = (root, host) =>
  screen(
    root,
    host,
    {
      id: "skyfork",
      label: "Two runners racing for sparks under a lightning storm",
      keys: KEYS,
      tap: (x, y, s) => {
        const b = buttons(s);
        if (Math.hypot(x - b.dash.x, y - b.dash.y) < b.r * 1.15) return "dash";
        if (x > s.w / 2) return "jump";
        return x < s.w / 4 ? "left" : "right";
      },
    },
    (c: Screen) => {
      let game = new Storm(Date.now() % 100000, think);
      let best = host.best();
      let bestBefore = best;
      let acc = 0;
      let clock = 0;
      let overAt = 0;
      let flash = 0;
      let flashColor: string = palette.cream;
      let dashQueued = false;
      let jumpQueued = false;
      let tags = 3;
      let resultPop = new Spring(0, 0, 260, 15);
      let lastEnd: Extract<Event, { kind: "end" }> | null = null;
      const held: string[] = [];
      const pops: Pop[] = [];
      const banner = new Spring(0, 0, 220, 14);
      let bannerText: Banner | null = null;
      const hearts = Array.from({ length: LIVES }, () => new Spring(1, 1, 300, 12));
      const bar = { me: new Spring(1, 1, 400, 10), rival: new Spring(1, 1, 400, 10) };
      const shake = new Shake(c.calm);
      const shards = new Shards(700);

      const kx = () => c.w / W;
      const groundY = () => c.h * 0.83;
      const topY = () => c.h * 0.15;
      const ky = () => (groundY() - topY()) / GROUND;
      const X = (x: number) => x * kx();
      const Y = (y: number) => topY() + y * ky();
      const Z = (z: number) => groundY() - z * ky();
      const ui = () => Math.max(c.u, 0.8);

      const pop = (s: string, x: number, y: number, color: string, size = 20, life = 1) => pops.push({ text: s, x, y, life, color, size });
      const show = (title: string, line: string, left = 2.6) => {
        bannerText = { title, line, left };
        banner.x = 0;
        banner.target = 1;
      };
      const runnerOf = (who: "me" | "rival") => (who === "me" ? game.me : game.rival);
      const head = (r: Runner) => Z(r.z + BODY + 2);

      const play = (e: Event) => {
        const u = c.u;
        if (e.kind === "storm") {
          const f = FEATURES.find((x) => x.storm === e.storm);
          show(`Storm ${e.storm}  ·  first to ${game.target}`, e.fresh && f ? (e.storm === 1 ? f.line : `New: ${f.name}. ${f.line}`) : e.fresh ? "Faster bolts, sharper rival" : "Again: beat the rival this time");
          tags = 3;
          sounds.storm();
        } else if (e.kind === "swell") {
          show("The storm swells", "More bolts, closer together", 1.8);
          sounds.storm();
        } else if (e.kind === "pour") {
          show("Downpour", "Bolts come in pairs and shed more", 1.8);
          sounds.storm();
        } else if (e.kind === "charge") sounds.charge();
        else if (e.kind === "bolt") sounds.crackle();
        else if (e.kind === "strike") {
          const near = Math.max(0, 1 - Math.abs(game.me.x - e.x) / 30);
          flash = c.calm ? 0 : 0.25 + near * 0.35;
          flashColor = palette.cream;
          shake.hit((3 + near * 9) * u);
          shards.burst(X(e.x), groundY(), 14, [palette.gold, palette.cream, palette.crystal], 300 * u, 6 * u, 260 * u);
          if (e.rod) pop(e.rod === "me" ? "Rod +4" : "Rival's rod +4", X(runnerOf(e.rod).x), head(runnerOf(e.rod)) - 20 * u, e.rod === "me" ? palette.gold : palette.berry, 24);
          sounds.strike(near);
        } else if (e.kind === "stun") {
          const r = runnerOf(e.who);
          if (e.who === "me") {
            flash = c.calm ? 0 : 0.6;
            flashColor = palette.berry;
            shake.hit(12 * u);
            pop(e.drop ? `Stunned  −${e.drop}` : "Stunned", X(r.x), head(r) - 10 * u, palette.berry, 26, 1.4);
            bar.me.kick(-8);
          } else {
            pop(e.drop ? `Zapped!  −${e.drop}` : "Zapped!", X(r.x), head(r) - 10 * u, palette.seafoam, 24, 1.3);
            bar.rival.kick(-8);
          }
          shards.burst(X(r.x), Z(r.z + BODY * 0.6), 10, [palette.crystal, palette.cream], 220 * u, 4 * u, 120 * u);
          sounds.stun(e.who === "me");
        } else if (e.kind === "spark") {
          const r = runnerOf(e.who);
          const air = e.worth > 1;
          if (e.who === "me") {
            pop(air ? "+2 air" : "+1", X(e.x), head(r) - 6 * u, palette.gold, air ? 24 : 20, 0.8);
            bar.me.kick(6);
          } else {
            pop(`+${e.worth}`, X(e.x), head(r) - 6 * u, palette.berry, 18, 0.7);
            bar.rival.kick(6);
          }
          shards.burst(X(e.x), Z(e.h), air ? 9 : 6, [palette.gold, palette.cream], 160 * u, 4 * u, 120 * u);
          sounds.spark(e.who === "me", r.sparks, air);
        } else if (e.kind === "lantern") sounds.lantern();
        else if (e.kind === "lanternPick") {
          const mine = e.who === "me";
          pop(mine ? "Lantern +3" : "Rival lantern +3", X(e.x), Z(e.h) - 24 * u, mine ? palette.gold : palette.berry, 26, 1.2);
          shards.burst(X(e.x), Z(e.h), 18, [palette.gold, palette["gold-hi"], palette.cream], 280 * u, 6 * u, 160 * u);
          if (mine) {
            shake.hit(5 * u);
            bar.me.kick(10);
          } else bar.rival.kick(10);
          sounds.lanternPick(mine);
        } else if (e.kind === "jump") {
          const r = runnerOf(e.who);
          shards.burst(X(r.x), groundY(), 4, [palette.seafoam, palette.moonlit], 90 * u, 3 * u, 40 * u);
          if (e.who === "me") sounds.jump();
        } else if (e.kind === "hop") {
          if (e.who === "me") {
            pop("Over!", X(game.me.x), head(game.me) - 8 * u, palette.seafoam, 22, 0.9);
            sounds.hop();
          }
        } else if (e.kind === "dash") {
          const r = runnerOf(e.who);
          shards.burst(X(r.x), groundY(), 8, [palette.moonlit, palette.seafoam], 160 * u, 3 * u, 60 * u);
          if (e.who === "me") sounds.dash();
        } else if (e.kind === "gust") {
          show("Gust", e.dir === 1 ? "Wind from the left" : "Wind from the right", 1.2);
          sounds.gust();
        } else if (e.kind === "ball") sounds.ball();
        else if (e.kind === "hail") sounds.hail();
        else if (e.kind === "rod") sounds.rod();
        else if (e.kind === "rodPick") {
          const r = runnerOf(e.who);
          pop(e.who === "me" ? "Rod! Stand near a bolt" : "Rival has a rod", X(r.x), head(r) - 10 * u, palette.gold, 20, 1.4);
          sounds.rod();
        } else if (e.kind === "end") {
          lastEnd = e;
          resultPop = new Spring(0, 1, 260, 15);
          if (e.won) sounds.win();
          else sounds.lose();
        } else if (e.kind === "life") {
          hearts[e.lives]?.kick(-14);
          shake.hit(6 * u);
        } else if (e.kind === "over") {
          host.submit(game.score);
          best = host.best();
          overAt = clock;
        }
      };

      const dir = (): -1 | 0 | 1 => {
        const last = held[held.length - 1];
        return last === "left" ? -1 : last === "right" ? 1 : 0;
      };

      const figure = (ctx: Ctx, r: Runner, color: string) => {
        const u = c.u;
        const s = (BODY * ky()) / 1.45;
        const x = X(r.x);
        const y = Z(r.z);
        const line = Math.max(2, 2.8 * u);
        const stunned = r.stun > 0;
        const body = stunned ? lighten(darken(color, 0.25), 0.15) : color;
        if (r.z > 0) {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = palette.ink;
          ctx.beginPath();
          ctx.ellipse(x, groundY() + 3 * u, s * 0.35 * Math.max(0.4, 1 - r.z / 30), 4 * u, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(r.facing, 1);
        if (stunned) ctx.rotate(-1.2 + Math.sin(clock * 30) * (c.calm ? 0 : 0.05));
        if (r.dash > 0) ctx.scale(1.35, 0.85);
        const air = r.z > 0;
        const run = Math.abs(r.vx) > 1 && !stunned && !air ? Math.sin(clock * 18) : 0;
        const tuck = air ? 0.12 * s : 0;
        poly(ctx, [[-0.2 * s, -tuck], [-0.05 * s, -tuck], [-0.02 * s + run * 0.12 * s, -0.42 * s], [-0.18 * s + run * 0.12 * s, -0.42 * s]], darken(color, 0.4), line);
        poly(ctx, [[0.05 * s, -tuck], [0.2 * s, -tuck], [0.16 * s - run * 0.12 * s, -0.42 * s], [0.02 * s - run * 0.12 * s, -0.42 * s]], darken(color, 0.4), line);
        const arm = air ? -1.35 : -0.75 - run * 0.1;
        poly(ctx, [[0.18 * s, -0.9 * s], [0.3 * s, -0.9 * s], [0.42 * s, arm * s], [0.32 * s, arm * s - 0.04 * s]], darken(color, 0.2), line);
        poly(ctx, [[-0.3 * s, -0.38 * s], [0.3 * s, -0.38 * s], [0.22 * s, -1.0 * s], [-0.22 * s, -1.0 * s]], body, line);
        poly(ctx, [[0.3 * s, -0.38 * s], [0.22 * s, -1.0 * s], [0.06 * s, -1.0 * s], [0.1 * s, -0.38 * s]], lighten(body, 0.2));
        gem(ctx, 0.02 * s, -1.24 * s, 0.26 * s, lighten(body, 0.45), 7, 0.3, line);
        poly(ctx, [[0.06 * s, -1.3 * s], [0.25 * s, -1.28 * s], [0.23 * s, -1.17 * s], [0.06 * s, -1.2 * s]], palette.ink);
        if (r.rod) {
          poly(ctx, [[-0.05 * s, -1.5 * s], [0.05 * s, -1.5 * s], [0.05 * s, -2.2 * s], [-0.05 * s, -2.2 * s]], palette.gold, line * 0.8);
          gem(ctx, 0, -2.25 * s, 0.12 * s, palette["gold-hi"], 5, 0, line * 0.6);
        }
        ctx.restore();
        if (stunned && !c.calm) {
          for (let i = 0; i < 3; i++) {
            const a = clock * 7 + (i * Math.PI * 2) / 3;
            gem(ctx, x + Math.cos(a) * s * 0.5, y - s * 1.6 + Math.sin(a) * s * 0.15, 6 * u, palette.gold, 5, a);
          }
        }
        if (tags > 0) {
          ctx.globalAlpha = Math.min(1, tags);
          const tag = r.who === "me" ? "You" : "Rival";
          text(ctx, tag, x, y - s * 1.85, 17 * ui(), r.who === "me" ? palette.seafoam : palette.berry, "center", 700);
          ctx.globalAlpha = 1;
        }
      };

      const cloud = (ctx: Ctx, x: number, y: number, r: number, fill: string, line: number) => {
        const pts: [number, number][] = [];
        for (let i = 0; i <= 8; i++) {
          const a = Math.PI + (i / 8) * Math.PI;
          const k = i % 2 ? 0.78 : 1;
          pts.push([x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * k]);
        }
        pts.push([x + r * 1.2, y + r * 0.35], [x - r * 1.2, y + r * 0.35]);
        poly(ctx, pts, fill, line);
        poly(ctx, [[x - r * 0.9, y - r * 0.55], [x + r * 0.2, y - r * 0.9], [x + r * 0.6, y - r * 0.35], [x - r * 0.4, y - r * 0.2]], lighten(fill, 0.12));
      };

      const drawWorld = (ctx: Ctx) => {
        const { w, h, u } = c;
        const line = Math.max(2, 2.5 * u);
        const gy = groundY();
        ctx.fillStyle = palette.abyss;
        ctx.fillRect(0, 0, w, h);
        const hill: [number, number][] = [[0, gy]];
        HILLS.forEach((k, i) => hill.push([(i / (HILLS.length - 1)) * w, gy - k * h * 0.16]));
        hill.push([w, gy]);
        poly(ctx, hill, palette.night);
        const far: [number, number][] = [[0, gy]];
        HILLS.forEach((k, i) => far.push([((i + 0.5) / (HILLS.length - 1)) * w, gy - (1.3 - k) * h * 0.09]));
        far.push([w, gy]);
        poly(ctx, far, darken(palette.dusk, 0.35));
        const pour = game.poured ? 1 : game.swelled ? 0.6 : 0.3;
        if (game.phase === "storm" || game.phase === "result") {
          ctx.strokeStyle = palette.lagoon;
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          const wind = game.gust && game.gust.warn <= 0 ? game.gust.dir * 0.25 : 0.06;
          const n = Math.round(40 + 80 * pour);
          for (let i = 0; i < n; i++) {
            const rx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
            const ry = (Math.abs((Math.sin(i * 78.233) * 12543.123) % 1) + clock * (1.1 + (i % 3) * 0.2)) % 1;
            const x0 = ((rx + ry * wind) % 1) * w;
            const y0 = topY() + ry * (gy - topY());
            ctx.moveTo(x0, y0);
            ctx.lineTo(x0 + wind * 30 * u, y0 + 16 * u);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        const g = game.gust;
        if (g) {
          ctx.strokeStyle = palette.seafoam;
          ctx.lineWidth = 3 * u;
          for (let i = 0; i < (g.warn > 0 ? 5 : 14); i++) {
            const yy = topY() + (((i * 37) % 100) / 100) * (gy - topY());
            const xx = (((clock * (g.warn > 0 ? 0.3 : 1.4) * g.dir + i * 0.137) % 1) + 1) % 1;
            ctx.globalAlpha = g.warn > 0 ? 0.35 : 0.6;
            ctx.beginPath();
            ctx.moveTo(xx * w, yy);
            ctx.lineTo(xx * w - g.dir * 80 * u, yy);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        for (const b of game.bolts) {
          const striking = b.strike > 0;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          const layers: [string, number][] = striking ? [[palette.gold, 11 * u], [palette.cream, 4 * u]] : [[palette.ink, 6 * u], [palette.crystal, 3.5 * u]];
          for (const [color, width] of layers) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.globalAlpha = striking ? Math.min(1, b.strike * 5) : 0.95;
            ctx.beginPath();
            for (const [x0, y0, x1, y1] of b.segs) {
              ctx.moveTo(X(x0), Y(y0));
              ctx.lineTo(X(x1), Y(y1));
            }
            for (const t of b.tips) {
              ctx.moveTo(X(t.ox), Y(t.oy));
              ctx.lineTo(X(t.x), Y(t.y));
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          if (!striking) for (const t of b.tips) gem(ctx, X(t.x), Y(t.y), 5 * u, palette.cream, 4, clock * 9);
        }
        poly(ctx, [[0, gy], [w, gy], [w, h], [0, h]], palette.turquoise, line);
        for (let i = 0; i < 9; i++) poly(ctx, [[(i / 9) * w, gy + 16 * u], [((i + 0.5) / 9) * w, gy + 16 * u], [((i + 0.3) / 9) * w, gy + 26 * u]], palette["turquoise-deep"]);
        for (const b of game.bolts) {
          if (b.strike > 0 || !b.tips.length) continue;
          const low = b.tips.reduce((a, t) => (t.y > a.y ? t : a));
          const frac = low.y / GROUND;
          if (frac <= 0.4) continue;
          const px = low.x + (low.vx * (GROUND - low.y)) / Math.max(1, low.vy);
          ctx.globalAlpha = Math.min(0.9, (frac - 0.4) * 2);
          ctx.fillStyle = palette.berry;
          ctx.beginPath();
          ctx.ellipse(X(px), gy + 6 * u, 7 * kx(), 6 * u, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        for (const hl of game.hail) {
          const k = Math.max(0, 1 - hl.warn / hl.fall);
          ctx.globalAlpha = 0.25 + k * 0.5;
          ctx.fillStyle = palette.ink;
          ctx.beginPath();
          ctx.ellipse(X(hl.x), gy + 6 * u, (6 + k * 10) * u, 5 * u, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          gem(ctx, X(hl.x), topY() + k * (gy - topY()) - 8 * u, 9 * u, palette.starlight, 6, hl.x, line * 0.8);
        }
        for (const rod of game.rods) {
          if (rod.life < 1.5 && Math.floor(clock * 8) % 2) continue;
          poly(ctx, [[X(rod.x) - 4 * u, gy], [X(rod.x) + 4 * u, gy], [X(rod.x) + 4 * u, gy - 60 * u], [X(rod.x) - 4 * u, gy - 60 * u]], palette.gold, line);
          gem(ctx, X(rod.x), gy - 66 * u, 10 * u, palette["gold-hi"], 5, clock * 2, line * 0.8);
        }
        for (const l of game.lanterns) {
          const lx = X(l.x);
          const ly = Z(l.h) + Math.sin(clock * 3 + l.id) * 4 * u;
          const r = 16 * u;
          ctx.strokeStyle = palette.ink;
          ctx.lineWidth = 2 * u;
          ctx.beginPath();
          ctx.moveTo(lx, ly - r * 1.4);
          ctx.lineTo(lx - l.vx * 1.5 * u, ly - r * 3);
          ctx.stroke();
          poly(ctx, [[lx - r * 0.6, ly - r * 1.25], [lx + r * 0.6, ly - r * 1.25], [lx + r * 0.4, ly - r * 0.95], [lx - r * 0.4, ly - r * 0.95]], palette["gold-deep"], line * 0.8);
          gem(ctx, lx, ly, r, palette.gold, 6, Math.PI / 6, line);
          gem(ctx, lx, ly, r * 0.45, palette.cream, 6, Math.PI / 6);
        }
        for (const s of game.sparks) {
          if (s.life < 1.2 && Math.floor(clock * 10) % 2) continue;
          const falling = s.y < GROUND;
          const r = (falling ? 11 : 9) * u;
          gem(ctx, X(s.x), Y(s.y) - (falling ? 0 : r), r, s.wait > 0 ? palette["gold-lo"] : palette.gold, 4, clock * 3 + s.x, 2.2 * u);
          if (falling) gem(ctx, X(s.x), Y(s.y), r * 0.4, palette.cream, 4, clock * 3 + s.x);
        }
        figure(ctx, game.rival, palette.berry);
        figure(ctx, game.me, palette.lagoon);
        for (const b of game.balls) {
          if (b.warn > 0) {
            if (Math.floor(clock * 10) % 2) continue;
            const ex = b.dir === 1 ? 18 * u : w - 18 * u;
            poly(ctx, [[ex, gy - 40 * u], [ex + b.dir * 14 * u, gy - 26 * u], [ex, gy - 12 * u]], palette.crystal, line);
            continue;
          }
          const jit = c.calm ? 0 : Math.sin(clock * 40) * 2 * u;
          gem(ctx, X(b.x), gy - 16 * u + jit, 16 * u, palette.crystal, 7, clock * 12, line);
          gem(ctx, X(b.x), gy - 16 * u + jit, 7 * u, palette.cream, 5, -clock * 9);
        }
        shards.draw(ctx);
        const cy = topY();
        const lit = game.bolts.some((b) => b.strike > 0);
        const sky = lit ? lighten(palette.dusk, 0.35) : palette.dusk;
        for (const cl of CLOUDS) {
          const x = (((cl.x + clock * cl.v) % 1.3) - 0.15) * w;
          cloud(ctx, x, cy * (0.75 + cl.y * 0.35), cl.r * w * 0.7, darken(sky, 0.15), 0);
        }
        const pts: [number, number][] = [[0, 0], [w, 0], [w, cy * 0.7]];
        for (let i = 12; i >= 0; i--) pts.push([(i / 12) * w, cy * (0.65 + 0.25 * Math.abs(Math.sin(i * 1.7 + clock * 0.3)))]);
        pts.push([0, cy * 0.7]);
        poly(ctx, pts, sky, line);
        for (const ch of game.charges) {
          const k = 1 - ch.left / ch.max;
          const x = X(ch.x);
          const r = (26 + 18 * k) * u;
          cloud(ctx, x, cy * 0.95, r, lighten(palette.dusk, 0.15 + 0.45 * k), line);
          if (Math.floor(clock * 20) % 2 || c.calm) {
            ctx.strokeStyle = palette.crystal;
            ctx.lineWidth = 3 * u;
            ctx.beginPath();
            for (let i = -1; i <= 1; i++) {
              ctx.moveTo(x + i * r * 0.5, cy * 0.95 + r * 0.35);
              ctx.lineTo(x + i * r * 0.5 + 5 * u, cy * 0.95 + r * 0.35 + 10 * u * k);
            }
            ctx.stroke();
          }
        }
        for (const p of pops) {
          ctx.globalAlpha = Math.min(1, p.life * 3);
          const y = p.y - (1 - Math.min(1, p.life)) * 30 * u;
          ctx.lineWidth = 5 * ui();
          ctx.strokeStyle = palette.ink;
          ctx.lineJoin = "round";
          ctx.font = `700 ${Math.round(p.size * ui())}px Fredoka, Nunito, ui-rounded, sans-serif`;
          ctx.textAlign = "center";
          ctx.strokeText(p.text, p.x, y);
          text(ctx, p.text, p.x, y, p.size * ui(), p.color, "center", 700);
          ctx.globalAlpha = 1;
        }
      };

      const drawHud = (ctx: Ctx) => {
        const { w, h } = c;
        const u = ui();
        for (let i = 0; i < LIVES; i++) {
          const r = 11 * u * Math.max(0, hearts[i].x);
          gem(ctx, 26 * u + i * 30 * u, 26 * u, r, i < game.lives ? palette.berry : darken(palette.dusk, 0.4), 4, Math.PI / 4, 2 * u);
        }
        text(ctx, `Storm ${game.storm}`, 26 * u + LIVES * 30 * u, 26 * u, 20 * u, palette.starlight, "left", 600);
        text(ctx, String(game.score), w - 22 * u, 28 * u, 30 * u, palette.gold, "right", 700);
        const bw = Math.min(w * 0.46, 340 * u);
        const bx = w / 2 - bw / 2;
        const by = 54 * u;
        const bh = 22 * u;
        rounded(ctx, bx, by, bw, bh, bh / 2, palette["turquoise-deep"], 2.5 * u);
        const half = bw / 2;
        const mine = Math.min(1, game.me.sparks / game.target);
        const theirs = Math.min(1, game.rival.sparks / game.target);
        if (mine > 0) rounded(ctx, bx, by - (bar.me.x - 1) * 4 * u, Math.max(bh, half * mine), bh, bh / 2, palette.lagoon);
        if (theirs > 0) rounded(ctx, bx + bw - Math.max(bh, half * theirs), by - (bar.rival.x - 1) * 4 * u, Math.max(bh, half * theirs), bh, bh / 2, palette.berry);
        ctx.fillStyle = palette.moonlit;
        ctx.fillRect(w / 2 - 1.5 * u, by - 4 * u, 3 * u, bh + 8 * u);
        text(ctx, `You ${game.me.sparks}`, bx - 10 * u, by + bh / 2, 18 * u, palette.seafoam, "right", 700);
        text(ctx, `${game.rival.sparks} Rival`, bx + bw + 10 * u, by + bh / 2, 18 * u, palette.berry, "left", 700);
        text(ctx, `first to ${game.target}`, w / 2, by + bh + 14 * u, 14 * u, palette.starlight, "center", 600);
        if (c.touch && game.phase === "storm") {
          const b = buttons(c);
          ctx.globalAlpha = game.me.cool > 0 ? 0.35 : 0.85;
          gem(ctx, b.dash.x, b.dash.y, b.r, palette.moonlit, 8, Math.PI / 8, 2.5 * u);
          text(ctx, "Dash", b.dash.x, b.dash.y, 15 * u, palette.ink, "center", 700);
          ctx.globalAlpha = 0.5;
          gem(ctx, b.jump.x, b.jump.y, b.r * 0.8, palette.seafoam, 8, Math.PI / 8, 2.5 * u);
          text(ctx, "Jump", b.jump.x, b.jump.y, 14 * u, palette.ink, "center", 700);
          poly(ctx, [[w * 0.1, h - b.r * 1.2], [w * 0.1 + b.r * 0.8, h - b.r * 1.8], [w * 0.1 + b.r * 0.8, h - b.r * 0.6]], palette.moonlit, 2 * u);
          poly(ctx, [[w * 0.4, h - b.r * 1.2], [w * 0.4 - b.r * 0.8, h - b.r * 1.8], [w * 0.4 - b.r * 0.8, h - b.r * 0.6]], palette.moonlit, 2 * u);
          ctx.globalAlpha = 1;
        }
        if (bannerText && banner.x > 0.02) {
          const pw = Math.min(w * 0.9, 520 * u);
          const y = h * 0.28 + (1 - banner.x) * 30 * u;
          ctx.globalAlpha = Math.min(1, banner.x);
          rounded(ctx, w / 2 - pw / 2, y, pw, 66 * u, 22 * u, palette.moonlit, 3 * u);
          text(ctx, bannerText.title, w / 2, y + 22 * u, 22 * u, palette.turquoise, "center", 600);
          text(ctx, bannerText.line, w / 2, y + 47 * u, 15 * u, palette.ink, "center", 500);
          ctx.globalAlpha = 1;
        }
        if (game.phase === "result" && lastEnd && resultPop.x > 0.02) {
          const e = lastEnd;
          card(ctx, resultPop.x, e.won ? `You take storm ${game.storm}` : "The rival takes it", `${e.mine} to ${e.theirs}${e.bonus ? `  ·  bonus +${e.bonus}` : ""}`, e.won ? "Next storm coming" : game.lives > 0 ? `${game.lives} ${game.lives === 1 ? "life" : "lives"} left` : "Out of lives");
        }
        if (game.phase === "ready") {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = palette.space;
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
          text(ctx, "Skyfork", w / 2, h * 0.3, 64 * u, palette.gold, "center", 600);
          text(ctx, "Beat the rival to the sparks the lightning sheds", w / 2, h * 0.39, 18 * u, palette.starlight, "center", 500);
          if (c.touch) {
            text(ctx, "Hold the left side to run, tap the right to jump", w / 2, h * 0.5, 16 * u, palette.moonlit, "center", 600);
          } else {
            const rows: [string[], string][] = [[["←", "→"], "run"], [["Space"], "jump: catch sparks in the air for 2"], [["X"], "dash"]];
            rows.forEach(([caps, does], i) => {
              const y = h * 0.48 + i * 40 * u;
              let x = w / 2 - 130 * u;
              for (const cap of caps) x += keycap(ctx, cap, x, y, u) + 6 * u;
              text(ctx, does, w / 2 - 130 * u + 110 * u, y, 16 * u, palette.moonlit, "left", 600);
            });
          }
          if (best > 0) text(ctx, `Best ${best}`, w / 2, h * 0.67, 16 * u, palette.seafoam, "center", 600);
          text(ctx, c.touch ? "Tap to start" : "Space to start", w / 2, h * 0.74, 20 * u, palette.gold, "center", 700);
        }
        if (game.phase === "over") {
          const fresh = game.score > bestBefore;
          card(ctx, 1, String(game.score), `${fresh ? "New best!" : `Best ${best}`}  ·  reached storm ${game.best}`, clock - overAt > 1.2 ? (c.touch ? "Tap to run again" : "Space to run again") : "");
        }
        if (flash > 0) {
          ctx.globalAlpha = flash * 0.4;
          ctx.fillStyle = flashColor;
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
        }
      };

      const card = (ctx: Ctx, scale: number, title: string, line: string, foot: string) => {
        const { w, h } = c;
        const u = ui();
        const pw = Math.min(w * 0.8, 420 * u);
        const ph = 156 * u;
        ctx.save();
        ctx.translate(w / 2, h * 0.47);
        ctx.scale(scale, scale);
        rounded(ctx, -pw / 2, -ph / 2, pw, ph, 24 * u, palette.moonlit);
        text(ctx, title, 0, -ph / 2 + 40 * u, 32 * u, palette.ink, "center", 700);
        text(ctx, line, 0, -ph / 2 + 80 * u, 17 * u, palette.turquoise, "center", 600);
        if (foot) {
          ctx.beginPath();
          ctx.roundRect(-pw / 2, ph / 2 - 44 * u, pw, 44 * u, [0, 0, 24 * u, 24 * u]);
          ctx.fillStyle = palette.turquoise;
          ctx.fill();
          text(ctx, foot, 0, ph / 2 - 22 * u, 17 * u, palette.moonlit, "center", 600);
        }
        ctx.restore();
      };

      const restart = () => {
        game = new Storm(Date.now() % 100000, think);
        bestBefore = best;
        lastEnd = null;
        for (const h of hearts) h.x = h.target = 1;
        host.legend(false);
        game.begin();
      };

      return {
        frame(dt) {
          clock += dt;
          acc = Math.min(0.25, acc + dt);
          while (acc >= STEP) {
            acc -= STEP;
            game.step({ dir: dir(), dash: dashQueued, jump: jumpQueued });
            dashQueued = false;
            jumpQueued = false;
            for (const e of game.take()) play(e);
          }
          if (game.phase === "storm") tags = Math.max(0, tags - dt);
          for (const p of pops) p.life -= dt;
          pops.splice(0, pops.length, ...pops.filter((p) => p.life > 0));
          if (bannerText && (bannerText.left -= dt) <= 0) banner.target = 0;
          banner.step(dt);
          resultPop.step(dt);
          bar.me.step(dt);
          bar.rival.step(dt);
          for (const h of hearts) h.step(dt);
          flash = Math.max(0, flash - dt * 4);
          shake.step(dt);
          shards.step(dt);
          const { ctx } = c;
          ctx.save();
          ctx.translate(shake.x, shake.y);
          drawWorld(ctx);
          ctx.restore();
          drawHud(ctx);
        },
        press(p: Press) {
          if (p.action === "left" || p.action === "right") {
            const i = held.indexOf(p.action);
            if (i >= 0) held.splice(i, 1);
            if (p.down) held.push(p.action);
          }
          if (!p.down) return;
          if (game.phase === "ready") {
            if (p.action === "jump" || c.touch) game.begin();
            return;
          }
          if (game.phase === "over") {
            if (clock - overAt > 1.2 && (p.action === "jump" || c.touch)) restart();
            return;
          }
          if (p.action === "dash") dashQueued = true;
          if (p.action === "jump") jumpQueued = true;
        },
        pause() {
          held.length = 0;
          host.legend(true);
        },
        resume() {
          host.legend(false);
        },
        veil() {
          const { ctx, w, h } = c;
          const u = ui();
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = palette.space;
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
          text(ctx, "Paused", w / 2, h * 0.2, 44 * u, palette.moonlit, "center", 600);
        },
        busy: () => game.phase === "storm" || game.phase === "result",
        data: () => {
          const g = game;
          const bolts = g.bolts
            .filter((b) => b.tips.length && b.strike <= 0)
            .map((b) => {
              const low = b.tips.reduce((a, t) => (t.y > a.y ? t : a));
              const px = low.x + (low.vx * (GROUND - low.y)) / Math.max(1, low.vy);
              return `${Math.round(px)}:${Math.round((low.y / GROUND) * 100)}`;
            });
          return {
            state: g.phase,
            score: g.score,
            sparks: g.me.sparks,
            rival: g.rival.sparks,
            target: g.target,
            storm: g.storm,
            lives: g.lives,
            stunned: g.me.stun > 0 ? 1 : 0,
            x: Math.round(g.me.x),
            z: Math.round(g.me.z),
            cool: g.me.cool > 0 ? 1 : 0,
            bolts: bolts.join(" "),
            loot: g.sparks.map((s) => `${Math.round(s.x)}:${Math.round(GROUND - s.y)}`).join(" "),
            lanterns: g.lanterns.map((l) => `${Math.round(l.x)}:${Math.round(l.h)}:${Math.sign(l.vx)}`).join(" "),
            balls: g.balls.map((b) => `${Math.round(b.x)}:${b.dir}:${b.warn > 0 ? 1 : 0}`).join(" "),
            hail: g.hail.map((h) => Math.round(h.x)).join(" "),
            rods: g.rods.map((r) => Math.round(r.x)).join(" "),
          };
        },
      };
    },
  );

export default mount;
