import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { clamp01, drawCard, drawStack, pill, sprite, steer, type Sprite } from "../../casino/deck";
import type { Picture } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { boardOf, COLUMNS, layout, prize } from "./rules";

type Phase = "idle" | "peek" | "play" | "between" | "settled";
interface Card {
  p: Picture;
  look: Sprite;
  up: boolean;
  at: number;
  done: boolean;
}
const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "twin-peek", label: "A memory board of face down picture cards", accent: palette.crystal, sayAt: "53%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let cards: Card[] = [];
  let open: number[] = [];
  let board = 0;
  let misses = 0;
  let bet = 0;
  let won = 0;
  let cursor = -1;
  const rule = () => boardOf(Math.max(1, board));

  const turn = (c: Card, up: boolean, at = t.now()) => {
    c.up = up;
    c.at = at;
  };
  const flip = (c: Card, now: number) => {
    const k = t.calm ? 1 : clamp01((now - c.at) / 220);
    return c.up ? k : 1 - k;
  };

  const sync = () => {
    t.set({ state: phase, board, misses, limit: rule().misses, faces: cards.map((c) => c.p).join(" "), open: open.join(","), done: cards.filter((c) => c.done).length, won, cursor });
    t.actions(phase === "idle" || phase === "settled" ? [{ id: "start", label: "Start", keys: ["Space", "Enter"], run: start, gold: true, stakes: true }] : []);
  };

  const start = () => {
    bet = t.bet();
    if (!t.stake(bet)) return;
    t.busy(true);
    t.say("");
    board = 0;
    won = 0;
    next();
  };

  const next = () => {
    board++;
    misses = 0;
    open = [];
    cursor = -1;
    const now = t.now();
    const gap = t.calm ? 0 : 40;
    cards = layout(rng, rule().pairs).map((p, i) => ({ p, look: sprite(now + i * gap), up: false, at: -1e9, done: false }));
    const shown = now + cards.length * gap + 200;
    for (const c of cards) turn(c, true, shown);
    phase = "peek";
    t.jingle("deal");
    sync();
    t.after(cards.length * gap + 200 + rule().peek, () => {
      for (const c of cards) turn(c, false);
      t.play("cardFlip");
      phase = "play";
      sync();
    });
  };

  const end = () => {
    phase = "settled";
    for (const c of cards) if (!c.up) turn(c, true);
    t.say(`Board ${board}`, won ? `+${won - bet}` : `−${bet}`);
    t.set({ outcome: won > bet ? "win" : won < bet ? "lose" : "push" });
    t.react(won > bet ? "sad" : "glad");
    t.jingle(won > bet ? "win" : "lose");
    t.busy(false);
    sync();
  };

  const pick = (i: number) => {
    const c = cards[i];
    if (phase !== "play" || !c || c.up || open.length >= 2) return;
    turn(c, true);
    open.push(i);
    t.play("cardFlip");
    if (open.length < 2) return sync();
    const [a, b] = open.map((k) => cards[k]);
    if (a.p === b.p) {
      a.done = b.done = true;
      open = [];
      t.jingle("match");
      if (cards.every((x) => x.done)) {
        phase = "between";
        const gross = prize(board, bet);
        won += gross;
        t.after(t.calm ? 120 : 420, () => {
          t.pay(gross, bet);
          t.say(`Board ${board} clear`, `+${gross}`);
          t.after(t.calm ? 600 : 1300, () => {
            if (phase !== "between") return;
            t.say("");
            next();
          });
        });
      }
      return sync();
    }
    misses++;
    t.react("think");
    sync();
    t.after(t.calm ? 350 : 750, () => {
      if (phase !== "play") return;
      turn(a, false);
      turn(b, false);
      open = [];
      t.jingle("miss");
      if (misses > rule().misses) return end();
      sync();
    });
  };

  const geometry = () => {
    const cols = COLUMNS[rule().pairs];
    const rows = cards.length / cols;
    const cw = Math.min((t.w * 0.7) / (cols * 1.14), (t.h * 0.66) / (rows * 1.4 * 1.12));
    return { cols, rows, cw };
  };
  const cell = (i: number) => {
    const { cols, rows, cw } = geometry();
    return { x: t.w * 0.45 + ((i % cols) - (cols - 1) / 2) * cw * 1.14, y: t.h * 0.53 + (Math.floor(i / cols) - (rows - 1) / 2) * cw * 1.4 * 1.12, w: cw };
  };

  t.host(t.w * 0.89, t.h * 0.3, t.w * 0.05);
  t.tap((x, y) => {
    cards.forEach((_, i) => {
      const c = cell(i);
      if (Math.abs(x - c.x) < c.w * 0.56 && Math.abs(y - c.y) < c.w * 0.76) pick(i);
    });
  });
  t.key((e) => {
    const d = STEP[e.code];
    if (phase !== "play") return false;
    if (d) {
      const { cols } = geometry();
      cursor = cursor < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, cursor + d[0] + d[1] * cols));
      sync();
      return true;
    }
    if (e.code === "Space" || e.code === "Enter") {
      pick(Math.max(0, cursor));
      return true;
    }
    return false;
  });

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    t.host(t.w * 0.89, t.h * 0.3, t.w * 0.05);
    const sx = t.w * 0.89;
    const sy = t.h * 0.64;
    drawStack(ctx, sx, sy, 8 * u);
    if (board) {
      pill(ctx, `Board ${board}`, sx, sy + 9 * u, 2.6 * u);
      const left = Math.max(0, rule().misses - misses + 1);
      for (let k = 0; k < rule().misses + 1; k++) {
        ctx.fillStyle = k < left ? palette.crystal : "rgba(232,237,255,0.18)";
        ctx.beginPath();
        ctx.arc(sx + (k - rule().misses / 2) * 2.6 * u, sy + 13.4 * u, 0.9 * u, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    cards.forEach((c, i) => {
      const g = cell(i);
      if (!steer(c.look, g.x, g.y, sx, sy, now, dt, t.calm)) return;
      drawCard(ctx, c.look.x, c.look.y, g.w, c.p, {
        flip: flip(c, now),
        lift: open.includes(i) ? 1.4 * u : 0,
        glow: i === cursor && phase === "play" ? palette.seafoam : c.done && phase !== "settled" ? palette.crystal : undefined,
        dim: phase === "settled" && !c.done,
      });
    });
  });

  sync();

  return () => t.dispose();
};

export default mount;
