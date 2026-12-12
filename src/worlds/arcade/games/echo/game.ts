import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { cabinet, type Cabinet, type Press } from "../hew/kit/cabinet";
import { card, darken, gem, lighten, poly, rounded, Shake, Shards, sky, Spring, text, type Ctx } from "../hew/kit/paint";
import { Echo, patienceFor } from "./rules";

const KEYS: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  KeyD: "left",
  KeyF: "left",
  ArrowRight: "right",
  KeyJ: "right",
  KeyK: "right",
  KeyL: "right",
  Space: "go",
  Enter: "go",
};
const PADS = [palette.lagoon, palette.berry];
const NOTES = [67, 74];

const mount: ArcadeMount = (root, host) =>
  cabinet(
    root,
    host,
    { id: "echo", label: "A singing crystal between two bells", keys: KEYS, tap: (x, _y, c) => (x < c.w / 2 ? "left" : "right") },
    (c: Cabinet) => {
      let game = new Echo();
      let best = host.best();
      let bestBefore = best;
      let clock = 0;
      let overFor = 0;
      let look = 0;
      const lit = [new Spring(0, 0, 300, 18), new Spring(0, 0, 300, 18)];
      const eye = new Spring(0, 0, 160, 14);
      const body = new Spring(1, 1, 420, 12);
      const cardPop = new Spring(0, 0, 260, 15);
      const shake = new Shake(c.calm);
      const shards = new Shards(700);

      const pads = () => {
        const r = Math.min(c.h * 0.17, c.w * 0.16);
        return [
          { x: c.w * 0.25, y: c.h * 0.66, r },
          { x: c.w * 0.75, y: c.h * 0.66, r },
        ];
      };

      const ring = (side: number, at = 0) => {
        const a = c.audio;
        if (!a) return;
        a.pluck(a.now + 0.001 + at, NOTES[side], 0.3, 0.24, a.sfxBus);
        a.blip(440 * Math.pow(2, (NOTES[side] + 12 - 69) / 12), 0.35, "sine", 0.08, 440 * Math.pow(2, (NOTES[side] + 12 - 69) / 12), at);
      };

      const flashPad = (side: number) => {
        lit[side].x = 1.2;
        const p = pads()[side];
        shards.burst(p.x, p.y, 6, [PADS[side], palette.cream], 220 * c.u, 5 * c.u, 160 * c.u);
      };

      const handle = () => {
        for (const e of game.take()) {
          if (e.kind === "show") {
            look = e.side ? 1 : -1;
            body.x = 1.15;
            flashPad(e.side);
            ring(e.side);
          } else if (e.kind === "turn") {
            look = 0;
            eye.target = 1;
          } else if (e.kind === "echo") {
            flashPad(e.side);
            ring(e.side);
          } else if (e.kind === "good") {
            eye.target = 0;
            body.x = 1.3;
            const a = c.audio;
            if (a) [0, 4, 7, 12].forEach((n, i) => a.pluck(a.now + 0.08 + i * 0.05, 79 + n, 0.2, 0.12, a.sfxBus));
          } else {
            eye.target = 0;
            overFor = 0;
            cardPop.target = 1;
            shake.hit(8 * c.u);
            const a = c.audio;
            if (a) {
              a.missSfx();
              a.blip(220, 0.5, "sawtooth", 0.09, 60);
            }
            host.submit(e.score);
            best = host.best();
          }
        }
      };

      const drawCreature = (ctx: Ctx) => {
        const x = c.w / 2;
        const y = c.h * 0.3;
        const r = Math.min(c.h, c.w) * 0.13;
        const bob = c.calm ? 0 : Math.sin(clock * 2) * 4 * c.u;
        const s = body.x;
        ctx.save();
        ctx.translate(x, y + bob);
        ctx.scale(s, 2 - s);
        gem(ctx, 0, 0, r, palette.plum, 7, clock * 0.2);
        gem(ctx, 0, 0, r * 0.62, lighten(palette.plum, 0.25), 6, -clock * 0.3);
        const open = 1 - eye.x * 0.55;
        ctx.save();
        ctx.scale(1, open);
        gem(ctx, 0, 0, r * 0.42, palette.cream, 8, 0.2);
        gem(ctx, look * r * 0.18, 0, r * 0.18, palette.ink, 6, 0);
        ctx.restore();
        ctx.restore();
        if (game.phase === "input") {
          const frac = Math.max(0, Math.min(1, game.wait / patienceFor(game.seq.length)));
          ctx.strokeStyle = frac < 0.35 ? palette.berry : palette.gold;
          ctx.lineWidth = 5 * c.u;
          ctx.beginPath();
          ctx.arc(x, y + bob, r * 1.3, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
          ctx.stroke();
        }
      };

      const drawPads = (ctx: Ctx) => {
        pads().forEach((p, side) => {
          const l = Math.max(0, lit[side].x);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(1, 0.62);
          gem(ctx, 0, p.r * 0.22, p.r * 1.05, darken(PADS[side], 0.6), 8, Math.PI / 8);
          ctx.restore();
          ctx.save();
          ctx.translate(p.x, p.y - l * 10 * c.u);
          ctx.scale(1 + l * 0.08, (1 + l * 0.08) * 0.62);
          gem(ctx, 0, 0, p.r, l > 0.05 ? lighten(PADS[side], l * 0.4) : darken(PADS[side], 0.55), 8, Math.PI / 8);
          gem(ctx, 0, -p.r * 0.05, p.r * 0.5, l > 0.05 ? lighten(PADS[side], 0.3 + l * 0.4) : darken(PADS[side], 0.35), 8, Math.PI / 8);
          ctx.restore();
        });
      };

      const drawDots = (ctx: Ctx) => {
        const n = game.seq.length;
        if (!n) return;
        const gap = Math.min(22 * c.u, (c.w * 0.8) / n);
        for (let i = 0; i < n; i++) {
          const x = c.w / 2 + (i - (n - 1) / 2) * gap;
          const done = game.phase === "show" ? i < game.shown : game.phase === "input" ? i < game.typed : true;
          const color = done ? (game.phase === "show" ? palette.plum : palette.gold) : palette.dusk;
          gem(ctx, x, c.h * 0.92, 6 * c.u, color, 4, Math.PI / 4);
        }
      };

      const drawHud = (ctx: Ctx) => {
        const { w, h, u } = c;
        text(ctx, String(game.score), 24 * u, 38 * u, 40 * u, palette.cream, "left", 700);
        if (best > 0) text(ctx, `Best ${best}`, w - 24 * u, 34 * u, 17 * u, palette.seafoam, "right");
        if (game.phase === "ready") {
          rounded(ctx, w / 2 - 100 * u, h * 0.52 - 36 * u, 200 * u, 72 * u, 36 * u, "rgba(5,7,15,0.7)");
          text(ctx, "Echo", w / 2, h * 0.52, 56 * u, palette.gold, "center", 700);
        }
        if (game.phase === "over") {
          const fresh = game.score > bestBefore && game.score > 0;
          card(ctx, w, h, u, cardPop.x, [
            [game.cause === "late" ? "Too slow" : "Wrong bell", 20, palette.berry],
            [String(game.score), 60, palette.ink],
            [fresh ? "New best!" : `Best ${best}`, 20, palette.turquoise],
          ]);
        }
      };

      return {
        frame(dt) {
          clock += dt;
          game.advance(dt);
          handle();
          if (game.phase === "over") overFor += dt;
          for (const l of lit) l.step(dt);
          eye.step(dt);
          body.step(dt);
          cardPop.step(dt);
          shake.step(dt);
          shards.step(dt);
          const { ctx } = c;
          sky(ctx, c.w, c.h, clock, "#0b0920", "#2a1d55", c.calm);
          poly(ctx, [[0, c.h * 0.78], [c.w * 0.3, c.h * 0.74], [c.w * 0.7, c.h * 0.75], [c.w, c.h * 0.72], [c.w, c.h], [0, c.h]], "#1c1640");
          ctx.save();
          ctx.translate(shake.x, shake.y);
          drawPads(ctx);
          drawCreature(ctx);
          shards.draw(ctx);
          ctx.restore();
          drawDots(ctx);
          drawHud(ctx);
        },
        press(p: Press) {
          if (!p.down) return;
          if (game.phase === "over") {
            if (overFor < 0.7) return;
            game = new Echo();
            bestBefore = best;
            cardPop.target = 0;
            cardPop.x = 0;
          }
          if (p.action === "go") {
            if (game.phase === "ready") game.press(0);
          } else {
            const side = p.action === "left" ? 0 : 1;
            if (game.phase !== "input" && game.phase !== "ready") lit[side].x = Math.max(lit[side].x, 0.4);
            game.press(side);
          }
          handle();
        },
        busy: () => game.phase !== "ready" && game.phase !== "over",
        data: () => ({
          state: game.phase,
          score: game.score,
          length: game.seq.length,
          typed: game.typed,
          seq: game.phase === "input" ? game.seq.join("") : "",
          cause: game.cause ?? "",
        }),
      };
    },
  );

export default mount;
