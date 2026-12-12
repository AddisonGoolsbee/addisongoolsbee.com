import { palette } from "../../../../palette";
import { PAYLINES, REELS, ROWS, type LineWin } from "../../../../vendor/chipstack/slots/config";
import { roundRect } from "../../casino/deck";
import { drawGlyph, mix, shade } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { at, FACE, score, STRIPS } from "./rules";

type Phase = "idle" | "spinning" | "settled";
interface Reel {
  pos: number;
  speed: number;
  stopAt: number | null;
  landed: number;
}
const LINE_TONES = [palette.gold, palette.crystal, palette.berry, palette.go, palette.portal, palette.seafoam, palette.moon];
const NAME: Record<string, string> = { portal: "portals", planet: "planets", crystal: "crystals", rocket: "rockets", moon: "moons", comet: "comets", satellite: "satellites", saucer: "saucers" };
const DIGITS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "reelstop", label: "Five spinning reels", accent: palette.portal, sayAt: "89%" });
  const reels: Reel[] = STRIPS.map((s) => ({ pos: Math.floor(Math.random() * s.length), speed: 0, stopAt: null, landed: -1e9 }));
  let phase: Phase = "idle";
  let wager = 0;
  let wins: LineWin[] = [];
  let shownAt = 0;

  const running = () => reels.filter((r) => r.speed > 0 || (r.stopAt !== null && r.pos !== r.stopAt));
  const live = () => reels.filter((r) => r.stopAt === null && r.speed > 0);

  const sync = () => {
    t.set({ state: phase, running: live().length });
    if (phase === "spinning")
      t.actions([{ id: "stop", label: "Stop", keys: ["Space", "Enter"], run: () => stop(reels.indexOf(live()[0])), gold: true, off: !live().length }]);
    else t.actions([{ id: "spin", label: "Spin", keys: ["Space", "Enter"], run: spin, gold: true, stakes: true }]);
  };

  const spin = () => {
    wager = t.bet();
    if (!t.stake(wager)) return;
    t.busy(true);
    t.say("");
    wins = [];
    t.play("spin");
    reels.forEach((r, i) => {
      r.stopAt = null;
      r.speed = 9.5 + i * 0.6;
    });
    phase = "spinning";
    t.set({ win: "" });
    sync();
  };

  const stop = (i: number) => {
    const r = reels[i];
    if (!r || phase !== "spinning" || r.stopAt !== null || r.speed === 0) return;
    r.stopAt = Math.floor(r.pos - 0.3);
    sync();
  };

  const settle = () => {
    const stops = reels.map((r) => Math.round(r.pos));
    const result = score(stops, wager);
    wins = result.wins;
    shownAt = t.now();
    phase = "settled";
    t.pay(result.gross, wager);
    const best = wins.reduce<LineWin | null>((b, w) => (!b || w.amount > b.amount ? w : b), null);
    if (best) t.say(`${best.count} ${NAME[FACE[best.symbol]]}${wins.length > 1 ? ` +${wins.length - 1}` : ""}`, `+${result.gross}`);
    t.set({ win: result.gross, stops: stops.join(",") });
    t.busy(false);
    sync();
  };

  const geometry = () => {
    const u = t.w / 100;
    const cell = 14.2 * u;
    return { u, cell, x0: t.w / 2 - (REELS / 2) * cell, y0: t.h * 0.5 - (ROWS / 2) * cell };
  };

  t.tap((x, y) => {
    const g = geometry();
    const i = Math.floor((x - g.x0) / g.cell);
    if (y > g.y0 - g.cell * 0.4 && y < g.y0 + g.cell * (ROWS + 0.4)) stop(i);
  });
  t.key((e) => {
    const i = DIGITS.indexOf(e.code.replace("Numpad", "Digit"));
    if (i < 0 || phase !== "spinning") return false;
    stop(i);
    return true;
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
        if (phase === "spinning" && !running().length) t.after(t.calm ? 60 : 280, settle);
        else sync();
      }
    }
    const { u, cell, x0, y0 } = geometry();
    const pad = 2.2 * u;
    ctx.fillStyle = shade(palette.portal, -0.55);
    roundRect(ctx, x0 - pad * 1.6, y0 - pad * 1.6, cell * REELS + pad * 3.2, cell * ROWS + pad * 3.2, 3 * u);
    ctx.fill();
    ctx.fillStyle = palette.gold;
    roundRect(ctx, x0 - pad, y0 - pad, cell * REELS + pad * 2, cell * ROWS + pad * 2, 2.2 * u);
    ctx.fill();
    reels.forEach((r, i) => {
      const x = x0 + i * cell;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + u * 0.3, y0, cell - u * 0.6, cell * ROWS);
      ctx.clip();
      ctx.fillStyle = i % 2 ? palette.night : mix(palette.night, palette.abyss, 0.5);
      ctx.fillRect(x, y0, cell, cell * ROWS);
      const since = now - r.landed;
      const bounce = !t.calm && since < 320 ? Math.sin((since / 320) * Math.PI * 2) * (1 - since / 320) * 0.12 : 0;
      const base = Math.floor(r.pos);
      const frac = r.pos - base - bounce;
      const blur = Math.min(1, r.speed / 10);
      for (let k = -1; k <= ROWS; k++) {
        const y = y0 + (k - frac + 0.5) * cell;
        ctx.globalAlpha = 1 - blur * 0.35;
        drawGlyph(ctx, FACE[at(STRIPS[i], base + k)], x + cell / 2, y, cell * 0.34);
      }
      ctx.globalAlpha = 1;
      const shadeBand = (yy: number, hh: number) => {
        ctx.fillStyle = "rgba(5,7,15,0.42)";
        ctx.fillRect(x, yy, cell, hh);
      };
      shadeBand(y0, cell * 0.28);
      shadeBand(y0 + cell * ROWS - cell * 0.28, cell * 0.28);
      ctx.restore();
      const lit = r.speed > 0 && r.stopAt === null;
      ctx.fillStyle = lit ? palette.berry : palette.go;
      ctx.beginPath();
      ctx.arc(x + cell / 2, y0 - pad * 2.4, 0.9 * u, 0, Math.PI * 2);
      ctx.fill();
    });
    if (phase === "settled" && wins.length) {
      const k = Math.floor((now - shownAt) / 900) % wins.length;
      const pulse = 0.65 + 0.35 * Math.sin((now - shownAt) / 140);
      wins.forEach((w, j) => {
        if (wins.length > 1 && j !== k && !t.calm) return;
        ctx.strokeStyle = LINE_TONES[w.lineIndex % LINE_TONES.length];
        ctx.globalAlpha = t.calm ? 1 : pulse;
        ctx.lineWidth = 1.1 * u;
        ctx.lineJoin = "round";
        ctx.beginPath();
        PAYLINES[w.lineIndex].forEach((row, reel) => {
          const px = x0 + (reel + 0.5) * cell;
          const py = y0 + (row + 0.5) * cell;
          if (reel) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        });
        ctx.stroke();
        for (const [reel, row] of w.cells) {
          ctx.lineWidth = 0.6 * u;
          roundRect(ctx, x0 + reel * cell + u, y0 + row * cell + u, cell - 2 * u, cell - 2 * u, 1.6 * u);
          ctx.stroke();
        }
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
