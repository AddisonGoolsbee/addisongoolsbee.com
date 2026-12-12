import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { roundRect } from "../../casino/deck";
import { drawGlyph, mix, shade } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { at, LINES, score, STRIPS } from "./rules";

type Phase = "idle" | "spinning" | "settled";
interface Reel {
  pos: number;
  speed: number;
  stopAt: number | null;
  landed: number;
}
const TONES = [palette.gold, palette.crystal, palette.berry, palette.go, palette.portal];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "reel-snap", label: "Three reels you stop yourself", accent: palette.portal, sayAt: "88%" });
  const rng = createRng(randomSeed());
  const reels: Reel[] = STRIPS.map((s) => ({ pos: rng.int(0, s.length - 1), speed: 0, stopAt: null, landed: -1e9 }));
  let phase: Phase = "idle";
  let lines = 0;
  let wins: ReturnType<typeof score>["wins"] = [];
  let shownAt = 0;

  const live = () => reels.filter((r) => r.stopAt === null && r.speed > 0);

  const sync = () => {
    t.set({ state: phase, running: live().length, lines });
    if (phase === "spinning") t.actions([{ id: "stop", label: "Stop", keys: ["Space", "Enter"], run: next, gold: true, off: !live().length }]);
    else t.actions([{ id: "spin", label: "Spin", keys: ["Space", "Enter"], run: spin, gold: true, stakes: true }]);
  };

  const spin = () => {
    lines = t.bet();
    if (!t.stake(lines)) return;
    t.busy(true);
    t.say("");
    wins = [];
    t.play("spin");
    reels.forEach((r, i) => {
      r.stopAt = null;
      r.speed = 8 + i * 0.7;
    });
    phase = "spinning";
    t.set({ win: "" });
    sync();
  };

  const stop = (i: number) => {
    const r = reels[i];
    if (!r || phase !== "spinning") return;
    r.stopAt = Math.floor(r.pos - 0.3);
    sync();
  };

  const next = () => stop(reels.indexOf(live()[0]));

  const settle = () => {
    const stops = reels.map((r) => Math.round(r.pos));
    const result = score(stops, lines);
    wins = result.wins;
    shownAt = t.now();
    phase = "settled";
    t.pay(result.gross, lines, [t.w / 2, t.h * 0.5]);
    const top = Math.max(0, ...wins.map((w) => w.pay));
    if (result.gross) t.say(top > 1 ? "Three in a row!" : "A pair", `+${result.gross}`);
    t.set({ win: result.gross, stops: stops.join(",") });
    t.busy(false);
    sync();
  };

  const geometry = () => {
    const u = t.w / 100;
    const cell = 15.5 * u;
    return { u, cell, x0: t.w / 2 - 1.5 * cell, y0: t.h * 0.5 - 1.5 * cell };
  };

  t.host(t.w * 0.885, t.h * 0.34, t.w * 0.05);
  t.tap((x, y) => {
    const g = geometry();
    if (phase === "spinning" && y > g.y0 - g.cell && y < g.y0 + g.cell * 4 && x > g.x0 - g.cell && x < g.x0 + g.cell * 4) next();
  });

  t.draw((ctx, now, dt) => {
    for (const r of reels) {
      if (!r.speed) continue;
      r.pos -= (r.speed * dt) / 1000;
      if (r.stopAt !== null && r.pos <= r.stopAt) {
        r.pos = r.stopAt;
        r.speed = 0;
        r.landed = now;
        t.play("reelStop");
        if (phase === "spinning" && reels.every((x) => !x.speed)) t.after(t.calm ? 60 : 260, settle);
        else sync();
      }
    }
    t.host(t.w * 0.885, t.h * 0.34, t.w * 0.05);
    const { u, cell, x0, y0 } = geometry();
    const pad = 2.2 * u;
    const lit = phase === "idle" ? t.bet() : lines;
    ctx.fillStyle = shade(palette.portal, -0.55);
    roundRect(ctx, x0 - pad * 1.6, y0 - pad * 1.6, cell * 3 + pad * 3.2, cell * 3 + pad * 3.2, 3 * u);
    ctx.fill();
    ctx.fillStyle = palette.gold;
    roundRect(ctx, x0 - pad, y0 - pad, cell * 3 + pad * 2, cell * 3 + pad * 2, 2.2 * u);
    ctx.fill();
    LINES.forEach((rows, k) => {
      ctx.fillStyle = k < lit ? TONES[k] : "rgba(232,237,255,0.14)";
      for (const [side, row] of [[-1, rows[0]], [1, rows[2]]] as const) {
        ctx.beginPath();
        ctx.arc(side < 0 ? x0 - pad * 2.6 : x0 + cell * 3 + pad * 2.6, y0 + (row + 0.5) * cell + (k > 2 ? (k === 3 ? -1 : 1) * side * 1.6 * u : 0), 1 * u, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    reels.forEach((r, i) => {
      const x = x0 + i * cell;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + u * 0.3, y0, cell - u * 0.6, cell * 3);
      ctx.clip();
      ctx.fillStyle = i % 2 ? palette.cream : mix(palette.cream, palette.portal, 0.12);
      ctx.fillRect(x, y0, cell, cell * 3);
      const since = now - r.landed;
      const bounce = !t.calm && since < 320 ? Math.sin((since / 320) * Math.PI * 2) * (1 - since / 320) * 0.12 : 0;
      const base = Math.floor(r.pos);
      const frac = r.pos - base - bounce;
      ctx.globalAlpha = 1 - Math.min(1, r.speed / 10) * 0.35;
      for (let k = -2; k <= 2; k++) drawGlyph(ctx, at(STRIPS[i], base + k), x + cell / 2, y0 + (k + 1 - frac + 0.5) * cell, cell * 0.32);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(5,7,15,0.3)";
      ctx.fillRect(x, y0, cell, cell * 0.22);
      ctx.fillRect(x, y0 + cell * 2.78, cell, cell * 0.22);
      ctx.restore();
      ctx.fillStyle = r.speed > 0 && r.stopAt === null ? (r === live()[0] ? palette.berry : shade(palette.berry, -0.4)) : palette.go;
      ctx.beginPath();
      ctx.arc(x + cell / 2, y0 + cell * 3 + pad * 2.4, 1 * u, 0, Math.PI * 2);
      ctx.fill();
    });
    if (phase === "settled" && wins.length) {
      const k = Math.floor((now - shownAt) / 900) % wins.length;
      const pulse = 0.65 + 0.35 * Math.sin((now - shownAt) / 140);
      wins.forEach((w, j) => {
        if (wins.length > 1 && j !== k && !t.calm) return;
        ctx.strokeStyle = TONES[w.line];
        ctx.globalAlpha = t.calm ? 1 : pulse;
        ctx.lineWidth = 1.1 * u;
        ctx.lineJoin = "round";
        ctx.beginPath();
        w.rows.forEach((row, reel) => (reel ? ctx.lineTo : ctx.moveTo).call(ctx, x0 + (reel + 0.5) * cell, y0 + (row + 0.5) * cell));
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
    }
  });

  sync();

  return () => {
    if (phase === "spinning") {
      for (const r of reels) {
        r.pos = r.stopAt ?? Math.floor(r.pos);
        r.speed = 0;
      }
      settle();
    }
    t.dispose();
  };
};

export default mount;
