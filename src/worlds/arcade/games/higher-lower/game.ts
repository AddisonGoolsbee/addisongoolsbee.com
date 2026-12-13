import { palette } from "../../../../palette";
import { drawCard, drawStack, flipOf, font, pill, roundRect, sprite, steer, type Sprite } from "../../casino/deck";
import { createRng, randomSeed } from "../../casino/rng";
import { sound } from "../../casino/sound";
import { createTable, PRIMARY } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { countsOf, COPIES, freshShoe, HOLE, HOLES, LADDER, potFor, RANKS, RESHUFFLE, TOP, wins, type Side } from "./rules";

type Phase = "idle" | "guess" | "turning" | "settled";
interface Card {
  n: number;
  look: Sprite;
}
const STREAK = "arcade:higher-lower:streak";

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "higher-lower", label: "A numbered card and the next one face down", accent: palette.lagoon, sayAt: "61%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let shoe: number[] = freshShoe(rng);
  let current: Card | null = null;
  let next: Card | null = null;
  let steps = 0;
  let stake = 0;
  let picked: Side | null = null;
  let streak = Number(localStorage.getItem(STREAK)) || 0;
  let shuffledAt = -1e9;

  const sync = () => {
    t.set({ state: phase, card: current?.n ?? 0, steps, pot: steps ? potFor(steps, stake) : 0, shoe: countsOf(shoe).join(""), left: shoe.length, streak });
    t.streak(streak, "banked in a row");
    t.card(`<p class="text-[2cqw] font-extrabold uppercase tracking-[0.08em] text-muted">Call the next card</p><p>Same number loses</p><p>The black hole loses</p><p class="text-[2cqw] text-muted">Bank whenever you like</p>`);
    if (phase === "guess") {
      const bank = steps > 0;
      t.actions([
        { id: "lower", label: "Lower", cap: "↓", keys: ["ArrowDown", "KeyS"], run: () => guess("lower"), left: true, off: current!.n === 1 },
        { id: "higher", label: "Higher", cap: "↑", keys: ["ArrowUp", "KeyW"], run: () => guess("higher"), left: true, off: current!.n === RANKS },
        { id: "bank", label: bank ? `Bank ${potFor(steps, stake)}` : "Bank", cap: "Space", keys: PRIMARY, run: bankIt, gold: bank, off: !bank },
      ]);
    } else if (phase === "idle" || phase === "settled") t.actions([{ id: "deal", label: "Deal", cap: "Space", keys: PRIMARY, run: deal, gold: true, stakes: true }]);
    else t.actions([]);
  };

  const draw = (delay = 0): Card => {
    const at = t.now() + delay;
    return { n: shoe.pop()!, look: sprite(at, -1) };
  };

  const deal = () => {
    const b = t.bet();
    if (!t.stake(b)) return;
    stake = b;
    t.busy(true);
    t.showBet(stake);
    t.say("");
    if (shoe.length < RESHUFFLE) {
      shoe = freshShoe(rng);
      shuffledAt = t.now();
      sound.deal();
    }
    next = null;
    current = draw();
    while (current.n === HOLE) {
      if (!shoe.length) shoe = freshShoe(rng);
      current = draw();
    }
    current.look.flipAt = t.now() + 120;
    steps = 0;
    picked = null;
    phase = "guess";
    sound.deal();
    sync();
  };

  const guess = (side: Side) => {
    if (phase !== "guess" || !current) return;
    if ((side === "higher" && current.n === RANKS) || (side === "lower" && current.n === 1)) return;
    picked = side;
    next = draw();
    next.look.flipAt = t.now() + (t.calm ? 0 : 180);
    phase = "turning";
    sound.tap();
    sync();
    t.after(t.calm ? 40 : 430, reveal);
  };

  const reveal = () => {
    if (!current || !next || !picked) return;
    sound.flip();
    if (!wins(picked, current.n, next.n)) {
      lose(next.n === HOLE ? "Black hole" : next.n === current.n ? "Same number" : `${next.n}, not ${picked}`);
      return;
    }
    steps++;
    current = next;
    next = null;
    sound.step(steps);
    if (steps >= TOP || shoe.length === 0) return bankIt();
    phase = "guess";
    picked = null;
    sync();
  };

  const lose = (why: string) => {
    phase = "settled";
    streak = 0;
    localStorage.setItem(STREAK, "0");
    t.pay(0, stake);
    t.say(why, `−${stake}`);
    t.set({ outcome: "lose" });
    t.busy(false);
    t.showBet(null);
    sync();
  };

  const bankIt = () => {
    if (!steps || (phase !== "guess" && phase !== "turning")) return;
    const gross = potFor(steps, stake);
    phase = "settled";
    streak = gross > stake ? streak + 1 : streak;
    localStorage.setItem(STREAK, String(streak));
    t.pay(gross, stake, [t.w * 0.6, rungY(steps)], streak);
    t.say(`Banked ${gross}`, gross > stake ? `+${gross - stake}` : "coins back");
    t.set({ outcome: gross > stake ? "win" : "push" });
    t.busy(false);
    t.showBet(null);
    sync();
  };

  const rungY = (k: number) => t.h * 0.84 - (k / TOP) * t.h * 0.66;

  t.key((e) => {
    if (phase === "guess" && (e.code === "ArrowUp" || e.code === "KeyW")) return guess("higher"), true;
    if (phase === "guess" && (e.code === "ArrowDown" || e.code === "KeyS")) return guess("lower"), true;
    return false;
  });

  const face = (n: number) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    if (n === HOLE) {
      for (const [r, c] of [[0.36, palette.plum], [0.26, palette["plum-deep"]], [0.15, palette.abyss]] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(0, 0, w * r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    ctx.fillStyle = palette.ink;
    ctx.font = font(w * 0.62, 600);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(n), 0, -h * 0.06);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * w * 0.085;
      ctx.fillStyle = palette.turquoise;
      ctx.beginPath();
      ctx.arc(x, h * 0.34, w * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  t.tap((x, y) => {
    if (phase !== "guess" || !current) return;
    const cx = t.w * 0.22;
    if (Math.abs(x - cx) < t.w * 0.1 && Math.abs(y - t.h * 0.4) < t.h * 0.3) guess(y < t.h * 0.4 ? "higher" : "lower");
  });

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    const sx = t.w * 0.08;
    const sy = t.h * 0.4;
    t.pot(t.w * 0.08, t.h * 0.66);
    drawStack(ctx, sx, sy, 7 * u, Math.max(1, Math.ceil(shoe.length / 4)));
    t.pile(t.w * 0.08, t.h * 0.68, phase === "guess" || phase === "turning" ? stake : 0);
    const cw = 14 * u;
    if (current && steer(current.look, t.w * 0.22, t.h * 0.4, sx, sy, now, dt, t.calm))
      drawCard(ctx, current.look.x, current.look.y, cw, null, { flip: flipOf(current.look, now, t.calm) }, face(current.n));
    if (next && steer(next.look, t.w * 0.43, t.h * 0.4, sx, sy, now, dt, t.calm)) drawCard(ctx, next.look.x, next.look.y, cw, null, { flip: flipOf(next.look, now, t.calm) }, face(next.n));
    if (phase === "guess" && current) {
      if (current.n < RANKS) pill(ctx, "▲ higher", t.w * 0.22, t.h * 0.4 - cw * 0.92, 2.2 * u, palette.cream);
      if (current.n > 1) pill(ctx, "▼ lower", t.w * 0.22, t.h * 0.4 + cw * 0.92, 2.2 * u, palette.cream);
    }
    if (picked && phase === "turning") pill(ctx, picked, t.w * 0.43, t.h * 0.4 - cw * 0.92, 2.2 * u, palette.gold);

    const lx = t.w * 0.6;
    ctx.fillStyle = palette.ink;
    roundRect(ctx, lx - 6.5 * u, rungY(TOP) - 3 * u, 13 * u, rungY(0) - rungY(TOP) + 6 * u, 2.5 * u);
    ctx.fill();
    const b = phase === "idle" || phase === "settled" ? t.bet() : stake;
    for (let k = 1; k <= TOP; k++) {
      const y = rungY(k);
      const on = k === steps && (phase === "guess" || phase === "turning");
      const reached = k <= steps && phase !== "idle";
      ctx.fillStyle = on ? palette.gold : reached ? palette["lagoon-deep"] : palette["turquoise-deep"];
      roundRect(ctx, lx - 5.5 * u, y - 1.6 * u, 11 * u, 3.2 * u, 1.2 * u);
      ctx.fill();
      ctx.fillStyle = on ? palette.ink : palette.starlight;
      ctx.font = font(2.1 * u, 600);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(LADDER[k] * b), lx, y + 0.1 * u);
    }
    ctx.font = font(1.9 * u, 700);
    ctx.fillStyle = palette.starlight;
    ctx.fillText("Pot", lx, rungY(0) + 1.5 * u);

    const counts = countsOf(shoe);
    const rx = t.w * 0.32;
    const ry = t.h * 0.72;
    ctx.font = font(1.9 * u, 700);
    ctx.fillStyle = palette.starlight;
    ctx.textAlign = "center";
    ctx.fillText(now - shuffledAt < 1500 ? "New shoe" : `Left in the shoe · ${shoe.length}`, rx, ry - 5.4 * u);
    for (let n = 0; n <= RANKS; n++) {
      const x = rx + (n - RANKS / 2) * 4.2 * u;
      ctx.fillStyle = palette.starlight;
      ctx.font = font(2.1 * u, 600);
      ctx.fillText(n === HOLE ? "◉" : String(n), x, ry - 2.4 * u);
      for (let c = 0; c < (n === HOLE ? HOLES : COPIES); c++) {
        ctx.fillStyle = c < counts[n] ? (n === HOLE ? palette.plum : palette.gold) : palette.dusk;
        roundRect(ctx, x - 1.3 * u, ry - 0.6 * u + c * 2.2 * u, 2.6 * u, 1.6 * u, 0.6 * u);
        ctx.fill();
      }
    }
  });

  t.showBet(null);
  sync();

  return () => {
    if (phase === "turning") reveal();
    if (phase === "guess" && steps) bankIt();
    else if (phase === "guess") t.refund(stake);
    t.dispose();
  };
};

export default mount;
