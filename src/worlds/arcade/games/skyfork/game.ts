import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { think } from "./brain";
import { screen, type Press, type Screen } from "./frame";
import { darken, gem, lighten, poly, rounded, Shake, Shards, Spring, text, type Ctx } from "./paint";
import { FEATURES, GROUND, LIVES, Storm, STEP, W, type Event, type Runner } from "./sim";
import { sounds } from "./sound";

const KEYS: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  Space: "dash",
  KeyZ: "dash",
  Enter: "dash",
};

type Pop = { text: string; x: number; y: number; life: number; color: string; size: number };
type Banner = { title: string; line: string; left: number };

const mount: ArcadeMount = (root, host) =>
  screen(
    root,
    host,
    {
      id: "skyfork",
      label: "Two runners racing for sparks under a lightning storm",
      keys: KEYS,
      tap: (x, y, s) => (Math.hypot(x - s.w / 2, y - s.h * 0.9) < Math.max(s.h * 0.09, 40) ? "dash" : x < s.w / 2 ? "left" : "right"),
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
      let resultPop = new Spring(0, 0, 260, 15);
      let lastEnd: Extract<Event, { kind: "end" }> | null = null;
      const held: string[] = [];
      const pops: Pop[] = [];
      const banner = new Spring(0, 0, 220, 14);
      let bannerText: Banner | null = null;
      const hearts = Array.from({ length: LIVES }, () => new Spring(1, 1, 300, 12));
      const shake = new Shake(c.calm);
      const shards = new Shards(700);

      const kx = () => c.w / W;
      const groundY = () => c.h * 0.84;
      const topY = () => c.h * 0.17;
      const X = (x: number) => x * kx();
      const Y = (y: number) => topY() + (y / GROUND) * (groundY() - topY());

      const pop = (s: string, x: number, y: number, color: string, size = 20, life = 1) => pops.push({ text: s, x, y, life, color, size });
      const show = (title: string, line: string, left = 2.4) => {
        bannerText = { title, line, left };
        banner.x = 0;
        banner.target = 1;
      };

      const play = (e: Event) => {
        const u = c.u;
        if (e.kind === "storm") {
          const f = FEATURES.find((x) => x.storm === e.storm);
          show(`Storm ${e.storm}`, e.fresh && f ? (e.storm === 1 ? f.line : `New: ${f.name}. ${f.line}`) : e.fresh ? "Faster bolts, sharper rival" : "Again: beat the rival this time");
          sounds.storm();
        } else if (e.kind === "swell") {
          show("The storm swells", "More bolts, closer together", 1.8);
          sounds.storm();
        } else if (e.kind === "pour") {
          show("Downpour", "Bolts come in pairs and shed more", 1.8);
          sounds.storm();
        } else if (e.kind === "bolt") sounds.crackle();
        else if (e.kind === "strike") {
          const near = Math.max(0, 1 - Math.abs(game.me.x - e.x) / 30);
          flash = c.calm ? 0 : 0.25 + near * 0.35;
          flashColor = palette.cream;
          shake.hit((3 + near * 9) * u);
          shards.burst(X(e.x), groundY(), 10, [palette.gold, palette.cream, palette.crystal], 260 * u, 5 * u, 220 * u);
          if (e.rod) pop("Rod +4", X(e.rod === "me" ? game.me.x : game.rival.x), groundY() - c.h * 0.16, palette.gold, 22);
          sounds.strike(near);
        } else if (e.kind === "stun") {
          const r = e.who === "me" ? game.me : game.rival;
          if (e.who === "me") {
            flash = c.calm ? 0 : 0.6;
            flashColor = palette.berry;
            shake.hit(12 * u);
            pop(e.drop ? `Stunned  −${e.drop}` : "Stunned", X(r.x), groundY() - c.h * 0.15, palette.berry, 24, 1.4);
          } else pop("Zapped!", X(r.x), groundY() - c.h * 0.15, palette.seafoam, 20, 1.2);
          sounds.stun(e.who === "me");
        } else if (e.kind === "spark") {
          const r = e.who === "me" ? game.me : game.rival;
          if (e.who === "me") pop("+1", X(e.x), groundY() - c.h * 0.11, palette.gold, 18, 0.7);
          shards.burst(X(e.x), groundY() - 4 * u, 5, [palette.gold, palette.cream], 120 * u, 3 * u, 100 * u);
          sounds.spark(e.who === "me", r.sparks);
        } else if (e.kind === "dash") {
          const r = e.who === "me" ? game.me : game.rival;
          shards.burst(X(r.x), groundY(), 6, [palette.moonlit, palette.seafoam], 140 * u, 3 * u, 60 * u);
          if (e.who === "me") sounds.dash();
        } else if (e.kind === "gust") sounds.gust();
        else if (e.kind === "ball") sounds.ball();
        else if (e.kind === "hail") sounds.hail();
        else if (e.kind === "rod") sounds.rod();
        else if (e.kind === "rodPick") {
          const r = e.who === "me" ? game.me : game.rival;
          pop(e.who === "me" ? "Rod!" : "Rival has a rod", X(r.x), groundY() - c.h * 0.15, palette.gold, 20, 1.2);
          sounds.rod();
        } else if (e.kind === "end") {
          lastEnd = e;
          resultPop = new Spring(0, 1, 260, 15);
          if (e.won) sounds.win();
          else sounds.lose();
        } else if (e.kind === "life") {
          hearts[e.lives]?.kick(-14);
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
        const s = Math.max(c.h * 0.07, 26);
        const x = X(r.x);
        const y = groundY();
        const line = Math.max(2, 2.5 * u);
        const stunned = r.stun > 0;
        const body = stunned ? lighten(darken(color, 0.25), 0.15) : color;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(r.facing, 1);
        if (stunned) ctx.rotate(-1.2 + Math.sin(clock * 30) * (c.calm ? 0 : 0.05));
        if (r.dash > 0) ctx.scale(1.35, 0.85);
        const run = Math.abs(r.vx) > 1 && !stunned ? Math.sin(clock * 18) : 0;
        poly(ctx, [[-0.2 * s, 0], [-0.05 * s, 0], [-0.02 * s + run * 0.12 * s, -0.42 * s], [-0.18 * s + run * 0.12 * s, -0.42 * s]], darken(color, 0.4), line);
        poly(ctx, [[0.05 * s, 0], [0.2 * s, 0], [0.16 * s - run * 0.12 * s, -0.42 * s], [0.02 * s - run * 0.12 * s, -0.42 * s]], darken(color, 0.4), line);
        poly(ctx, [[-0.3 * s, -0.38 * s], [0.3 * s, -0.38 * s], [0.22 * s, -1.0 * s], [-0.22 * s, -1.0 * s]], body, line);
        poly(ctx, [[0.3 * s, -0.38 * s], [0.22 * s, -1.0 * s], [0.06 * s, -1.0 * s], [0.1 * s, -0.38 * s]], lighten(body, 0.2));
        gem(ctx, 0.02 * s, -1.24 * s, 0.25 * s, lighten(body, 0.45), 7, 0.3, line);
        poly(ctx, [[0.06 * s, -1.3 * s], [0.24 * s, -1.28 * s], [0.22 * s, -1.18 * s], [0.06 * s, -1.2 * s]], palette.ink);
        if (r.rod) {
          poly(ctx, [[-0.04 * s, -1.5 * s], [0.04 * s, -1.5 * s], [0.04 * s, -2.1 * s], [-0.04 * s, -2.1 * s]], palette.gold, line * 0.8);
          gem(ctx, 0, -2.15 * s, 0.1 * s, palette["gold-hi"], 5, 0);
        }
        ctx.restore();
        if (stunned && !c.calm) {
          for (let i = 0; i < 3; i++) {
            const a = clock * 7 + (i * Math.PI * 2) / 3;
            gem(ctx, x + Math.cos(a) * s * 0.5, y - s * 0.75 + Math.sin(a) * s * 0.15, 5 * u, palette.gold, 5, a);
          }
        }
      };

      const drawWorld = (ctx: Ctx) => {
        const { w, h, u } = c;
        const line = Math.max(2, 2.5 * u);
        const gy = groundY();
        ctx.fillStyle = palette.abyss;
        ctx.fillRect(0, 0, w, h);
        poly(ctx, [[0, h * 0.5], [w, h * 0.42], [w, gy], [0, gy]], palette.night);
        for (let i = 0; i < 40; i++) {
          const sx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
          const sy = Math.abs((Math.sin(i * 78.233) * 12543.123) % 1);
          ctx.globalAlpha = 0.25 + 0.25 * Math.sin(clock + i);
          ctx.fillStyle = palette.starlight;
          ctx.fillRect(sx * w, topY() + sy * (gy - topY()) * 0.6, 2 * u, 2 * u);
        }
        ctx.globalAlpha = 1;
        const g = game.gust;
        if (g) {
          ctx.strokeStyle = palette.seafoam;
          ctx.lineWidth = 2 * u;
          for (let i = 0; i < (g.warn > 0 ? 4 : 12); i++) {
            const yy = topY() + ((i * 37) % 100) / 100 * (gy - topY());
            const xx = (((clock * (g.warn > 0 ? 0.3 : 1.4) * g.dir + i * 0.137) % 1) + 1) % 1;
            ctx.globalAlpha = g.warn > 0 ? 0.3 : 0.55;
            ctx.beginPath();
            ctx.moveTo(xx * w, yy);
            ctx.lineTo(xx * w - g.dir * 60 * u, yy);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        for (const b of game.bolts) {
          const striking = b.strike > 0;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          const layers: [string, number][] = striking ? [[palette.gold, 7 * u], [palette.cream, 2.5 * u]] : [[palette.crystal, 2.4 * u]];
          for (const [color, width] of layers) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.globalAlpha = striking ? Math.min(1, b.strike * 5) : 0.85;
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
          if (!striking) for (const t of b.tips) gem(ctx, X(t.x), Y(t.y), 3.5 * u, palette.cream, 4, clock * 9);
        }
        poly(ctx, [[0, gy], [w, gy], [w, h], [0, h]], palette.turquoise, line);
        for (let i = 0; i < 9; i++) poly(ctx, [[(i / 9) * w, gy + 14 * u], [((i + 0.5) / 9) * w, gy + 14 * u], [((i + 0.3) / 9) * w, gy + 22 * u]], palette["turquoise-deep"]);
        for (const b of game.bolts) {
          if (b.strike > 0 || !b.tips.length) continue;
          const low = b.tips.reduce((a, t) => (t.y > a.y ? t : a));
          const frac = low.y / GROUND;
          if (frac <= 0.5) continue;
          const px = low.x + (low.vx * (GROUND - low.y)) / Math.max(1, low.vy);
          ctx.globalAlpha = Math.min(0.9, (frac - 0.5) * 2.4);
          ctx.strokeStyle = palette.berry;
          ctx.lineWidth = 3 * u;
          ctx.beginPath();
          ctx.ellipse(X(px), gy + 4 * u, 7 * kx(), 5 * u, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        for (const h of game.hail) {
          const k = Math.max(0, 1 - h.warn / 1.6);
          ctx.globalAlpha = 0.25 + k * 0.5;
          ctx.fillStyle = palette.ink;
          ctx.beginPath();
          ctx.ellipse(X(h.x), gy + 5 * u, (6 + k * 8) * u, 4 * u, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          if (h.warn < 0.4) gem(ctx, X(h.x), Y(GROUND * (1 - h.warn / 0.4)), 7 * u, palette.starlight, 6, h.x, line * 0.8);
        }
        for (const rod of game.rods) {
          if (rod.life < 1.5 && Math.floor(clock * 8) % 2) continue;
          poly(ctx, [[X(rod.x) - 3 * u, gy], [X(rod.x) + 3 * u, gy], [X(rod.x) + 3 * u, gy - 44 * u], [X(rod.x) - 3 * u, gy - 44 * u]], palette.gold, line);
          gem(ctx, X(rod.x), gy - 48 * u, 7 * u, palette["gold-hi"], 5, clock * 2, line * 0.8);
        }
        for (const s of game.sparks) {
          if (s.life < 1.2 && Math.floor(clock * 10) % 2) continue;
          gem(ctx, X(s.x), Y(s.y) - 7 * u, 7 * u, s.wait > 0 ? palette["gold-lo"] : palette.gold, 4, clock * 3 + s.x, 2 * u);
        }
        figure(ctx, game.rival, palette.berry);
        figure(ctx, game.me, palette.lagoon);
        for (const b of game.balls) {
          if (b.warn > 0) {
            if (Math.floor(clock * 10) % 2) continue;
            const ex = b.dir === 1 ? 14 * u : w - 14 * u;
            poly(ctx, [[ex, gy - 30 * u], [ex + b.dir * 10 * u, gy - 20 * u], [ex, gy - 10 * u]], palette.crystal, line);
            continue;
          }
          const jit = c.calm ? 0 : Math.sin(clock * 40) * 2 * u;
          gem(ctx, X(b.x), gy - 12 * u + jit, 12 * u, palette.crystal, 7, clock * 12, line);
          gem(ctx, X(b.x), gy - 12 * u + jit, 5 * u, palette.cream, 5, -clock * 9);
        }
        shards.draw(ctx);
        const cy = topY();
        const lit = game.bolts.some((b) => b.strike > 0);
        const cloud = lit ? lighten(palette.dusk, 0.35) : palette.dusk;
        const pts: [number, number][] = [[0, 0], [w, 0], [w, cy * 0.8]];
        for (let i = 12; i >= 0; i--) pts.push([(i / 12) * w, cy * (0.75 + 0.3 * Math.abs(Math.sin(i * 1.7 + clock * 0.3)))]);
        pts.push([0, cy * 0.8]);
        poly(ctx, pts, cloud, line);
        poly(ctx, [[0, 0], [w, 0], [w, cy * 0.45], [0, cy * 0.55]], darken(cloud, 0.25));
        for (const p of pops) {
          ctx.globalAlpha = Math.min(1, p.life * 3);
          text(ctx, p.text, p.x, p.y - (1 - Math.min(1, p.life)) * 26 * u, p.size * ui(), p.color, "center", 700);
          ctx.globalAlpha = 1;
        }
      };

      const ui = () => Math.max(c.u, 0.8);

      const drawHud = (ctx: Ctx) => {
        const { w, h } = c;
        const u = ui();
        for (let i = 0; i < LIVES; i++) {
          const r = 10 * u * Math.max(0, hearts[i].x);
          if (i < game.lives) gem(ctx, 24 * u + i * 28 * u, 24 * u, r, palette.berry, 4, Math.PI / 4, 2 * u);
          else gem(ctx, 24 * u + i * 28 * u, 24 * u, r, darken(palette.dusk, 0.4), 4, Math.PI / 4, 2 * u);
        }
        text(ctx, `Storm ${game.storm}`, 24 * u + LIVES * 28 * u, 24 * u, 18 * u, palette.starlight, "left", 600);
        text(ctx, String(game.score), w - 20 * u, 26 * u, 26 * u, palette.gold, "right", 700);
        const bw = Math.min(w * 0.42, 300 * u);
        const bx = w / 2 - bw / 2;
        const by = 56 * u;
        rounded(ctx, bx, by, bw, 18 * u, 9 * u, palette["turquoise-deep"], 2.5 * u);
        const half = bw / 2;
        const mine = Math.min(1, game.me.sparks / game.target);
        const theirs = Math.min(1, game.rival.sparks / game.target);
        if (mine > 0) rounded(ctx, bx, by, Math.max(18 * u, half * mine), 18 * u, 9 * u, palette.lagoon);
        if (theirs > 0) rounded(ctx, bx + bw - Math.max(18 * u, half * theirs), by, Math.max(18 * u, half * theirs), 18 * u, 9 * u, palette.berry);
        ctx.fillStyle = palette.moonlit;
        ctx.fillRect(w / 2 - 1.5 * u, by - 3 * u, 3 * u, 24 * u);
        text(ctx, `You ${game.me.sparks}`, bx - 10 * u, by + 9 * u, 16 * u, palette.seafoam, "right", 600);
        text(ctx, `${game.rival.sparks} Rival`, bx + bw + 10 * u, by + 9 * u, 16 * u, palette.berry, "left", 600);
        text(ctx, `first to ${game.target}`, w / 2, by + 32 * u, 13 * u, palette.starlight, "center", 500);
        if (c.touch && game.phase === "storm") {
          ctx.globalAlpha = game.me.cool > 0 ? 0.35 : 0.8;
          gem(ctx, w / 2, h * 0.9, Math.max(h * 0.07, 30), palette.moonlit, 8, Math.PI / 8, 2.5 * u);
          text(ctx, "Dash", w / 2, h * 0.9, 16 * u, palette.ink, "center", 600);
          ctx.globalAlpha = 1;
        }
        if (bannerText && banner.x > 0.02) {
          const pw = Math.min(w * 0.86, 460 * u);
          const y = h * 0.3 + (1 - banner.x) * 30 * u;
          ctx.globalAlpha = Math.min(1, banner.x);
          rounded(ctx, w / 2 - pw / 2, y, pw, 62 * u, 20 * u, palette.moonlit, 3 * u);
          text(ctx, bannerText.title, w / 2, y + 21 * u, 21 * u, palette.turquoise, "center", 600);
          text(ctx, bannerText.line, w / 2, y + 45 * u, 14 * u, palette.ink, "center", 500);
          ctx.globalAlpha = 1;
        }
        if (game.phase === "result" && lastEnd && resultPop.x > 0.02) {
          const e = lastEnd;
          card(ctx, resultPop.x, e.won ? `You take storm ${game.storm}` : "The rival takes it", `${e.mine} to ${e.theirs}${e.bonus ? `  ·  bonus +${e.bonus}` : ""}`, e.won ? "Next storm coming" : game.lives > 0 ? `${game.lives} ${game.lives === 1 ? "life" : "lives"} left` : "Out of lives");
        }
        if (game.phase === "ready") {
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = palette.space;
          ctx.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1;
          text(ctx, "Skyfork", w / 2, h * 0.42, 64 * u, palette.gold, "center", 600);
          text(ctx, "Race your rival for the sparks the lightning sheds", w / 2, h * 0.5, 18 * u, palette.starlight, "center", 500);
          if (best > 0) text(ctx, `Best ${best}`, w / 2, h * 0.56, 16 * u, palette.seafoam, "center", 500);
          text(ctx, c.touch ? "Tap to start" : "Space to start", w / 2, h * 0.63, 18 * u, palette.moonlit, "center", 600);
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
        const pw = Math.min(w * 0.8, 400 * u);
        const ph = 150 * u;
        ctx.save();
        ctx.translate(w / 2, h * 0.46);
        ctx.scale(scale, scale);
        rounded(ctx, -pw / 2, -ph / 2, pw, ph, 24 * u, palette.moonlit);
        text(ctx, title, 0, -ph / 2 + 40 * u, 32 * u, palette.ink, "center", 700);
        text(ctx, line, 0, -ph / 2 + 78 * u, 16 * u, palette.turquoise, "center", 600);
        if (foot) {
          ctx.beginPath();
          ctx.roundRect(-pw / 2, ph / 2 - 42 * u, pw, 42 * u, [0, 0, 24 * u, 24 * u]);
          ctx.fillStyle = palette.turquoise;
          ctx.fill();
          text(ctx, foot, 0, ph / 2 - 21 * u, 16 * u, palette.moonlit, "center", 600);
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
            game.step({ dir: dir(), dash: dashQueued });
            dashQueued = false;
            for (const e of game.take()) play(e);
          }
          for (const p of pops) p.life -= dt;
          pops.splice(0, pops.length, ...pops.filter((p) => p.life > 0));
          if (bannerText && (bannerText.left -= dt) <= 0) banner.target = 0;
          banner.step(dt);
          resultPop.step(dt);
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
            game.begin();
            return;
          }
          if (game.phase === "over") {
            if (clock - overAt > 1.2) restart();
            return;
          }
          if (p.action === "dash") dashQueued = true;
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
            cool: g.me.cool > 0 ? 1 : 0,
            bolts: bolts.join(" "),
            loot: g.sparks.map((s) => Math.round(s.x)).join(" "),
            balls: g.balls.map((b) => `${Math.round(b.x)}:${b.dir}:${b.warn > 0 ? 1 : 0}`).join(" "),
            hail: g.hail.map((h) => Math.round(h.x)).join(" "),
            rods: g.rods.map((r) => Math.round(r.x)).join(" "),
          };
        },
      };
    },
  );

export default mount;
