import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { cabinet, type Cabinet, type Press } from "../hew/kit/cabinet";
import { block, card, darken, gem, lighten, poly, rounded, Shake, Shards, sky, Spring, text, type Ctx } from "../hew/kit/paint";
import { GOAL, Liftoff, type Craft } from "./rules";

const KEYS: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  KeyF: "left",
  KeyZ: "left",
  ArrowRight: "right",
  KeyD: "right",
  KeyJ: "right",
  KeyX: "right",
};

function rocket(ctx: Ctx, x: number, y: number, s: number, color: string, stretch: number, flame: number, t: number) {
  if (flame > 0.02) {
    const len = s * (0.35 + flame * 0.9) * (0.85 + 0.15 * Math.sin(t * 50));
    poly(ctx, [[x - s * 0.16, y], [x + s * 0.16, y], [x, y + len]], palette.gold);
    poly(ctx, [[x - s * 0.08, y], [x + s * 0.08, y], [x, y + len * 0.6]], palette.cream);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(2 - stretch, stretch);
  const h = s;
  const w = s * 0.34;
  poly(ctx, [[-w * 1.25, 0], [-w * 0.5, -h * 0.32], [-w * 0.5, 0]], darken(color, 0.3));
  poly(ctx, [[w * 1.25, 0], [w * 0.5, -h * 0.32], [w * 0.5, 0]], darken(color, 0.45));
  poly(ctx, [[-w * 0.5, 0], [w * 0.5, 0], [w * 0.5, -h * 0.7], [-w * 0.5, -h * 0.7]], color);
  poly(ctx, [[0, 0], [w * 0.5, 0], [w * 0.5, -h * 0.7], [0, -h * 0.7]], darken(color, 0.15));
  poly(ctx, [[-w * 0.5, -h * 0.7], [w * 0.5, -h * 0.7], [0, -h]], lighten(color, 0.3));
  poly(ctx, [[0, -h * 0.7], [w * 0.5, -h * 0.7], [0, -h]], lighten(color, 0.1));
  gem(ctx, 0, -h * 0.48, w * 0.3, palette.cream, 6, 0.4);
  poly(ctx, [[-w * 0.38, 0], [w * 0.38, 0], [w * 0.28, h * 0.07], [-w * 0.28, h * 0.07]], palette.muted);
  ctx.restore();
}

const mount: ArcadeMount = (root, host) =>
  cabinet(
    root,
    host,
    { id: "liftoff", label: "Two rockets racing to the moon", keys: KEYS, tap: (x, _y, c) => (x < c.w / 2 ? "left" : "right") },
    (c: Cabinet) => {
      let game = new Liftoff();
      let best = host.best();
      let bestBefore = best;
      let clock = 0;
      let lostFor = 0;
      let scroll = 0;
      let countLabel = "";
      let rate = 0;
      const countPop = new Spring(0, 0, 420, 13);
      const meStretch = new Spring(1, 1, 500, 12);
      const rivalStretch = new Spring(1, 1, 500, 12);
      const cardPop = new Spring(0, 0, 260, 15);
      const shake = new Shake(c.calm);
      const smoke = new Shards(80);
      const sparks = new Shards(600);
      const lit = { left: 0, right: 0 };

      const track = () => {
        const ground = c.h * 0.88;
        const top = c.h * 0.17;
        const s = c.h * 0.16;
        return { ground, top, s, mx: c.w * 0.36, rx: c.w * 0.64 };
      };
      const yOf = (craft: Craft) => {
        const { ground, top } = track();
        return ground - (Math.min(GOAL, craft.alt) / GOAL) * (ground - top);
      };

      const handle = () => {
        const a = c.audio;
        const t = a ? a.now + 0.001 : 0;
        const { mx, rx } = track();
        for (const e of game.take()) {
          if (e.kind === "count") {
            countLabel = String(e.n);
            countPop.x = 0.3;
            countPop.target = 1;
            a?.blip(660, 0.12, "square", 0.08);
          } else if (e.kind === "go") {
            countLabel = "Go";
            countPop.x = 0.3;
            countPop.target = 1;
            if (a) {
              a.blip(1320, 0.3, "square", 0.1);
              a.crash(t, 0.1, a.sfxBus);
            }
          } else if (e.kind === "pump") {
            meStretch.x = 1.18;
            smoke.burst(mx, yOf(game.me) + c.h * 0.02, 3, ["#3d4675", "#5a6290", palette.dusk], 90 * c.u, 6 * c.u);
            if (a) {
              a.snare(t, 0.12, a.sfxBus);
              a.blip(90 + e.vel * 22 + e.side * 8, 0.07, "sawtooth", 0.07, 60 + e.vel * 16);
            }
          } else if (e.kind === "sputter") {
            meStretch.x = 0.85;
            shake.hit(3 * c.u);
            smoke.burst(mx, yOf(game.me), 6, ["#7a7f99", "#4f556e"], 140 * c.u, 7 * c.u);
            if (a) a.blip(70, 0.18, "square", 0.08, 45);
          } else if (e.kind === "rival") {
            rivalStretch.x = 1.15;
            smoke.burst(rx, yOf(game.rival) + c.h * 0.02, 2, ["#3d4675", palette.dusk], 80 * c.u, 5 * c.u);
            a?.hat(t, 0.05, false, a.sfxBus);
          } else if (e.kind === "won") {
            countLabel = "";
            rate = game.pumps / Math.max(0.1, game.clock);
            sparks.burst(mx, track().top, 20, [palette.gold, palette.cream, palette.lagoon], 360 * c.u, 6 * c.u, 100 * c.u);
            shake.hit(5 * c.u);
            if (a) [0, 4, 7, 12, 16].forEach((n, i) => a.pluck(t + i * 0.06, 72 + n, 0.25, 0.18, a.sfxBus));
          } else {
            countLabel = "";
            lostFor = 0;
            cardPop.target = 1;
            shake.hit(6 * c.u);
            if (a) a.blip(300, 0.6, "sawtooth", 0.1, 70);
            host.submit(e.score);
            best = host.best();
          }
        }
      };

      const drawWorld = (ctx: Ctx) => {
        const { w, h, u } = c;
        const { ground, top, s, mx, rx } = track();
        sky(ctx, w, h, clock, "#05070f", "#1b2452", c.calm);
        ctx.fillStyle = "rgba(232,237,255,0.5)";
        for (let i = 0; i < 24; i++) {
          const x = ((i * 97) % 100) / 100 * w;
          const y = (((i * 53) % 100) / 100 * h + scroll * (0.4 + (i % 3) * 0.3)) % h;
          ctx.fillRect(x, y, 1.5 * u, (3 + Math.min(14, game.me.vel * 2)) * u);
        }
        gem(ctx, w / 2, top - h * 0.36, h * 0.42, palette.moon, 13, 0.1);
        ctx.strokeStyle = palette.gold;
        ctx.lineWidth = 3 * u;
        ctx.setLineDash([10 * u, 8 * u]);
        ctx.beginPath();
        ctx.moveTo(w * 0.18, top);
        ctx.lineTo(w * 0.82, top);
        ctx.stroke();
        ctx.setLineDash([]);
        poly(ctx, [[0, ground + h * 0.02], [w * 0.25, ground - h * 0.01], [w * 0.5, ground + h * 0.015], [w * 0.75, ground - h * 0.005], [w, ground + h * 0.02], [w, h], [0, h]], "#232a5a");
        for (const x of [mx, rx]) block(ctx, x - s * 0.45, ground, s * 0.9, h * 0.05, palette.muted, 4 * u);
        smoke.draw(ctx);
        const me = game.me;
        const them = game.rival;
        rocket(ctx, rx, yOf(them), s, palette.berry, rivalStretch.x, game.phase === "race" || game.phase === "won" ? Math.min(1, them.vel / 6) : 0, clock + 1);
        rocket(ctx, mx, yOf(me), s, palette.lagoon, meStretch.x, game.phase === "race" || game.phase === "won" ? Math.min(1, me.vel / 6) : 0, clock);
        sparks.draw(ctx);
      };

      const drawHud = (ctx: Ctx) => {
        const { w, h, u } = c;
        if (game.phase === "ready") {
          rounded(ctx, w / 2 - 118 * u, h * 0.5 - 38 * u, 236 * u, 76 * u, 38 * u, "rgba(5,7,15,0.72)");
          text(ctx, "Liftoff", w / 2, h * 0.5, 56 * u, palette.gold, "center", 700);
          if (best > 0) text(ctx, `Best ${best}`, w / 2, h * 0.5 + 54 * u, 18 * u, palette.seafoam);
        } else {
          text(ctx, `Heat ${game.heat}`, 22 * u, 28 * u, 20 * u, palette.cream, "left");
          if (game.wins) text(ctx, "★".repeat(Math.min(12, game.wins)), 22 * u, 54 * u, 15 * u, palette.gold, "left");
          if (best > 0) text(ctx, `Best ${best}`, w - 22 * u, 28 * u, 16 * u, palette.seafoam, "right");
        }
        if (countLabel && countPop.x > 0.05) {
          ctx.save();
          ctx.translate(w / 2, h * 0.5);
          ctx.scale(countPop.x, countPop.x);
          text(ctx, countLabel, 0, 0, 72 * u, countLabel === "Go" ? palette.go : palette.cream, "center", 700);
          ctx.restore();
        }
        if (game.phase === "won") {
          text(ctx, `${rate.toFixed(1)} pumps a second`, w / 2, h * 0.5, 22 * u, palette.gold, "center", 700);
        }
        if (game.phase === "lost" && lostFor > 0.5) {
          const fresh = game.wins > bestBefore;
          card(ctx, w, h, u, cardPop.x, [
            [game.cause === "early" ? "Jumped the gun" : "Beaten", 20, palette.berry],
            [game.wins === 1 ? "1 heat" : `${game.wins} heats`, 44, palette.ink],
            [fresh ? "New best!" : `Best ${best}`, 20, palette.turquoise],
          ]);
        }
        if (c.touch) {
          const r = Math.min(w, h) * 0.11;
          for (const [side, x] of [["left", r * 1.2], ["right", w - r * 1.2]] as const) {
            ctx.globalAlpha = 0.25 + lit[side] * 0.5;
            gem(ctx, x, h - r * 1.2, r, side === "left" ? palette.lagoon : palette.plum, 8, Math.PI / 8);
            ctx.globalAlpha = 1;
          }
        }
      };

      return {
        frame(dt) {
          clock += dt;
          game.advance(dt);
          handle();
          if (game.phase === "lost") lostFor += dt;
          scroll += game.me.vel * dt * 40 * c.u;
          lit.left = Math.max(0, lit.left - dt * 6);
          lit.right = Math.max(0, lit.right - dt * 6);
          countPop.step(dt);
          if (game.phase === "race" && game.clock > 0.6) countLabel = "";
          meStretch.step(dt);
          rivalStretch.step(dt);
          cardPop.step(dt);
          shake.step(dt);
          smoke.step(dt);
          sparks.step(dt);
          const { ctx } = c;
          ctx.save();
          ctx.translate(shake.x, shake.y);
          drawWorld(ctx);
          ctx.restore();
          drawHud(ctx);
        },
        press(p: Press) {
          if (!p.down) return;
          lit[p.action as "left" | "right"] = 1;
          if (game.phase === "lost") {
            if (lostFor < 1) return;
            game = new Liftoff();
            bestBefore = best;
            cardPop.target = 0;
            cardPop.x = 0;
          }
          game.press(p.action === "left" ? 0 : 1);
          handle();
        },
        busy: () => game.phase !== "ready" && game.phase !== "lost",
        data: () => ({
          state: game.phase,
          heat: game.heat,
          wins: game.wins,
          me: game.me.alt.toFixed(1),
          rival: game.rival.alt.toFixed(1),
          cause: game.cause ?? "",
        }),
      };
    },
  );

export default mount;
