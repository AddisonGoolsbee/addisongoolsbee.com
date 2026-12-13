import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { drawCard, drawStack, pill, sprite, steer, type Sprite } from "../../casino/deck";
import type { Picture } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { anyPair, canClear, clear, COLS, multiplier, ROWS, shuffled } from "./rules";

type Phase = "idle" | "play" | "settled";
interface Card {
  p: Picture;
  look: Sprite;
  gone?: number;
}
const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "pair-drift", label: "A grid of picture cards", accent: palette.lagoon, sayAt: "53%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let grid: Card[] = [];
  let deck: Card[] = [];
  let leaving: Card[] = [];
  let picked = -1;
  let cursor = -1;
  let bet = 0;
  let cleared = 0;

  const left = () => grid.length + deck.length;
  const sync = () => {
    const dealing = grid.some((c) => t.now() < c.look.at);
    t.set({ state: phase, left: left(), picked, cursor, cleared, dealing, grid: grid.map((c) => c.p).join(" ") });
    t.actions(phase === "play" ? [] : [{ id: "deal", label: "Deal", keys: ["Space", "Enter"], run: deal, gold: true, stakes: true }]);
  };

  const deal = () => {
    bet = t.bet();
    if (!t.stake(bet)) return;
    t.busy(true);
    t.say("");
    const now = t.now();
    const all = shuffled(rng).map((p, i) => ({ p, look: sprite(now + (t.calm ? 0 : Math.min(i, COLS * ROWS) * 45)) }));
    grid = all.slice(0, COLS * ROWS);
    deck = all.slice(COLS * ROWS);
    leaving = [];
    picked = -1;
    cleared = 0;
    phase = "play";
    t.jingle("deal");
    sync();
    t.after(COLS * ROWS * 45, () => (phase === "play" && !anyPair(grid) ? settle() : sync()));
  };

  const settle = () => {
    phase = "settled";
    const gross = bet * multiplier(left());
    t.pay(gross, bet);
    t.say(left() ? `${left()} left` : "Cleared!", gross > bet ? `+${gross - bet}` : gross < bet ? `−${bet}` : "");
    t.set({ outcome: gross > bet ? "win" : gross < bet ? "lose" : "push" });
    t.busy(false);
    sync();
  };

  const pick = (i: number) => {
    if (phase !== "play" || i < 0 || i >= grid.length || t.now() < grid[i].look.at) return;
    if (picked < 0 || picked === i) {
      picked = picked === i ? -1 : i;
      t.play("cardFlip");
      return sync();
    }
    if (!canClear(grid, picked, i)) {
      picked = i;
      t.jingle("miss");
      t.dealer.look(0);
      return sync();
    }
    const now = t.now();
    for (const k of [picked, i]) {
      grid[k].gone = now;
      leaving.push(grid[k]);
    }
    const next = clear(grid, deck, picked, i);
    for (const c of next.refill) c.look = sprite(now + 120);
    if (next.refill.length) t.after(120, sync);
    grid = next.grid;
    deck = next.deck;
    cursor = Math.min(cursor, grid.length - 1);
    picked = -1;
    cleared++;
    t.jingle("match");
    if (cleared % 4 === 0) t.react("think");
    if (!anyPair(grid)) t.after(t.calm ? 100 : 500, settle);
    sync();
  };

  const cell = (i: number) => {
    const u = t.w / 100;
    return { x: t.w * 0.44 + ((i % COLS) - (COLS - 1) / 2) * 11 * u, y: t.h * 0.53 + (Math.floor(i / COLS) - (ROWS - 1) / 2) * 13.6 * u, w: 9 * u };
  };

  t.host(t.w * 0.88, t.h * 0.3, t.w * 0.05);
  t.tap((x, y) => {
    grid.forEach((_, i) => {
      const c = cell(i);
      if (Math.abs(x - c.x) < c.w * 0.58 && Math.abs(y - c.y) < c.w * 0.75) pick(i);
    });
  });
  t.key((e) => {
    const d = STEP[e.code];
    if (d && phase === "play") {
      const c = cursor < 0 ? 0 : Math.max(0, Math.min(grid.length - 1, cursor + d[0] + d[1] * COLS));
      cursor = c;
      sync();
      return true;
    }
    if ((e.code === "Space" || e.code === "Enter") && phase === "play") {
      pick(Math.max(0, cursor));
      return true;
    }
    return false;
  });

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    t.host(t.w * 0.88, t.h * 0.3, t.w * 0.05);
    const sx = t.w * 0.88;
    const sy = t.h * 0.62;
    if (deck.length || phase === "idle") drawStack(ctx, sx, sy, 8 * u, Math.min(4, deck.length || 4));
    if (phase !== "idle") pill(ctx, String(deck.length), sx, sy + 8.4 * u, 2.8 * u, palette.night, palette.starlight);
    leaving = leaving.filter((c) => now - c.gone! < 320);
    for (const c of leaving) {
      const k = 1 - (now - c.gone!) / 320;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(c.look.x, c.look.y - (1 - k) * 6 * u);
      ctx.scale(0.6 + k * 0.4, 0.6 + k * 0.4);
      drawCard(ctx, 0, 0, 9 * u, c.p);
      ctx.restore();
    }
    grid.forEach((c, i) => {
      const g = cell(i);
      if (!steer(c.look, g.x, g.y, sx, sy, now, dt, t.calm)) return;
      const lift = i === picked ? 2 * u : 0;
      drawCard(ctx, c.look.x, c.look.y - lift, g.w, c.p, { glow: i === picked ? palette.gold : i === cursor && phase === "play" ? palette.seafoam : undefined, dim: phase === "settled" });
    });
  });

  sync();

  return () => {
    if (phase === "play") settle();
    t.dispose();
  };
};

export default mount;
