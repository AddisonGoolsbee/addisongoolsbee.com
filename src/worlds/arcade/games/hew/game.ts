import { sfx } from "../../../../engine/sound";
import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { cabinet, type Cabinet, type Press } from "./kit/cabinet";
import { block, card, darken, gem, lighten, mix, poly, rounded, Shake, Shards, sky, Spring, text, type Ctx } from "./kit/paint";
import { FULL, Hew, LIVES, type Side } from "./rules";

const KEYS: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};
const WOOD = ["#9a6a3a", "#b47f45"];
const SKIES = [
  ["#0a0e1f", "#1a2550"],
  ["#140c2c", "#3a2168"],
  ["#06171c", "#0f4a47"],
  ["#1d0b1a", "#5a1f3d"],
  ["#0a0e1f", "#303f6f"],
];
const RESTART = 0.5;

interface Flying {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  color: string;
  branch: Side;
}

function axeman(ctx: Ctx, x: number, ground: number, s: number, side: Side, swing: number, squash: number, tilt: number) {
  ctx.save();
  ctx.translate(x, ground);
  ctx.scale(side === -1 ? 1 : -1, 1);
  ctx.rotate(tilt);
  ctx.scale(1 + (1 - squash) * 0.6, squash);
  const body = palette.lagoon;
  poly(ctx, [[-0.32 * s, 0], [-0.12 * s, 0], [-0.16 * s, -0.42 * s], [-0.36 * s, -0.42 * s]], darken(body, 0.45));
  poly(ctx, [[0.06 * s, 0], [0.26 * s, 0], [0.22 * s, -0.42 * s], [0.02 * s, -0.42 * s]], darken(body, 0.45));
  poly(ctx, [[-0.44 * s, -0.36 * s], [0.38 * s, -0.36 * s], [0.26 * s, -1.0 * s], [-0.32 * s, -1.0 * s]], body);
  poly(ctx, [[0.38 * s, -0.36 * s], [0.26 * s, -1.0 * s], [0.08 * s, -1.0 * s], [0.12 * s, -0.36 * s]], lighten(body, 0.2));
  gem(ctx, -0.02 * s, -1.28 * s, 0.34 * s, palette.moon, 7, 0.3);
  poly(ctx, [[0.0 * s, -1.38 * s], [0.3 * s, -1.34 * s], [0.28 * s, -1.18 * s], [0.0 * s, -1.2 * s]], palette.plum);
  const angle = -1.75 + swing * 1.75;
  ctx.translate(0.18 * s, -0.72 * s);
  ctx.rotate(angle);
  rounded(ctx, -0.06 * s, -0.05 * s, 0.95 * s, 0.1 * s, 0.05 * s, "#7a5230");
  poly(ctx, [[0.66 * s, -0.08 * s], [0.96 * s, -0.3 * s], [1.02 * s, 0.16 * s], [0.78 * s, 0.08 * s]], palette.gold);
  poly(ctx, [[0.96 * s, -0.3 * s], [1.02 * s, 0.16 * s], [1.08 * s, -0.06 * s]], palette.cream);
  ctx.restore();
}

const mount: ArcadeMount = (root, host) =>
  cabinet(
    root,
    host,
    {
      id: "hew",
      label: "A tall tree and a woodcutter",
      keys: KEYS,
      tap: (x, _y, c) => (x < c.w / 2 ? "left" : "right"),
    },
    (c: Cabinet) => {
      let game = new Hew();
      let best = host.best();
      let bestBefore = best;
      let overFor = 0;
      let clock = 0;
      let swing = 0;
      let flash = 0;
      let hurt = 0;
      const heartPop = new Spring(1, 1, 400, 10);
      const fall = new Spring(0, 0, 700, 22);
      const pop = new Spring(1, 1, 520, 14);
      const cardPop = new Spring(0, 0, 260, 15);
      const squash = new Spring(1, 1, 420, 12);
      const tilt = new Spring(0, 0, 200, 10);
      const skyMix = new Spring(0, 0, 18, 9);
      const shake = new Shake(c.calm);
      const chips = new Shards(1300);
      let flying: Flying[] = [];
      const lit = { left: 0, right: 0 };

      const layout = () => {
        const bh = c.h * 0.085;
        return { bh, bw: bh * 1.55, cx: c.w / 2, ground: c.h * 0.83, s: bh * 1.15 };
      };

      const handle = () => {
        const { bh, bw, cx, ground } = layout();
        for (const e of game.take()) {
          const t = c.audio ? c.audio.now + 0.001 : 0;
          if (e.kind === "chop") {
            swing = 1;
            fall.x += bh;
            pop.x = 1.35;
            shake.hit(2.2 * c.u);
            flying.push({
              x: cx - bw / 2,
              y: ground - bh,
              vx: -e.side * (520 + Math.random() * 220) * c.u,
              vy: -(180 + Math.random() * 120) * c.u,
              a: 0,
              va: -e.side * (7 + Math.random() * 5),
              color: WOOD[(e.score + 1) % 2],
              branch: e.cut,
            });
            chips.burst(cx + e.side * bw * 0.5, ground - bh * 0.5, 7, [WOOD[0], WOOD[1], palette["paper-dim"]], 340 * c.u, 5 * c.u, 160 * c.u);
            if (bestBefore > 0 && e.score === bestBefore + 1) {
              pop.x = 1.8;
              if (c.audio) [0, 7, 12, 16].forEach((n, i) => c.audio!.pluck(t + i * 0.05, 76 + n, 0.25, 0.16, c.audio!.sfxBus));
            }
            if (c.audio) {
              c.audio.kick(t, 0.55, c.audio.sfxBus);
              c.audio.snare(t, 0.16, c.audio.sfxBus);
              c.audio.blip(520 + (e.score % 8) * 40, 0.05, "square", 0.05);
            }
          } else if (e.kind === "hurt") {
            squash.x = 0.45;
            hurt = c.calm ? 0 : 1;
            heartPop.x = 1.7;
            shake.hit(7 * c.u);
            chips.burst(cx + e.side * bw * 1.1, ground - bh * 0.8, 10, [palette.lagoon, palette.seafoam, palette.berry], 380 * c.u, 5 * c.u, 180 * c.u);
            sfx("arcade.hurt");
          } else if (e.kind === "level") {
            flash = c.calm ? 0 : 1;
            skyMix.target = e.level;
            sfx("arcade.level");
          } else {
            overFor = 0;
            cardPop.target = 1;
            shake.hit(9 * c.u);
            if (e.cause === "branch") {
              squash.target = 0.3;
              chips.burst(cx + game.side * bw * 1.1, ground - bh * 0.8, 14, [palette.lagoon, palette.seafoam, palette.moon], 420 * c.u, 6 * c.u, 200 * c.u);
            } else tilt.target = 0.5;
            sfx("arcade.over");
            host.submit(e.score);
            best = host.best();
          }
        }
      };

      const restart = () => {
        game = new Hew();
        bestBefore = best;
        cardPop.target = 0;
        squash.x = squash.target = 1;
        tilt.x = tilt.target = 0;
        skyMix.target = 0;
        flying = [];
      };

      const drawSky = (ctx: Ctx) => {
        const m = Math.max(0, skyMix.x);
        const i = Math.floor(m) % SKIES.length;
        const j = (i + 1) % SKIES.length;
        const f = Math.min(1, m - Math.floor(m));
        sky(ctx, c.w, c.h, clock, mix(SKIES[i][0], SKIES[j][0], f), mix(SKIES[i][1], SKIES[j][1], f), c.calm);
        gem(ctx, c.w * 0.82, c.h * 0.2, c.h * 0.09, palette.plum, 9, clock * 0.05);
        ctx.globalAlpha = 0.5;
        poly(ctx, [[c.w * 0.7, c.h * 0.24], [c.w * 0.94, c.h * 0.15], [c.w * 0.95, c.h * 0.17], [c.w * 0.71, c.h * 0.26]], palette.seafoam);
        ctx.globalAlpha = 1;
      };

      const drawGround = (ctx: Ctx, ground: number) => {
        const n = 10;
        const edge = (i: number) => ground + c.h * 0.012 + Math.pow((i / n - 0.5) * 2, 2) * c.h * 0.06 + (i % 3) * c.u * 3;
        for (let i = 0; i < n; i++) {
          const x0 = (i / n) * c.w;
          const x1 = ((i + 1) / n) * c.w;
          const mid = ground + c.h * 0.1 + (i % 2) * c.h * 0.03;
          poly(ctx, [[x0, edge(i)], [x1, edge(i + 1)], [(x0 + x1) / 2, mid]], i % 2 ? palette.dusk : lighten(palette.dusk, 0.08));
          poly(ctx, [[x0, edge(i)], [(x0 + x1) / 2, mid], [x0, c.h], [x1, c.h], [x1, edge(i + 1)], [(x0 + x1) / 2, mid]], darken(palette.dusk, 0.25 + (i % 3) * 0.08));
        }
      };

      const drawBranch = (ctx: Ctx, side: Side, x: number, y: number, bw: number, bh: number) => {
        const edge = x + (side === 1 ? bw : 0);
        const len = bw * 1.2;
        const tip = edge + side * len;
        poly(ctx, [[edge, y + bh * 0.3], [tip, y + bh * 0.42], [tip, y + bh * 0.6], [edge, y + bh * 0.72]], "#7a5230");
        poly(ctx, [[edge, y + bh * 0.3], [tip, y + bh * 0.42], [edge, y + bh * 0.46]], "#946640");
        gem(ctx, tip, y + bh * 0.45, bh * 0.46, palette["lagoon-deep"], 7, 0.4);
        gem(ctx, tip - side * bh * 0.32, y + bh * 0.2, bh * 0.32, palette.lagoon, 6, 1.1);
        gem(ctx, tip + side * bh * 0.18, y + bh * 0.05, bh * 0.24, palette.seafoam, 5, 0.2);
      };

      const drawTree = (ctx: Ctx) => {
        const { bh, bw, cx, ground } = layout();
        const x = cx - bw / 2;
        block(ctx, x - bw * 0.12, ground - bh * 0.28, bw * 1.24, bh * 0.5, "#5e4024", bh * 0.12);
        for (let i = 0; i < game.blocks.length; i++) {
          const y = ground - bh * (i + 1) - fall.x;
          if (y < -bh * 2) break;
          block(ctx, x, y, bw, bh + 0.5, WOOD[(game.score + i) % 2], bw * 0.12);
          ctx.fillStyle = "rgba(5,7,15,0.18)";
          ctx.fillRect(x + bw * 0.32, y + bh * 0.25, bw * 0.06, bh * 0.5);
          if (game.blocks[i] !== 0) drawBranch(ctx, game.blocks[i], x, y, bw, bh);
        }
      };

      const drawFlying = (ctx: Ctx, bh: number, bw: number) => {
        for (const f of flying) {
          ctx.save();
          ctx.translate(f.x + bw / 2, f.y + bh / 2);
          ctx.rotate(f.a);
          block(ctx, -bw / 2, -bh / 2, bw, bh, f.color, bw * 0.12);
          if (f.branch !== 0) drawBranch(ctx, f.branch, -bw / 2, -bh / 2, bw, bh);
          ctx.restore();
        }
      };

      const drawHud = (ctx: Ctx) => {
        const { w, u } = c;
        const bw = Math.min(w * 0.5, 300 * u);
        const by = 22 * u;
        const frac = game.time / FULL;
        rounded(ctx, w / 2 - bw / 2 - 3 * u, by - 3 * u, bw + 6 * u, 18 * u, 9 * u, "rgba(5,7,15,0.6)");
        const color = frac > 0.5 ? palette.go : frac > 0.25 ? palette.gold : palette.berry;
        const throb = frac < 0.25 && game.phase === "playing" && !c.calm ? 0.5 + 0.5 * Math.sin(clock * 20) : 0;
        rounded(ctx, w / 2 - bw / 2, by, Math.max(12 * u, bw * frac), 12 * u, 6 * u, lighten(color, throb * 0.4));
        ctx.save();
        ctx.translate(34 * u, 66 * u);
        const p = pop.x;
        ctx.scale(p, p);
        text(ctx, String(game.score), 0, 0, 54 * u, bestBefore > 0 && game.score > bestBefore ? palette.gold : palette.cream, "left", 700);
        ctx.restore();
        if (best > 0 && game.phase !== "over") text(ctx, `Best ${best}`, 36 * u, 104 * u, 17 * u, palette.seafoam, "left");
        for (let i = 0; i < LIVES; i++) {
          const r = 9 * u * (i === game.lives ? heartPop.x : 1);
          gem(ctx, w - 30 * u - i * 26 * u, 30 * u, r, i < game.lives ? palette.berry : palette.dusk, 4, Math.PI / 4);
        }
        if (game.phase === "ready") {
          rounded(ctx, w / 2 - 92 * u, c.h * 0.3 - 40 * u, 184 * u, 80 * u, 40 * u, "rgba(5,7,15,0.7)");
          text(ctx, "Hew", w / 2, c.h * 0.3, 64 * u, palette.gold, "center", 700);
        }
        if (flash > 0) {
          ctx.globalAlpha = flash * 0.35;
          ctx.fillStyle = palette.gold;
          ctx.fillRect(0, 0, c.w, c.h);
          ctx.globalAlpha = 1;
        }
        if (hurt > 0) {
          ctx.globalAlpha = hurt * 0.4;
          ctx.fillStyle = palette.berry;
          ctx.fillRect(0, 0, c.w, c.h);
          ctx.globalAlpha = 1;
        }
      };

      const drawPads = (ctx: Ctx) => {
        if (!c.touch) return;
        const r = Math.min(c.w, c.h) * 0.11;
        for (const [side, x] of [["left", r * 1.2], ["right", c.w - r * 1.2]] as const) {
          const l = lit[side];
          ctx.globalAlpha = 0.25 + l * 0.5;
          const d = side === "left" ? -1 : 1;
          const y = c.h - r * 1.2;
          gem(ctx, x, y, r, palette.night, 8, Math.PI / 8);
          poly(ctx, [[x + d * r * 0.45, y], [x - d * r * 0.25, y - r * 0.42], [x - d * r * 0.25, y + r * 0.42]], palette.cream);
          ctx.globalAlpha = 1;
        }
      };

      return {
        frame(dt) {
          clock += dt;
          game.advance(dt);
          handle();
          if (game.phase === "over") overFor += dt;
          swing = Math.max(0, swing - dt / 0.11);
          flash = Math.max(0, flash - dt * 2.5);
          hurt = Math.max(0, hurt - dt * 3);
          heartPop.step(dt);
          lit.left = Math.max(0, lit.left - dt * 5);
          lit.right = Math.max(0, lit.right - dt * 5);
          fall.step(dt);
          pop.step(dt);
          cardPop.step(dt);
          squash.step(dt);
          tilt.step(dt);
          skyMix.step(dt);
          shake.step(dt);
          chips.step(dt);
          for (const f of flying) {
            f.vy += 1500 * c.u * dt;
            f.x += f.vx * dt;
            f.y += f.vy * dt;
            f.a += f.va * dt;
          }
          flying = flying.filter((f) => f.y < c.h * 1.4 && f.x > -c.w * 0.5 && f.x < c.w * 1.5);

          const { ctx } = c;
          const { bh, bw, cx, ground, s } = layout();
          drawSky(ctx);
          ctx.save();
          ctx.translate(shake.x, shake.y);
          drawGround(ctx, ground);
          drawTree(ctx);
          const px = cx + game.side * (bw / 2 + s * 0.75);
          axeman(ctx, px, ground, s, game.side, swing, Math.max(0.2, squash.x), tilt.x * -game.side);
          drawFlying(ctx, bh, bw);
          chips.draw(ctx);
          ctx.restore();
          drawHud(ctx);
          drawPads(ctx);
          if (game.phase === "over") {
            const fresh = game.score > bestBefore && game.score > 0;
            card(ctx, c.w, c.h, c.u, cardPop.x, [
              [game.cause === "time" ? "Out of time" : "Crushed", 22, palette.berry],
              [String(game.score), 64, palette.ink],
              [fresh ? "New best!" : `Best ${best}`, 20, palette.turquoise],
            ], c.h * 0.4);
          }
        },
        press(p: Press) {
          if (!p.down) return;
          const side: Side = p.action === "left" ? -1 : 1;
          lit[p.action as "left" | "right"] = 1;
          if (game.phase === "over") {
            if (overFor > RESTART) restart();
            return;
          }
          game.chop(side);
          handle();
        },
        busy: () => game.phase === "playing",
        data: () => ({
          state: game.phase,
          score: game.score,
          side: game.side === -1 ? "left" : "right",
          next: game.blocks.slice(0, 3).join(","),
          bar: Math.round(game.time),
          cause: game.cause ?? "",
          lives: game.lives,
          stunned: String(game.stun > 0),
        }),
      };
    },
  );

export default mount;
