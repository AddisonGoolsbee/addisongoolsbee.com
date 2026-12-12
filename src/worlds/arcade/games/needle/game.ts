import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { cabinet, type Cabinet, type Press } from "../hew/kit/cabinet";
import { card, darken, gem, lighten, poly, rounded, Shake, Shards, sky, Spring, text, type Ctx } from "../hew/kit/paint";
import { LIVES, Needle } from "./rules";

const KEYS = Object.fromEntries(["Space", "Enter", "KeyF", "KeyJ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].map((k) => [k, "stop"]));
const SPAN = 1.25;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

interface Float {
  label: string;
  color: string;
  age: number;
}

const mount: ArcadeMount = (root, host) =>
  cabinet(root, host, { id: "needle", label: "A dial with a swinging needle", keys: KEYS, tap: () => "stop" }, (c: Cabinet) => {
    let game = new Needle();
    let best = host.best();
    let bestBefore = best;
    let clock = 0;
    let overFor = 0;
    let lastTick = 0;
    let missFlash = 0;
    let zoneFlash = 0;
    const wobble = new Spring(0, 0, 900, 9);
    const zonePop = new Spring(1, 1, 400, 12);
    const scorePop = new Spring(1, 1, 500, 14);
    const cardPop = new Spring(0, 0, 260, 15);
    const shake = new Shake(c.calm);
    const shards = new Shards(800);
    let floats: Float[] = [];

    const dial = () => {
      const R = Math.min(c.h * 0.66, c.w * 0.45);
      return { cx: c.w / 2, cy: c.h * 0.9, R };
    };
    const theta = (a: number) => -Math.PI / 2 + a * SPAN;

    const ring = (ctx: Ctx, cx: number, cy: number, r0: number, r1: number, a0: number, a1: number, color: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r1, a0, a1);
      ctx.arc(cx, cy, r0, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };

    const handle = () => {
      const a = c.audio;
      for (const e of game.take()) {
        const { cx, cy, R } = dial();
        const tip: [number, number] = [cx + Math.cos(theta(game.angle)) * R * 0.85, cy + Math.sin(theta(game.angle)) * R * 0.85];
        if (e.kind === "hit") {
          wobble.kick(c.calm ? 0 : 3.5);
          zoneFlash = 1;
          scorePop.x = 1.3;
          floats.push({ label: e.perfect ? `Perfect +${e.points}` : `+${e.points}`, color: e.perfect ? palette.gold : palette.seafoam, age: 0 });
          shards.burst(tip[0], tip[1], e.perfect ? 16 : 9, [palette.gold, palette.cream, palette.crystal], 320 * c.u, 5 * c.u, 120 * c.u);
          if (bestBefore > 0 && game.score > bestBefore && game.score - e.points <= bestBefore) {
            scorePop.x = 1.7;
            floats.push({ label: "Past your best", color: palette.gold, age: -0.35 });
          }
          if (a) {
            const n = 67 + SCALE[Math.min(SCALE.length - 1, game.streak - 1)];
            a.pluck(a.now + 0.001, n, 0.25, 0.22, a.sfxBus);
            a.kick(a.now + 0.001, 0.35, a.sfxBus);
            if (e.perfect) a.blip(2093, 0.25, "sine", 0.12);
          }
        } else if (e.kind === "miss") {
          wobble.kick(c.calm ? 0 : -6);
          missFlash = 1;
          shake.hit(7 * c.u);
          floats.push({ label: "Miss", color: palette.berry, age: 0 });
          if (a) {
            a.missSfx();
            a.blip(160, 0.3, "sawtooth", 0.08, 70);
          }
        } else {
          overFor = 0;
          cardPop.target = 1;
          host.submit(e.score);
          best = host.best();
        }
        zonePop.x = 0.6;
      }
    };

    const drawDial = (ctx: Ctx) => {
      const { cx, cy, R } = dial();
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a0 = Math.PI + (i / n) * Math.PI;
        const a1 = Math.PI + ((i + 1) / n) * Math.PI;
        ring(ctx, cx, cy, R * 0.18, R * 1.06, a0, a1, i % 2 ? "#161d44" : "#1a2250");
      }
      ring(ctx, cx, cy, R * 0.62, R, theta(-1), theta(1), "#0d1230");
      for (let i = 0; i <= 20; i++) {
        const a = theta(-1 + i / 10);
        const long = i % 5 === 0;
        ctx.strokeStyle = long ? "rgba(232,237,255,0.6)" : "rgba(232,237,255,0.25)";
        ctx.lineWidth = (long ? 3 : 1.5) * c.u;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R * (long ? 0.86 : 0.92), cy + Math.sin(a) * R * (long ? 0.86 : 0.92));
        ctx.lineTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98);
        ctx.stroke();
      }
      if (game.phase !== "ready" && game.phase !== "over") {
        const z = zonePop.x;
        const half = game.half * z;
        const lit = zoneFlash;
        ring(ctx, cx, cy, R * 0.6, R * 1.02, theta(game.center - half), theta(game.center + half), lighten(palette.gold, lit * 0.5));
        ring(ctx, cx, cy, R * 0.6, R * 1.02, theta(game.center - half * 0.25), theta(game.center + half * 0.25), palette.cream);
        ring(ctx, cx, cy, R * 0.6, R * 0.66, theta(game.center - half), theta(game.center + half), palette["gold-deep"]);
      }
      const shown = game.angle + wobble.x * 0.03;
      const a = theta(shown);
      const color = missFlash > 0 ? palette.berry : palette.crystal;
      const px = Math.cos(a);
      const py = Math.sin(a);
      const w = R * 0.035;
      poly(ctx, [[cx - py * w, cy + px * w], [cx + px * R * 1.0, cy + py * R * 1.0], [cx + py * w, cy - px * w], [cx - px * R * 0.12, cy - py * R * 0.12]], color);
      poly(ctx, [[cx, cy], [cx + px * R * 1.0, cy + py * R * 1.0], [cx + py * w, cy - px * w]], lighten(color, 0.35));
      gem(ctx, cx, cy, R * 0.09, palette.plum, 8, clock * 0.3);
      gem(ctx, cx, cy, R * 0.04, palette.cream, 6, 0);
    };

    const drawHud = (ctx: Ctx) => {
      const { w, h, u } = c;
      ctx.save();
      ctx.translate(24 * u, 38 * u);
      ctx.scale(scorePop.x, scorePop.x);
      text(ctx, game.score.toLocaleString("en-US"), 0, 0, 40 * u, bestBefore > 0 && game.score > bestBefore ? palette.gold : palette.cream, "left", 700);
      ctx.restore();
      if (game.streak > 1) text(ctx, `×${(1 + game.streak * 0.1).toFixed(1)}`, 26 * u, 72 * u, 18 * u, palette.gold, "left");
      for (let i = 0; i < LIVES; i++) gem(ctx, w - (28 + i * 26) * u, 36 * u, 9 * u, i < game.lives ? palette.berry : palette.dusk, 6, 0.5);
      for (const f of floats) {
        if (f.age < 0) continue;
        ctx.globalAlpha = Math.max(0, 1 - f.age / 0.9);
        text(ctx, f.label, w / 2, h * 0.36 - f.age * 40 * u, 28 * u, f.color, "center", 700);
      }
      ctx.globalAlpha = 1;
      if (game.phase === "ready") {
        rounded(ctx, w / 2 - 120 * u, h * 0.3 - 38 * u, 240 * u, 76 * u, 38 * u, "rgba(5,7,15,0.7)");
        text(ctx, "Needle", w / 2, h * 0.3, 58 * u, palette.gold, "center", 700);
        if (best > 0) text(ctx, `Best ${best.toLocaleString("en-US")}`, w / 2, h * 0.3 + 54 * u, 18 * u, palette.seafoam);
      }
      if (game.phase === "over") {
        const fresh = game.score > bestBefore && game.score > 0;
        card(ctx, w, h, u, cardPop.x, [
          [game.score.toLocaleString("en-US"), 56, palette.ink],
          [`${game.level - 1} threaded`, 16, palette.muted],
          [fresh ? "New best!" : `Best ${best.toLocaleString("en-US")}`, 20, palette.turquoise],
        ]);
      }
    };

    return {
      frame(dt) {
        clock += dt;
        const before = game.angle;
        game.advance(dt);
        handle();
        if (game.phase === "swing" && c.audio) {
          const tick = Math.floor((game.angle + 1) * 10);
          if (tick !== lastTick && Math.floor((before + 1) * 10) !== tick) c.audio.blip(2600, 0.012, "square", 0.025);
          lastTick = tick;
        }
        if (game.phase === "over") overFor += dt;
        missFlash = Math.max(0, missFlash - dt * 2.5);
        zoneFlash = Math.max(0, zoneFlash - dt * 3);
        for (const f of floats) f.age += dt;
        floats = floats.filter((f) => f.age < 0.9);
        wobble.step(dt);
        zonePop.target = 1;
        zonePop.step(dt);
        scorePop.step(dt);
        cardPop.step(dt);
        shake.step(dt);
        shards.step(dt);
        const { ctx } = c;
        sky(ctx, c.w, c.h, clock, "#070a1a", "#1d2148", c.calm);
        ctx.save();
        ctx.translate(shake.x, shake.y);
        drawDial(ctx);
        shards.draw(ctx);
        ctx.restore();
        drawHud(ctx);
        if (missFlash > 0 && !c.calm) {
          ctx.globalAlpha = missFlash * 0.18;
          ctx.fillStyle = palette.berry;
          ctx.fillRect(0, 0, c.w, c.h);
          ctx.globalAlpha = 1;
        }
        if (c.touch) {
          const r = Math.min(c.w, c.h) * 0.1;
          ctx.globalAlpha = 0.3;
          gem(ctx, c.w - r * 1.3, c.h - r * 1.3, r, darken(palette.night, 0), 8, Math.PI / 8);
          ctx.globalAlpha = 1;
        }
      },
      press(p: Press) {
        if (!p.down) return;
        if (game.phase === "over") {
          if (overFor < 0.6) return;
          game = new Needle();
          bestBefore = best;
          cardPop.target = 0;
          cardPop.x = 0;
        }
        game.stop();
        handle();
      },
      busy: () => game.phase === "swing" || game.phase === "stopped",
      data: () => ({
        state: game.phase,
        score: game.score,
        level: game.level,
        lives: game.lives,
        angle: game.angle.toFixed(3),
        center: game.center.toFixed(3),
        half: game.half.toFixed(3),
      }),
    };
  });

export default mount;
