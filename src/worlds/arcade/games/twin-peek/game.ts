import { palette } from "../../../../palette";
import { clamp01, drawCard, drawStack, pill, roundRect, sprite, steer, type Sprite } from "../../casino/deck";
import { drawGlyph, GLYPH_COLOR, mix, type Glyph } from "../../casino/glyphs";
import { createRng, randomSeed } from "../../casino/rng";
import { sound } from "../../casino/sound";
import { createTable, PRIMARY } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { COLS, layout, MISSES, PEEK_CARDS, PEEK_MS, PRIZES, prizeFor } from "./rules";

type Phase = "idle" | "peek" | "play" | "ending" | "settled";
interface Card {
  p: Glyph;
  look: Sprite;
  up: boolean;
  at: number;
  done: boolean;
}
const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
const STREAK = "arcade:twin-peek:streak";

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "twin-peek", label: "A memory board of face down picture cards", accent: palette.crystal });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let cards: Card[] = [];
  let open: number[] = [];
  let misses = 0;
  let stake = 0;
  let cursor = 0;
  let streak = Number(localStorage.getItem(STREAK)) || 0;
  let hide: (() => void) | null = null;

  const turn = (c: Card, up: boolean, at = t.now()) => {
    c.up = up;
    c.at = at;
  };
  const flipOf = (c: Card, now: number) => {
    const k = t.calm ? 1 : clamp01((now - c.at) / 160);
    return c.up ? k : 1 - k;
  };

  const payCard = () => {
    const rows = PRIZES.map(([most, pays], i) => {
      const from = i ? PRIZES[i - 1][0] + 1 : 0;
      const on = phase !== "idle" && misses >= from && misses <= most;
      return `<div class="flex justify-between gap-[2cqw] rounded-lg px-[0.8cqw] ${on ? "bg-gold" : ""}"><span>${from === most ? most : `${from}–${most}`} missed</span><span class="font-display font-semibold">${pays === 1 ? "back" : `×${pays}`}</span></div>`;
    }).join("");
    t.card(`<p class="text-[2cqw] font-extrabold uppercase tracking-[0.08em] text-muted">Clear the board</p>${rows}<p class="mt-[0.6cqw] text-[2cqw] text-muted">${MISSES} misses and it is gone</p>`);
  };

  const sync = () => {
    t.set({ state: phase, misses, limit: MISSES, faces: phase === "play" ? "" : cards.map((c) => c.p).join(" "), shown: cards.map((c) => (c.up ? c.p : "-")).join(" "), open: open.join(","), done: cards.filter((c) => c.done).length, cursor });
    t.streak(streak, "boards in a row");
    payCard();
    t.actions(phase === "idle" || phase === "settled" ? [{ id: "start", label: "Deal", cap: "Space", keys: PRIMARY, run: start, gold: true, stakes: true }] : []);
  };

  const start = () => {
    const b = t.bet();
    if (!t.stake(b)) return;
    stake = b;
    t.busy(true);
    t.showBet(stake);
    t.say("");
    misses = 0;
    open = [];
    hide = null;
    const now = t.now();
    const gap = t.calm ? 0 : 22;
    cards = layout(rng).map((p, i) => ({ p, look: sprite(now + i * gap), up: false, at: -1e9, done: false }));
    const shown = now + cards.length * gap + 120;
    for (const c of rng.shuffle([...cards]).slice(0, PEEK_CARDS)) turn(c, true, shown);
    phase = "peek";
    sound.deal();
    sync();
    t.after(cards.length * gap + 120 + PEEK_MS, () => {
      for (const c of cards) if (c.up) turn(c, false);
      sound.flip();
      phase = "play";
      sync();
    });
  };

  const end = (cleared: boolean) => {
    phase = "settled";
    hide = null;
    for (const c of cards) if (!c.up) turn(c, true);
    const gross = cleared ? prizeFor(misses, stake) : 0;
    streak = gross > stake ? streak + 1 : gross === stake ? streak : 0;
    localStorage.setItem(STREAK, String(streak));
    t.pay(gross, stake, "pot", streak);
    t.say(cleared ? (misses === 0 ? "Perfect board" : `Cleared, ${misses} missed`) : "Out of misses", gross > stake ? `+${gross - stake}` : gross === stake ? "coins back" : `−${stake}`);
    t.set({ outcome: gross > stake ? "win" : gross === stake ? "push" : "lose" });
    t.busy(false);
    t.showBet(null);
    sync();
  };

  const pick = (i: number) => {
    const c = cards[i];
    if (phase !== "play" || !c || c.done) return;
    if (hide) hide();
    if (c.up) return;
    cursor = i;
    turn(c, true);
    open.push(i);
    sound.flip();
    if (open.length < 2) return sync();
    const [a, b] = open.map((k) => cards[k]);
    if (a.p === b.p) {
      a.done = b.done = true;
      open = [];
      sound.step(cards.filter((x) => x.done).length / 2);
      if (cards.every((x) => x.done)) {
        phase = "ending";
        t.after(t.calm ? 60 : 260, () => end(true));
      }
      return sync();
    }
    misses++;
    sound.lose();
    if (misses >= MISSES) {
      phase = "ending";
      sync();
      t.after(t.calm ? 60 : 380, () => end(false));
      return;
    }
    t.shake();
    const pair = [a, b];
    const close = () => {
      if (hide !== close) return;
      hide = null;
      for (const x of pair) turn(x, false);
      open = [];
      sync();
    };
    hide = close;
    t.after(t.calm ? 300 : 650, close);
    sync();
  };

  const cell = (i: number) => {
    const rows = cards.length / COLS || 4;
    const cw = Math.min((t.w * 0.56) / (COLS * 1.16), (t.h * 0.78) / (rows * 1.4 * 1.1));
    return { x: t.w * 0.4 + ((i % COLS) - (COLS - 1) / 2) * cw * 1.16, y: t.h * 0.53 + (Math.floor(i / COLS) - (rows - 1) / 2) * cw * 1.4 * 1.1, w: cw };
  };

  t.tap((x, y) => {
    cards.forEach((_, i) => {
      const c = cell(i);
      if (Math.abs(x - c.x) < c.w * 0.56 && Math.abs(y - c.y) < c.w * 0.76) pick(i);
    });
  });
  t.key((e) => {
    if (phase !== "play") return false;
    const d = STEP[e.code];
    if (d) {
      const x = (cursor % COLS) + d[0];
      const y = Math.floor(cursor / COLS) + d[1];
      if (x >= 0 && x < COLS && y >= 0 && y < cards.length / COLS) cursor = y * COLS + x;
      sync();
      return true;
    }
    if (PRIMARY.includes(e.code)) {
      pick(cursor);
      return true;
    }
    return false;
  });

  const face = (g: Glyph) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = mix(palette.cream, GLYPH_COLOR[g], 0.3);
    roundRect(ctx, -w * 0.4, -h * 0.4, w * 0.8, h * 0.8, w * 0.08);
    ctx.fill();
    drawGlyph(ctx, g, 0, 0, w * 0.32);
  };

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    const sx = t.w * 0.08;
    const sy = t.h * 0.5;
    t.pot(t.w * 0.08, t.h * 0.78);
    drawStack(ctx, sx, sy, 7 * u);
    t.pile(t.w * 0.08, t.h * 0.82, phase === "peek" || phase === "play" ? stake : 0);
    if (phase !== "idle") {
      const mx = t.w * 0.4;
      const my = t.h * 0.075;
      for (let k = 0; k < MISSES; k++) {
        ctx.fillStyle = k < misses ? palette.berry : palette.dusk;
        ctx.beginPath();
        ctx.arc(mx + (k - (MISSES - 1) / 2) * 3.2 * u, my, 1.1 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = 0.4 * u;
        ctx.stroke();
      }
      if (phase === "peek") pill(ctx, "Remember these four", mx, my + 4 * u, 2.2 * u, palette.gold);
    }
    cards.forEach((c, i) => {
      const g = cell(i);
      if (!steer(c.look, g.x, g.y, sx, sy, now, dt, t.calm)) return;
      const ring = phase === "play" && i === cursor && !c.done ? palette.gold : undefined;
      drawCard(ctx, c.look.x, c.look.y, g.w, null, { flip: flipOf(c, now), lift: open.includes(i) ? 1.2 * u : 0, ring, dim: phase === "settled" && !c.done }, face(c.p));
    });
  });

  t.showBet(null);
  sync();

  return () => {
    if (phase === "peek" || phase === "play") end(false);
    else if (phase === "ending") end(cards.every((c) => c.done));
    t.dispose();
  };
};

export default mount;
