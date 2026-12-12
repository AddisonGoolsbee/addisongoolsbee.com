import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { cabinet, type Cabinet, type Press } from "../hew/kit/cabinet";
import { card, darken, gem, lighten, poly, rounded, Shake, Shards, sky, Spring, text, type Ctx } from "../hew/kit/paint";
import { Flinch, type FlinchEvent } from "./rules";

const KEYS = Object.fromEntries(["Space", "Enter", "KeyF", "KeyJ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].map((k) => [k, "draw"]));
const FASTEST = "arcade:flinch:fastest";
const RIVALS = [
  { color: palette.berry, head: 0 },
  { color: palette.plum, head: 1 },
  { color: palette.gold, head: 2 },
  { color: palette.crystal, head: 3 },
  { color: "#ff8a5c", head: 1 },
  { color: palette.go, head: 2 },
  { color: palette.cream, head: 3 },
];

type Pose = { x: number; tilt: number; blade: number };

function duelist(ctx: Ctx, pose: Pose, ground: number, s: number, facing: 1 | -1, color: string, head: number) {
  ctx.save();
  ctx.translate(pose.x, ground);
  ctx.scale(facing, 1);
  ctx.rotate(pose.tilt);
  const dark = darken(color, 0.5);
  poly(ctx, [[-0.22 * s, 0], [-0.08 * s, 0], [-0.04 * s, -0.4 * s], [-0.2 * s, -0.4 * s]], dark);
  poly(ctx, [[0.06 * s, 0], [0.2 * s, 0], [0.12 * s, -0.4 * s], [-0.02 * s, -0.4 * s]], dark);
  poly(ctx, [[-0.34 * s, -0.3 * s], [0.3 * s, -0.3 * s], [0.18 * s, -0.98 * s], [-0.2 * s, -0.98 * s]], color);
  poly(ctx, [[0.3 * s, -0.3 * s], [0.18 * s, -0.98 * s], [0.04 * s, -0.98 * s], [0.08 * s, -0.3 * s]], lighten(color, 0.22));
  poly(ctx, [[-0.34 * s, -0.3 * s], [-0.2 * s, -0.98 * s], [-0.26 * s, -0.7 * s]], darken(color, 0.2));
  const hy = -1.22 * s;
  if (head === 0) gem(ctx, 0, hy, 0.27 * s, lighten(color, 0.45), 7, 0.2);
  else if (head === 1) poly(ctx, [[-0.24 * s, hy + 0.24 * s], [0.26 * s, hy + 0.24 * s], [0.02 * s, hy - 0.36 * s]], lighten(color, 0.45));
  else if (head === 2) poly(ctx, [[-0.24 * s, hy + 0.24 * s], [0.24 * s, hy + 0.24 * s], [0.2 * s, hy - 0.22 * s], [-0.2 * s, hy - 0.22 * s]], lighten(color, 0.45));
  else {
    gem(ctx, 0, hy, 0.24 * s, lighten(color, 0.45), 6, 0);
    poly(ctx, [[-0.16 * s, hy - 0.16 * s], [-0.28 * s, hy - 0.46 * s], [-0.04 * s, hy - 0.22 * s]], lighten(color, 0.6));
    poly(ctx, [[0.16 * s, hy - 0.16 * s], [0.28 * s, hy - 0.46 * s], [0.04 * s, hy - 0.22 * s]], lighten(color, 0.6));
  }
  poly(ctx, [[0.02 * s, hy - 0.06 * s], [0.26 * s, hy - 0.04 * s], [0.24 * s, hy + 0.08 * s], [0.02 * s, hy + 0.06 * s]], palette.ink);
  ctx.translate(0.06 * s, -0.56 * s);
  ctx.rotate(-2.3 + pose.blade * 2.3);
  ctx.globalAlpha = 0.35 + pose.blade * 0.65;
  poly(ctx, [[0.1 * s, -0.035 * s], [0.95 * s, -0.02 * s], [1.02 * s, 0], [0.95 * s, 0.02 * s], [0.1 * s, 0.035 * s]], palette.crystal);
  ctx.globalAlpha = 1;
  poly(ctx, [[-0.06 * s, -0.05 * s], [0.12 * s, -0.05 * s], [0.12 * s, 0.05 * s], [-0.06 * s, 0.05 * s]], palette.gold);
  ctx.restore();
}

function burst(ctx: Ctx, x: number, y: number, r: number, color: string) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.38 : r * (i % 4 ? 0.8 : 1);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  poly(ctx, pts, color);
  gem(ctx, x, y, r * 0.36, palette.cream, 8, 0.4);
}

const mount: ArcadeMount = (root, host) =>
  cabinet(root, host, { id: "flinch", label: "Two duelists under a moon", keys: KEYS, tap: () => "draw" }, (c: Cabinet) => {
    let game = new Flinch();
    let best = host.best();
    let bestBefore = best;
    let fastest = Number(localStorage.getItem(FASTEST)) || 0;
    let clock = 0;
    let since = 0;
    let beat = 0;
    let slash = 0;
    let flash = 0;
    let meteor = -1;
    let meteorY = 0.2;
    const me: Pose = { x: 0, tilt: 0, blade: 0 };
    const them: Pose = { x: 0, tilt: 0, blade: 0 };
    const signal = new Spring(0, 0, 420, 13);
    const readout = new Spring(0, 0, 380, 14);
    const cardPop = new Spring(0, 0, 260, 15);
    const lean = new Spring(0, 0, 60, 9);
    const push = new Spring(1, 1, 90, 14);
    const shake = new Shake(c.calm);
    const shards = new Shards(1000);
    let winner: "me" | "them" | null = null;
    let stumble: "me" | "them" | null = null;
    let fell = 0;
    let pausedAt = 0;

    const spots = () => ({ left: c.w * 0.24, right: c.w * 0.76, ground: c.h * 0.76, s: c.h * 0.2 });

    const reset = () => {
      const { left, right } = spots();
      me.x = left;
      them.x = right;
      me.tilt = them.tilt = me.blade = them.blade = 0;
      winner = stumble = null;
      fell = 0;
      signal.target = 0;
      readout.target = 0;
      lean.target = 0;
    };

    const play = (e: FlinchEvent) => {
      const a = c.audio;
      const t = a ? a.now + 0.001 : 0;
      if (e.kind === "standoff") {
        reset();
        since = 0;
        beat = 0.5;
        lean.target = 1;
      } else if (e.kind === "decoy") {
        meteor = 0;
        meteorY = 0.1 + Math.random() * 0.2;
        a?.hat(t, 0.12, true, a.sfxBus);
      } else if (e.kind === "signal") {
        signal.x = 0.2;
        signal.target = 1;
        flash = c.calm ? 0 : 1;
        if (a) {
          a.blip(1568, 0.5, "sine", 0.35);
          a.blip(2349, 0.3, "triangle", 0.12);
          a.crash(t, 0.12, a.sfxBus);
        }
      } else {
        const won = e.kind === "won";
        signal.target = 0;
        readout.x = 0.4;
        readout.target = 1;
        if (e.cause === "early") stumble = "me";
        else if (e.cause === "flinched") stumble = "them";
        else winner = won ? "me" : "them";
        slash = winner ? 1 : 0;
        fell = 0;
        shake.hit((winner ? 8 : 4) * c.u);
        if (a) {
          if (winner) {
            a.snare(t, 0.4, a.sfxBus);
            a.blip(won ? 880 : 330, 0.25, "sawtooth", 0.08, won ? 1760 : 110);
          } else a.missSfx();
          if (won) [0, 4, 7].forEach((n, i) => a.pluck(t + 0.18 + i * 0.07, 76 + n, 0.25, 0.16, a.sfxBus));
        }
        if (e.ms !== null && won && (fastest === 0 || e.ms < fastest)) {
          fastest = e.ms;
          localStorage.setItem(FASTEST, String(fastest));
        }
        if (!won) {
          host.submit(game.wins);
          best = host.best();
          cardPop.target = 1;
        }
      }
    };

    const animate = (dt: number) => {
      const { left, right, ground, s } = spots();
      since += dt;
      fell += dt;
      const dash = Math.min(1, fell / 0.08);
      if (winner === "me") {
        me.x = left + (right - left) * 0.62 * dash + s * 0.1;
        me.blade = 1;
        if (fell > 0.14) them.tilt = Math.min(1.45, them.tilt + dt * 7);
      } else if (winner === "them") {
        them.x = right - (right - left) * 0.62 * dash - s * 0.1;
        them.blade = 1;
        if (fell > 0.14) me.tilt = Math.min(1.45, me.tilt + dt * 7);
      } else if (stumble) {
        const p = stumble === "me" ? me : them;
        const from = stumble === "me" ? left : right;
        const dir = stumble === "me" ? 1 : -1;
        p.x = from + dir * (right - left) * 0.3 * Math.min(1, fell / 0.15);
        p.blade = Math.min(1, fell / 0.1);
        if (fell > 0.12) p.tilt = Math.min(1.5, p.tilt + dt * 6);
      }
      if (fell > 0.14 && fell - dt <= 0.14 && (winner || stumble)) {
        const loser = winner === "me" || stumble === "them" ? them : me;
        shards.burst(loser.x, ground - s * 0.6, 16, [palette.crystal, palette.cream, palette.gold], 380 * c.u, 6 * c.u, 160 * c.u);
      }
      if (game.phase === "standoff" && !c.calm) {
        beat -= dt;
        if (beat <= 0) {
          beat = Math.max(0.55, 1.0 - game.round * 0.04);
          const a = c.audio;
          if (a) {
            a.kick(a.now + 0.001, 0.3, a.sfxBus);
            a.kick(a.now + 0.16, 0.18, a.sfxBus);
          }
        }
      }
      if (meteor >= 0) meteor += dt / 0.55;
      if (meteor > 1) meteor = -1;
      slash = Math.max(0, slash - dt * 2.2);
      flash = Math.max(0, flash - dt * 9);
      signal.step(dt);
      readout.step(dt);
      cardPop.step(dt);
      lean.step(dt);
      shake.step(dt);
      shards.step(dt);
    };

    const drawScene = (ctx: Ctx) => {
      const { w, h, u } = c;
      const { ground, s } = spots();
      sky(ctx, w, h, clock, "#090b1c", "#2b2a5c", c.calm);
      const mx = w / 2;
      const my = h * 0.3;
      gem(ctx, mx, my, h * 0.13, palette.moon, 11, 0.2);
      ctx.globalAlpha = 0.2;
      gem(ctx, mx - h * 0.04, my + h * 0.02, h * 0.03, palette["gold-deep"], 6, 0.5);
      gem(ctx, mx + h * 0.05, my - h * 0.04, h * 0.02, palette["gold-deep"], 5, 0.1);
      ctx.globalAlpha = 1;
      if (meteor >= 0) {
        const x0 = w * (1.1 - meteor * 1.3);
        const y0 = h * (meteorY + meteor * 0.12);
        ctx.strokeStyle = palette.crystal;
        ctx.lineWidth = 3 * u;
        ctx.globalAlpha = 1 - meteor;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + w * 0.18, y0 - h * 0.04);
        ctx.stroke();
        ctx.globalAlpha = 1;
        gem(ctx, x0, y0, 4 * u, palette.cream, 5, 0);
      }
      if (signal.x > 0.02) {
        burst(ctx, mx, my, h * 0.36 * signal.x, palette.berry);
        burst(ctx, mx, my, h * 0.27 * signal.x, palette.gold);
      }
      const dunes: [number, number][] = [[0, ground - h * 0.08], [w * 0.18, ground - h * 0.13], [w * 0.38, ground - h * 0.06], [w * 0.6, ground - h * 0.12], [w * 0.8, ground - h * 0.05], [w, ground - h * 0.1], [w, ground], [0, ground]];
      poly(ctx, dunes, "#3b3470");
      poly(ctx, [[0, ground], [w, ground], [w, h], [0, h]], "#24204a");
      for (let i = 0; i < 7; i++) {
        const x = (i / 7) * w + (i % 2) * 20 * u;
        poly(ctx, [[x, ground], [x + w * 0.12, ground], [x + w * 0.05, ground + h * 0.05 + (i % 3) * 4 * u]], "#2e2a5a");
      }
      const rival = RIVALS[(Math.max(1, game.round) - 1) % RIVALS.length];
      const sway = c.calm ? 0 : Math.sin(clock * 2.2) * 0.02 * lean.x;
      me.tilt += sway;
      them.tilt -= sway;
      duelist(ctx, me, ground, s, 1, palette.lagoon, 0);
      duelist(ctx, them, ground, s * (1 + ((game.round - 1) % 3) * 0.06), -1, rival.color, rival.head);
      me.tilt -= sway;
      them.tilt += sway;
      if (slash > 0) {
        ctx.globalAlpha = slash;
        ctx.strokeStyle = palette.cream;
        ctx.lineWidth = 4 * u * slash;
        ctx.beginPath();
        ctx.moveTo(w * 0.2, ground - s * 0.62);
        ctx.lineTo(w * 0.8, ground - s * 0.5);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      shards.draw(ctx);
    };

    const drawHud = (ctx: Ctx) => {
      const { w, h, u } = c;
      if (game.phase === "ready") {
        rounded(ctx, w / 2 - 120 * u, h * 0.56 - 36 * u, 240 * u, 72 * u, 36 * u, "rgba(5,7,15,0.7)");
        text(ctx, "Flinch", w / 2, h * 0.56, 56 * u, palette.gold, "center", 700);
        const sub = [best > 0 ? `Best ${best}` : "", fastest ? `${fastest} ms` : ""].filter(Boolean).join("  ·  ");
        if (sub) text(ctx, sub, w / 2, h * 0.56 + 52 * u, 18 * u, palette.seafoam);
        return;
      }
      text(ctx, `Duel ${game.round}`, 24 * u, 28 * u, 20 * u, palette.cream, "left");
      if (game.wins) text(ctx, "★".repeat(Math.min(game.wins, 12)), 24 * u, 54 * u, 15 * u, palette.gold, "left");
      if (fastest) text(ctx, `${fastest} ms`, w - 24 * u, 28 * u, 16 * u, palette.seafoam, "right");
      if (readout.x > 0.02 && (game.phase === "won" || game.phase === "lost")) {
        ctx.save();
        ctx.translate(w / 2, h * 0.53);
        ctx.scale(readout.x, readout.x);
        const won = game.phase === "won";
        const big = game.cause === "early" ? "Too soon" : game.cause === "flinched" ? "They flinched" : game.ms === null ? "Too slow" : `${game.ms} ms`;
        rounded(ctx, -130 * u, -34 * u, 260 * u, 90 * u, 30 * u, "rgba(5,7,15,0.62)");
        text(ctx, big, 0, 0, 44 * u, won ? palette.gold : palette.berry, "center", 700);
        if (game.cause !== "early" && game.cause !== "flinched") text(ctx, `them ${game.rival} ms`, 0, 36 * u, 16 * u, palette["paper-dim"]);
        ctx.restore();
      }
      if (flash > 0) {
        ctx.globalAlpha = flash * 0.28;
        ctx.fillStyle = palette.gold;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }
      if (game.phase === "lost" && fell > 0.9) {
        cardPop.target = 1;
        const fresh = game.wins > bestBefore;
        card(ctx, w, h, u, cardPop.x, [
          [game.wins === 1 ? "1 win" : `${game.wins} wins`, 40, palette.ink],
          [fresh ? "New best!" : `Best ${best}`, 20, palette.turquoise],
        ]);
      }
    };

    reset();
    return {
      frame(dt, now) {
        clock += dt;
        game.advance(now);
        for (const e of game.take()) play(e);
        animate(dt);
        const { ctx } = c;
        push.target = c.calm || (game.phase !== "standoff" && game.phase !== "signal") ? 1 : 1 + Math.min(1, since / 5) * 0.05;
        const zoom = push.step(dt);
        ctx.save();
        ctx.translate(c.w / 2 + shake.x, c.h * 0.6 + shake.y);
        ctx.scale(zoom, zoom);
        ctx.translate(-c.w / 2, -c.h * 0.6);
        drawScene(ctx);
        ctx.restore();
        drawHud(ctx);
        if (c.touch) {
          const r = Math.min(c.w, c.h) * 0.11;
          ctx.globalAlpha = 0.3;
          gem(ctx, c.w - r * 1.3, c.h - r * 1.3, r, palette.night, 8, Math.PI / 8);
          gem(ctx, c.w - r * 1.3, c.h - r * 1.3, r * 0.4, palette.crystal, 4, 0);
          ctx.globalAlpha = 1;
        }
      },
      press(p: Press) {
        if (!p.down) return;
        const now = performance.now();
        if (game.over) {
          if (fell < 1.1) return;
          game = new Flinch();
          bestBefore = best;
          cardPop.target = 0;
          cardPop.x = 0;
        }
        game.press(p.time, now);
        for (const e of game.take()) play(e);
      },
      pause() {
        pausedAt = performance.now();
      },
      resume() {
        game.shift(performance.now() - pausedAt);
      },
      busy: () => game.phase !== "ready" && !game.over,
      data: () => ({
        state: game.phase,
        round: game.round,
        wins: game.wins,
        ms: game.ms ?? "",
        rival: game.rival,
        cause: game.cause ?? "",
      }),
    };
  });

export default mount;
