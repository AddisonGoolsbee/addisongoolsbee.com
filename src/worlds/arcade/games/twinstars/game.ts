import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { clamp01, drawCard, roundRect, springOut } from "../../casino/deck";
import { drawGlyph, GLYPH_COLOR, mix, type Glyph } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { COLS, layout, MOVES, payout, ROWS } from "./rules";

type Phase = "idle" | "play" | "peek" | "settled";
interface Tile {
  g: Glyph;
  up: boolean;
  matched: boolean;
  at: number;
  flipAt: number;
}
const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "twinstars", label: "A grid of face down tiles", accent: palette.crystal, sayAt: "8.5%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let tiles: Tile[] = layout(rng).map((g, i) => ({ g, up: false, matched: false, at: i * 30, flipAt: -1e9 }));
  let open: number[] = [];
  let moves = MOVES;
  let pairs = 0;
  let wager = 0;
  let cursor = -1;
  let unpeek: (() => void) | null = null;

  const sync = () => {
    t.set({ state: phase, moves, pairs, open: open.join(","), cursor, faces: phase === "idle" ? "" : tiles.map((x) => (x.up ? x.g : "-")).join(" ") });
    t.actions(phase === "idle" || phase === "settled" ? [{ id: "deal", label: "Deal", keys: ["Space", "Enter"], run: deal, gold: true, stakes: true }] : []);
  };

  const turn = (tile: Tile, up: boolean) => {
    tile.up = up;
    tile.flipAt = t.now();
  };

  const deal = () => {
    wager = t.bet();
    if (!t.stake(wager)) return;
    t.busy(true);
    t.say("");
    const now = t.now();
    tiles = layout(rng).map((g, i) => ({ g, up: false, matched: false, at: now + (t.calm ? 0 : (i % COLS) * 35 + Math.floor(i / COLS) * 60), flipAt: -1e9 }));
    open = [];
    moves = MOVES;
    pairs = 0;
    phase = "play";
    sync();
  };

  const settle = () => {
    for (const x of tiles) if (!x.up) turn(x, true);
    phase = "settled";
    const gross = payout(pairs, wager);
    t.pay(gross, wager);
    const net = gross - wager;
    t.say(`${pairs} of ${tiles.length / 2}`, net > 0 ? `+${net}` : net < 0 ? `−${-net}` : "");
    t.set({ outcome: net > 0 ? "win" : net < 0 ? "lose" : "push" });
    t.busy(false);
    sync();
  };

  const pick = (i: number) => {
    const tile = tiles[i];
    if (phase === "peek" && !tile?.up) unpeek?.();
    if (phase !== "play" || !tile || tile.up || t.now() < tile.at) return;
    turn(tile, true);
    t.play("cardFlip");
    open.push(i);
    if (open.length === 2) {
      moves--;
      const [a, b] = open.map((k) => tiles[k]);
      if (a.g === b.g) {
        a.matched = b.matched = true;
        pairs++;
        open = [];
        t.play("chipBet");
        if (pairs === tiles.length / 2 || !moves) return settle();
      } else {
        phase = "peek";
        unpeek = () => {
          unpeek = null;
          turn(a, false);
          turn(b, false);
          open = [];
          phase = "play";
          if (!moves) settle();
        };
        t.after(t.calm ? 450 : 750, () => {
          unpeek?.();
          sync();
        });
      }
    }
    sync();
  };

  const grid = (i: number) => {
    const u = t.w / 100;
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    return { x: t.w / 2 + (c - (COLS - 1) / 2) * 13.4 * u, y: t.h * 0.53 + (r - (ROWS - 1) / 2) * 17.6 * u, w: 11 * u };
  };

  t.tap((x, y) => {
    tiles.forEach((_, i) => {
      const g = grid(i);
      if (Math.abs(x - g.x) < g.w * 0.6 && Math.abs(y - g.y) < g.w * 0.8) pick(i);
    });
  });
  t.key((e) => {
    const d = STEP[e.code];
    if (d && phase !== "idle") {
      if (cursor < 0) cursor = 0;
      else {
        const c = (cursor % COLS) + d[0];
        const r = Math.floor(cursor / COLS) + d[1];
        cursor = ((r + ROWS) % ROWS) * COLS + ((c + COLS) % COLS);
      }
      sync();
      return true;
    }
    if ((e.code === "Space" || e.code === "Enter") && (phase === "play" || phase === "peek")) {
      pick(Math.max(0, cursor));
      return true;
    }
    return false;
  });

  t.draw((ctx, now) => {
    const u = t.w / 100;
    for (let k = 0; k < MOVES; k++) {
      ctx.fillStyle = k < moves ? palette.crystal : mix(palette.night, palette.crystal, 0.25);
      ctx.beginPath();
      ctx.arc(t.w / 2 + (k - (MOVES - 1) / 2) * 2.7 * u, 6.2 * u, 0.85 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    tiles.forEach((tile, i) => {
      const g = grid(i);
      const s = phase === "idle" ? 1 : springOut((now - tile.at) / 340);
      if (s <= 0) return;
      const f = clamp01((now - tile.flipAt) / (t.calm ? 1 : 260));
      const p = tile.up ? f : 1 - f;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.scale(s, s);
      if (i === cursor && phase !== "idle") {
        ctx.fillStyle = palette.gold;
        roundRect(ctx, -g.w * 0.6, -g.w * 0.76, g.w * 1.2, g.w * 1.52, g.w * 0.16);
        ctx.fill();
      }
      if (p < 0.5) drawCard(ctx, 0, 0, g.w, null, { flip: p });
      else {
        const h = g.w * 1.4;
        ctx.scale(Math.max(0.02, Math.abs(Math.cos(p * Math.PI))), 1);
        ctx.fillStyle = tile.matched ? mix(palette.night, GLYPH_COLOR[tile.g], 0.3) : palette.night;
        roundRect(ctx, -g.w / 2, -h / 2, g.w, h, g.w * 0.1);
        ctx.fill();
        ctx.lineWidth = g.w * 0.05;
        ctx.strokeStyle = tile.matched ? GLYPH_COLOR[tile.g] : palette.dusk;
        ctx.stroke();
        ctx.globalAlpha = phase === "settled" && !tile.matched ? 0.45 : 1;
        drawGlyph(ctx, tile.g, 0, 0, g.w * 0.33);
      }
      ctx.restore();
    });
  });

  sync();

  return () => {
    if (phase === "play" || phase === "peek") settle();
    t.dispose();
  };
};

export default mount;
