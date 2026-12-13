import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { screen, type Press, type Screen } from "./frame";
import { darken, gem, keycap, lighten, poly, ring, rounded, Shake, Shards, Spring, text, type Ctx } from "./paint";
import { Flinch, LIVES, MAX_LIVES, STAGES, STUN, type FlinchEvent, type Side } from "./rules";
import { sounds } from "./sound";

const KEYS: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  Space: "start",
  KeyZ: "start",
  Enter: "start",
};
const FASTEST = "arcade:flinch:fastest";
const COLORS = [palette.berry, palette.plum, palette.crystal, palette.go, palette.portal, palette["gold-lo"], palette.seafoam];

type Figure = { tilt: number; drawn: number; aim: number; twitch: number; color: string; head: number; down: boolean };
type Tracer = { from: Side | "me"; to: Side | "me"; life: number; color: string };
type Pop = { text: string; side: Side | "me"; life: number; color: string };

function duelist(ctx: Ctx, x: number, y: number, s: number, facing: 1 | -1, f: Figure, line: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  ctx.rotate(f.tilt);
  const c = f.color;
  const dark = darken(c, 0.45);
  poly(ctx, [[-0.22 * s, 0], [-0.08 * s, 0], [-0.04 * s, -0.4 * s], [-0.2 * s, -0.4 * s]], dark, line);
  poly(ctx, [[0.06 * s, 0], [0.2 * s, 0], [0.12 * s, -0.4 * s], [-0.02 * s, -0.4 * s]], dark, line);
  poly(ctx, [[-0.32 * s, -0.32 * s], [0.3 * s, -0.32 * s], [0.18 * s, -0.98 * s], [-0.2 * s, -0.98 * s]], c, line);
  poly(ctx, [[0.3 * s, -0.32 * s], [0.18 * s, -0.98 * s], [0.04 * s, -0.98 * s], [0.08 * s, -0.32 * s]], lighten(c, 0.22));
  const hy = -1.2 * s;
  const skin = lighten(c, 0.5);
  if (f.head === 0) gem(ctx, 0, hy, 0.26 * s, skin, 7, 0.2, line);
  else if (f.head === 1) poly(ctx, [[-0.24 * s, hy + 0.24 * s], [0.26 * s, hy + 0.24 * s], [0.02 * s, hy - 0.36 * s]], skin, line);
  else if (f.head === 2) poly(ctx, [[-0.24 * s, hy + 0.24 * s], [0.24 * s, hy + 0.24 * s], [0.2 * s, hy - 0.22 * s], [-0.2 * s, hy - 0.22 * s]], skin, line);
  else {
    gem(ctx, 0, hy, 0.24 * s, skin, 6, 0, line);
    poly(ctx, [[-0.4 * s, hy - 0.18 * s], [0.4 * s, hy - 0.18 * s], [0.2 * s, hy - 0.3 * s], [-0.2 * s, hy - 0.3 * s]], dark, line);
  }
  poly(ctx, [[0.04 * s, hy - 0.06 * s], [0.24 * s, hy - 0.04 * s], [0.22 * s, hy + 0.06 * s], [0.04 * s, hy + 0.05 * s]], palette.ink);
  ctx.translate(0.08 * s, -0.78 * s);
  ctx.rotate(0.9 - f.drawn * 0.9 + f.aim - f.twitch * 0.5);
  poly(ctx, [[0, -0.06 * s], [0.42 * s, -0.05 * s], [0.42 * s, 0.05 * s], [0, 0.06 * s]], c, line);
  poly(ctx, [[0.38 * s, -0.09 * s], [0.66 * s, -0.08 * s], [0.66 * s, 0.01 * s], [0.46 * s, 0.02 * s], [0.44 * s, 0.12 * s], [0.36 * s, 0.12 * s]], palette.ink);
  ctx.restore();
}

function burst(ctx: Ctx, x: number, y: number, r: number, color: string, spin: number) {
  const pts = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + spin;
    const rr = i % 2 ? r * 0.42 : r;
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr] as const;
  });
  poly(ctx, pts, color, Math.max(2, r * 0.06));
  gem(ctx, x, y, r * 0.34, palette.cream, 8, spin);
}

function crow(ctx: Ctx, x: number, y: number, s: number, flap: number) {
  const wy = Math.sin(flap) * 0.5 * s;
  poly(ctx, [[-0.6 * s, -wy], [0, 0.1 * s], [0.6 * s, -wy], [0, -0.15 * s]], palette.ink);
}

const mount: ArcadeMount = (root, host) =>
  screen(
    root,
    host,
    {
      id: "flinch",
      label: "A gunslinger between two rivals and a ridge",
      keys: KEYS,
      tap: (x, y, s) => (y < s.h * 0.55 && x > s.w * 0.33 && x < s.w * 0.67 ? "up" : x < s.w / 2 ? "left" : "right"),
    },
    (c: Screen) => {
      let game = new Flinch();
      let best = host.best();
      let bestBefore = best;
      let fastest = Number(localStorage.getItem(FASTEST)) || 0;
      let clock = 0;
      let beat = 0;
      let flash = 0;
      let flashColor: string = palette.gold;
      let since = 0;
      let overAt = 0;
      let pausedAt = 0;
      let stageShown = STAGES[0];
      const me: Figure = { tilt: 0, drawn: 0, aim: 0, twitch: 0, color: palette.lagoon, head: 3, down: false };
      let facing: 1 | -1 = 1;
      const rivals: Record<Side, Figure> = {
        left: { tilt: 0, drawn: 0, aim: 0, twitch: 0, color: COLORS[0], head: 0, down: false },
        right: { tilt: 0, drawn: 0, aim: 0, twitch: 0, color: COLORS[1], head: 1, down: false },
        up: { tilt: 0, drawn: 0, aim: 0, twitch: 0, color: COLORS[2], head: 2, down: false },
      };
      const flares = new Map<Side, { color: string; t: Spring; real: boolean; life: number }>();
      const tracers: Tracer[] = [];
      const pops: Pop[] = [];
      const crows: { x: number; y: number; dir: number; flap: number }[] = [];
      const banner = new Spring(0, 0, 220, 14);
      const cardPop = new Spring(0, 0, 260, 15);
      const hearts = Array.from({ length: MAX_LIVES }, () => new Spring(1, 1, 300, 12));
      const shake = new Shake(c.calm);
      const shards = new Shards(1000);
      let bannerLeft = 0;

      const spots = () => {
        const ground = c.h * 0.82;
        const s = c.h * 0.16;
        return { ground, s, me: [c.w / 2, ground] as const, left: [c.w * 0.14, ground] as const, right: [c.w * 0.86, ground] as const, up: [c.w / 2, c.h * 0.44] as const };
      };
      const head = (side: Side | "me") => {
        const p = spots();
        const [x, y] = p[side];
        return [x, y - p.s * (side === "up" ? 0.75 : 1) * 1.2] as const;
      };
      const ridge = () => game.round >= 8;

      const fresh = () => {
        me.tilt = me.drawn = me.aim = me.twitch = 0;
        me.down = false;
        flares.clear();
        for (const [i, side] of (["left", "right", "up"] as Side[]).entries()) {
          const r = rivals[side];
          r.tilt = r.drawn = r.aim = r.twitch = 0;
          r.down = false;
          r.color = COLORS[(game.round * 3 + i * 2) % COLORS.length];
          r.head = (game.round + i) % 4;
        }
      };

      const aimAt = (side: Side) => {
        facing = side === "left" ? -1 : 1;
        me.aim = side === "up" ? -1.1 : 0;
        me.drawn = 1;
      };

      const play = (e: FlinchEvent) => {
        if (e.kind === "standoff") {
          fresh();
          since = 0;
          beat = 0.3;
        } else if (e.kind === "stage") {
          stageShown = e.stage;
          if (e.stage.from > 1) {
            banner.target = 1;
            bannerLeft = 2.6;
            sounds.stage();
          }
        } else if (e.kind === "decoy") {
          const d = e.decoy;
          if (d.kind === "feint") flares.set(d.side, { color: palette.lagoon, t: new Spring(0.2, 0.7, 420, 12), real: false, life: 0.7 });
          else if (d.kind === "twitch") rivals[d.side].twitch = 1;
          else crows.push({ x: d.side === "left" ? -0.1 : 1.1, y: 0.16 + Math.random() * 0.2, dir: d.side === "left" ? 1 : -1, flap: 0 });
          sounds.decoy(d.kind);
        } else if (e.kind === "signal") {
          for (const side of e.sides) flares.set(side, { color: e.flare === "red" ? palette.berry : palette.gold, t: new Spring(0.2, 1, 420, 13), real: true, life: Infinity });
          for (const side of e.sides) if (e.flare === "gold") rivals[side].drawn = 0.4;
          flash = c.calm ? 0 : 0.7;
          flashColor = e.flare === "red" ? palette.berry : palette.gold;
          sounds.flare(e.flare === "red");
        } else if (e.kind === "shot") {
          aimAt(e.side);
          const r = rivals[e.side];
          r.down = true;
          flares.delete(e.side);
          tracers.push({ from: "me", to: e.side, life: 0.25, color: palette.cream });
          const [hx, hy] = head(e.side);
          shards.burst(hx, hy + spots().s * 0.5, 14, [r.color, palette.cream, palette.gold], 340 * c.u, 6 * c.u, 160 * c.u);
          pops.push({ text: `${e.ms} ms`, side: e.side, life: 1.1, color: palette.cream });
          shake.hit(5 * c.u);
          sounds.bang(Math.random());
          if (fastest === 0 || e.ms < fastest) {
            fastest = e.ms;
            localStorage.setItem(FASTEST, String(fastest));
          }
        } else if (e.kind === "won") {
          flares.clear();
          pops.push({ text: e.held ? `Held  +${e.points}` : `+${e.points}`, side: "me", life: 1.3, color: palette.gold });
          if (e.held) for (const r of Object.values(rivals)) r.drawn = 0;
          sounds.win(game.streak);
        } else if (e.kind === "hit") {
          const from = e.side ?? "right";
          const r = rivals[from];
          r.drawn = 1;
          tracers.push({ from, to: "me", life: 0.3, color: palette.berry });
          flares.clear();
          me.down = true;
          flash = c.calm ? 0 : 1;
          flashColor = palette.berry;
          shake.hit(12 * c.u);
          const [hx, hy] = head("me");
          shards.burst(hx, hy, 18, [palette.berry, palette.cream, palette.lagoon], 380 * c.u, 6 * c.u, 180 * c.u);
          hearts[e.lives]?.kick(-14);
          const why = e.cause === "early" ? "Too soon" : e.cause === "wild" ? "Wrong one" : e.cause === "baited" ? "Red flare" : "Too slow";
          pops.push({ text: why, side: "me", life: STUN, color: palette.berry });
          sounds.hit();
        } else if (e.kind === "life") {
          hearts[e.lives - 1].x = 0;
          hearts[e.lives - 1].target = 1;
          pops.push({ text: "Extra life", side: "me", life: 1.4, color: palette.seafoam });
          sounds.life();
        } else if (e.kind === "over") {
          host.submit(game.score);
          best = host.best();
          overAt = clock;
          cardPop.target = 1;
          sounds.over();
        }
      };

      const animate = (dt: number) => {
        since += dt;
        const ease = Math.min(1, dt * 12);
        for (const r of Object.values(rivals)) {
          r.twitch = Math.max(0, r.twitch - dt * 4);
          if (r.down) r.tilt = Math.min(1.5, r.tilt + dt * 7);
        }
        if (me.down) me.tilt += (game.phase === "over" ? 1.5 - me.tilt : 0.5 - me.tilt) * ease;
        else me.tilt *= 1 - ease;
        if (game.phase === "standoff" && !c.calm) {
          beat -= dt;
          if (beat <= 0) {
            const urgency = Math.min(1, game.round / 20);
            beat = Math.max(0.45, 0.95 - urgency * 0.45);
            sounds.heartbeat(urgency);
          }
        }
        for (const [side, f] of flares) {
          f.t.step(dt);
          f.life -= dt;
          if (f.life < 0.2) f.t.target = 0;
          if (f.life <= 0) flares.delete(side);
        }
        for (const t of tracers) t.life -= dt;
        for (const p of pops) p.life -= dt;
        for (const k of crows) {
          k.x += k.dir * dt * 0.7;
          k.flap += dt * 16;
        }
        tracers.splice(0, tracers.length, ...tracers.filter((t) => t.life > 0));
        pops.splice(0, pops.length, ...pops.filter((p) => p.life > 0));
        crows.splice(0, crows.length, ...crows.filter((k) => k.x > -0.2 && k.x < 1.2));
        bannerLeft -= dt;
        if (bannerLeft <= 0) banner.target = 0;
        banner.step(dt);
        cardPop.step(dt);
        for (const h of hearts) h.step(dt);
        flash = Math.max(0, flash - dt * 6);
        shake.step(dt);
        shards.step(dt);
      };

      const drawScene = (ctx: Ctx) => {
        const { w, h, u } = c;
        const p = spots();
        const line = Math.max(2, 2.5 * u);
        ctx.fillStyle = palette.abyss;
        ctx.fillRect(0, 0, w, h);
        poly(ctx, [[0, h * 0.45], [w, h * 0.38], [w, h], [0, h]], palette.night);
        for (let i = 0; i < 60; i++) {
          const sx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
          const sy = (Math.sin(i * 78.233) * 12543.123) % 1;
          ctx.globalAlpha = c.calm ? 0.6 : 0.4 + 0.4 * Math.sin(clock * 1.5 + i);
          ctx.fillStyle = i % 9 ? palette.starlight : palette.gold;
          ctx.fillRect(Math.abs(sx) * w, Math.abs(sy) * h * 0.5, 2 * u, 2 * u);
        }
        ctx.globalAlpha = 1;
        gem(ctx, w * 0.5, h * 0.16, h * 0.08, palette.moon, 11, 0.2);
        for (const k of crows) crow(ctx, k.x * w, k.y * h, 22 * u, k.flap);
        poly(ctx, [[w * 0.33, p.ground - h * 0.08], [w * 0.41, h * 0.44], [w * 0.59, h * 0.44], [w * 0.67, p.ground - h * 0.08]], ridge() ? palette.dusk : darken(palette.dusk, 0.3), line);
        poly(ctx, [[w * 0.41, h * 0.44], [w * 0.47, h * 0.44], [w * 0.4, p.ground - h * 0.1], [w * 0.36, p.ground - h * 0.1]], lighten(palette.dusk, 0.12));
        const dunes: [number, number][] = [[0, p.ground - h * 0.06], [w * 0.2, p.ground - h * 0.1], [w * 0.42, p.ground - h * 0.05], [w * 0.62, p.ground - h * 0.1], [w * 0.82, p.ground - h * 0.04], [w, p.ground - h * 0.09], [w, p.ground], [0, p.ground]];
        poly(ctx, dunes, palette.turquoise, line);
        poly(ctx, [[0, p.ground], [w, p.ground], [w, h], [0, h]], palette["turquoise-deep"], line);
        for (const side of ["left", "right", "up"] as Side[]) {
          if (side === "up" && !ridge()) continue;
          const [x, y] = p[side];
          const s = side === "up" ? p.s * 0.75 : p.s;
          duelist(ctx, x, y, s, side === "left" ? 1 : -1, rivals[side], line);
        }
        const [mx, my] = p.me;
        duelist(ctx, mx, my, p.s * 1.05, facing, me, line);
        for (const [side, f] of flares) {
          const [hx, hy] = head(side);
          burst(ctx, hx, hy - p.s * 0.7, p.s * 0.42 * f.t.x * (f.real ? 1 : 0.75), f.color, clock * 2);
        }
        for (const t of tracers) {
          const [ax, ay] = head(t.from);
          const [bx, by] = head(t.to);
          ctx.globalAlpha = Math.min(1, t.life * 5);
          ctx.strokeStyle = t.color;
          ctx.lineWidth = 4 * u;
          ctx.beginPath();
          ctx.moveTo(ax, ay + p.s * 0.45);
          ctx.lineTo(bx, by + p.s * 0.45);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (game.phase === "hit" && !c.calm) {
          const [hx, hy] = head("me");
          for (let i = 0; i < 3; i++) {
            const a = clock * 6 + (i * Math.PI * 2) / 3;
            gem(ctx, hx + Math.cos(a) * p.s * 0.45, hy - p.s * 0.5 + Math.sin(a) * p.s * 0.12, 6 * u, palette.gold, 5, a);
          }
        }
        shards.draw(ctx);
        for (const pop of pops) {
          const [hx, hy] = head(pop.side);
          const rise = (1 - Math.min(1, pop.life)) * 30 * u;
          ctx.globalAlpha = Math.min(1, pop.life * 3);
          text(ctx, pop.text, hx, hy - p.s * 1.25 - rise, 22 * u, pop.color, "center", 700);
          ctx.globalAlpha = 1;
        }
      };

      const legend = (ctx: Ctx, y: number) => {
        const { w, u } = c;
        const gap = 120 * u;
        const keys: [string, string, string][] = [
          ["←", "A", "left"],
          ["↑", "W", "ridge"],
          ["→", "D", "right"],
        ];
        keys.forEach(([k, alt, label], i) => {
          const x = w / 2 + (i - 1) * gap;
          keycap(ctx, k, x - 18 * u, y, u);
          keycap(ctx, alt, x + 18 * u, y, u);
          text(ctx, label, x, y + 28 * u, 15 * u, palette.ink, "center", 500);
        });
      };

      const panel = (ctx: Ctx, title: string, foot: string) => {
        const { w, h, u } = c;
        const pw = Math.min(w * 0.9, 470 * u);
        const ph = 250 * u;
        const x = w / 2 - pw / 2;
        const y = h * 0.5 - ph / 2;
        rounded(ctx, x, y, pw, ph, 24 * u, palette.moonlit);
        rounded(ctx, x, y + ph - 52 * u, pw, 52 * u, 24 * u, palette.turquoise);
        ctx.fillStyle = palette.turquoise;
        ctx.fillRect(x, y + ph - 52 * u, pw, 26 * u);
        text(ctx, title, w / 2, y + 36 * u, 38 * u, palette.turquoise, "center", 600);
        text(ctx, "Shoot the one under the gold flare.", w / 2, y + 74 * u, 16 * u, palette.ink, "center", 500);
        text(ctx, "Draw early or at the wrong one and you're hit.", w / 2, y + 96 * u, 16 * u, palette.ink, "center", 500);
        legend(ctx, y + 140 * u);
        text(ctx, foot, w / 2, y + ph - 26 * u, 17 * u, palette.moonlit, "center", 600);
      };

      const drawHud = (ctx: Ctx) => {
        const { w, h, u } = c;
        if (game.phase === "ready") {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = palette.space;
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
          panel(ctx, "Flinch", c.touch ? "Tap to start" : "Space to start");
          const sub = [best > 0 ? `Best ${best}` : "", fastest ? `Fastest ${fastest} ms` : ""].filter(Boolean).join("   ·   ");
          if (sub) text(ctx, sub, w / 2, h * 0.5 + 150 * u, 16 * u, palette.seafoam);
          return;
        }
        for (let i = 0; i < Math.max(LIVES, game.lives); i++) {
          const x = 26 * u + i * 30 * u;
          const r = 11 * u * Math.max(0, hearts[i].x);
          if (i < game.lives) gem(ctx, x, 26 * u, r, palette.berry, 4, Math.PI / 4, 2 * u);
          else poly(ctx, ring(4, x, 26 * u, r, Math.PI / 4), darken(palette.dusk, 0.3), 2 * u);
        }
        text(ctx, `Duel ${game.round}`, w / 2, 26 * u, 20 * u, palette.starlight, "center", 600);
        text(ctx, stageShown.name, w / 2, 48 * u, 14 * u, palette.seafoam, "center", 500);
        text(ctx, String(game.score), w - 22 * u, 26 * u, 24 * u, palette.gold, "right", 700);
        if (game.streak > 0) text(ctx, `×${Number(game.mult.toFixed(2))}`, w - 22 * u, 50 * u, 15 * u, palette.seafoam, "right", 600);
        if (banner.x > 0.02) {
          const bw = Math.min(w * 0.86, 420 * u);
          const y = h * 0.62 + (1 - banner.x) * 40 * u;
          ctx.globalAlpha = Math.min(1, banner.x);
          rounded(ctx, w / 2 - bw / 2, y, bw, 64 * u, 20 * u, palette.moonlit, 3 * u);
          text(ctx, `New: ${stageShown.name}`, w / 2, y + 22 * u, 20 * u, palette.turquoise, "center", 600);
          text(ctx, stageShown.line, w / 2, y + 45 * u, 15 * u, palette.ink, "center", 500);
          ctx.globalAlpha = 1;
        }
        if (flash > 0) {
          ctx.globalAlpha = flash * 0.25;
          ctx.fillStyle = flashColor;
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
        }
        if (game.phase === "over" && cardPop.x > 0.02) {
          const pw = Math.min(w * 0.8, 380 * u);
          const ph = 170 * u;
          ctx.save();
          ctx.translate(w / 2, h * 0.46);
          ctx.scale(cardPop.x, cardPop.x);
          rounded(ctx, -pw / 2, -ph / 2, pw, ph, 24 * u, palette.moonlit);
          text(ctx, String(game.score), 0, -ph / 2 + 44 * u, 44 * u, palette.ink, "center", 700);
          text(ctx, `${game.wins} ${game.wins === 1 ? "duel" : "duels"} won${game.score > bestBefore ? "  ·  New best!" : `  ·  Best ${best}`}`, 0, -ph / 2 + 86 * u, 17 * u, palette.turquoise, "center", 600);
          if (clock - overAt > 1.1) {
            rounded(ctx, -pw / 2, ph / 2 - 46 * u, pw, 46 * u, 24 * u, palette.turquoise);
            ctx.fillStyle = palette.turquoise;
            ctx.fillRect(-pw / 2, ph / 2 - 46 * u, pw, 23 * u);
            text(ctx, c.touch ? "Tap to duel again" : "Space to duel again", 0, ph / 2 - 23 * u, 17 * u, palette.moonlit, "center", 600);
          }
          ctx.restore();
        }
      };

      fresh();
      return {
        frame(dt, now) {
          clock += dt;
          game.advance(now);
          for (const e of game.take()) play(e);
          animate(dt);
          const { ctx } = c;
          ctx.save();
          const zoom = c.calm || game.phase !== "standoff" ? 1 : 1 + Math.min(1, since / 5) * 0.04;
          ctx.translate(c.w / 2 + shake.x, c.h * 0.6 + shake.y);
          ctx.scale(zoom, zoom);
          ctx.translate(-c.w / 2, -c.h * 0.6);
          drawScene(ctx);
          ctx.restore();
          drawHud(ctx);
        },
        press(p: Press) {
          if (!p.down) return;
          const now = performance.now();
          if (game.over) {
            if (clock - overAt < 1.1) return;
            game = new Flinch();
            bestBefore = best;
            cardPop.target = 0;
            cardPop.x = 0;
            stageShown = STAGES[0];
            for (const h of hearts) h.x = h.target = 1;
            fresh();
          }
          if (game.phase === "ready") {
            game.press("left", p.time, now);
          } else if (p.action !== "start") game.press(p.action as Side, p.time, now);
          for (const e of game.take()) play(e);
        },
        pause() {
          pausedAt = performance.now();
        },
        resume() {
          game.shift(performance.now() - pausedAt);
        },
        veil() {
          const { ctx, w, h } = c;
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = palette.space;
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
          panel(ctx, "Paused", c.touch ? "Tap to carry on" : "Any key to carry on · Esc to leave");
        },
        busy: () => game.phase !== "ready" && !game.over,
        data: () => ({
          state: game.phase,
          round: game.round,
          wins: game.wins,
          score: game.score,
          lives: game.lives,
          streak: game.streak,
          ms: game.ms ?? "",
          cause: game.cause ?? "",
          flare: game.phase === "signal" ? game.duel!.flare : "",
          sides: game.phase === "signal" ? game.duel!.sides.filter((s) => !game.shot.includes(s)).join(",") : "",
          stage: stageShown.name,
        }),
      };
    },
  );

export default mount;
