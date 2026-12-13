import { palette } from "../../../../palette";
import { font, pill, roundRect } from "../../casino/deck";
import { drawGlyph, GLYPH_COLOR, mix, type Picture } from "../../casino/glyphs";
import { sound } from "../../casino/sound";
import { createTable, PRIMARY } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { OFFSETS, PAY, payFor, segmentAt, speedFor, STRIP, wrap } from "./rules";

type Phase = "idle" | "spinning" | "settled";
const STREAK = "arcade:reel-snap:streak";
const ORDER: Picture[] = ["crystal", "planet", "rocket", "moon", "comet", "saucer"];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "reel-snap", label: "Three reels you stop yourself", accent: palette.portal, sayAt: "90%" });
  let phase: Phase = "idle";
  let stake = 0;
  let streak = Number(localStorage.getItem(STREAK)) || 0;
  let speed = speedFor(streak);
  let started = 0;
  let rest = [...OFFSETS];
  let stopped: (number | null)[] = [...OFFSETS];
  let landed: Picture[] = [];
  let won = 0;
  let stopAt = 0;
  const now = () => performance.now();
  const posOf = (r: number) => stopped[r] ?? wrap(rest[r] + (speed * (now() - started)) / 1000);

  const payCard = () => {
    const rows = ORDER.map((p) => `<div class="flex items-center justify-between gap-[2cqw] rounded-lg px-[0.8cqw] ${won && landed[0] === p ? "bg-gold" : ""}"><span>3 × ${p}</span><span class="font-display font-semibold">×${PAY[p]}</span></div>`).join("");
    t.card(`<p class="text-[2cqw] font-extrabold uppercase tracking-[0.08em] text-muted">Line up three</p>${rows}<p class="mt-[0.6cqw] text-[2cqw] text-muted">Each win spins faster</p>`);
  };

  const sync = () => {
    const live = stopped.filter((s) => s === null).length;
    t.set({ state: phase, running: live, landed: landed.join(" "), streak, speed: speed.toFixed(3), win: won, stake });
    t.streak(streak, "wins in a row");
    payCard();
    if (phase === "spinning") t.actions([{ id: "stop", label: `Stop reel ${3 - live + 1}`, cap: "Space", keys: PRIMARY, run: stop, gold: true }]);
    else t.actions([{ id: "spin", label: "Spin", cap: "Space", keys: PRIMARY, run: spin, gold: true, stakes: true }]);
  };

  const spin = () => {
    const b = t.bet();
    if (!t.stake(b)) return;
    stake = b;
    won = 0;
    landed = [];
    t.busy(true);
    t.showBet(stake);
    t.say("");
    speed = speedFor(streak);
    rest = stopped.map((s, i) => s ?? OFFSETS[i]);
    stopped = [null, null, null];
    started = now();
    phase = "spinning";
    sound.deal();
    sync();
  };

  const stop = () => {
    if (phase !== "spinning" || now() - stopAt < 90) return;
    const r = stopped.indexOf(null);
    if (r < 0) return;
    stopAt = now();
    stopped[r] = posOf(r);
    landed.push(segmentAt(stopped[r]!).p);
    sound.stop();
    if (r === 2) settle();
    else sync();
  };

  const settle = () => {
    phase = "settled";
    won = payFor(landed) * stake;
    streak = won > 0 ? streak + 1 : 0;
    localStorage.setItem(STREAK, String(streak));
    t.pay(won, stake, "pot", streak);
    t.say(won ? `Three ${landed[0]}s` : landed[0] === landed[1] ? "So close" : "No line", won ? `+${won - stake}` : `−${stake}`);
    t.set({ outcome: won ? "win" : "lose" });
    t.busy(false);
    t.showBet(null);
    sync();
  };

  const reelBox = (r: number) => {
    const rw = t.w * 0.17;
    const gap = t.w * 0.025;
    const x = t.w * 0.37 + (r - 1) * (rw + gap);
    return { x, y: t.h * 0.5, w: rw, h: t.h * 0.56 };
  };

  t.tap((x, y) => {
    const a = reelBox(0);
    const c = reelBox(2);
    if (phase === "spinning" && x > a.x - a.w / 2 && x < c.x + c.w / 2 && Math.abs(y - a.y) < a.h / 2) stop();
  });

  t.draw((ctx) => {
    const u = t.w / 100;
    t.pot(t.w * 0.37, t.h * 0.86);
    const frame = reelBox(1);
    ctx.fillStyle = palette.ink;
    roundRect(ctx, reelBox(0).x - frame.w / 2 - 2.2 * u, frame.y - frame.h / 2 - 2.2 * u, frame.w * 3 + t.w * 0.05 + 4.4 * u, frame.h + 4.4 * u, 3 * u);
    ctx.fill();
    const span = 0.45;
    const laps = frame.h / span;
    for (let r = 0; r < 3; r++) {
      const b = reelBox(r);
      const pos = posOf(r);
      ctx.save();
      roundRect(ctx, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 2 * u);
      ctx.clip();
      ctx.fillStyle = palette.cream;
      ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
      const hit = stopped[r] !== null ? segmentAt(pos) : null;
      for (let lap = -1; lap <= 1; lap++)
        for (const s of STRIP) {
          const top = b.y - (s.to + lap - pos) * laps;
          const bottom = b.y - (s.from + lap - pos) * laps;
          if (bottom < b.y - b.h / 2 - 1 || top > b.y + b.h / 2 + 1) continue;
          const on = hit && hit.from === s.from && lap === 0;
          ctx.fillStyle = on ? palette.gold : mix(palette.cream, GLYPH_COLOR[s.p], 0.28);
          ctx.fillRect(b.x - b.w / 2, top, b.w, bottom - top);
          ctx.fillStyle = palette.ink;
          ctx.fillRect(b.x - b.w / 2, bottom - 0.25 * u, b.w, 0.5 * u);
          const size = Math.min(b.w * 0.26, (bottom - top) * 0.42);
          drawGlyph(ctx, s.p, b.x, (top + bottom) / 2, size);
        }
      ctx.restore();
    }
    ctx.fillStyle = palette.gold;
    const left = reelBox(0).x - frame.w / 2 - 3.6 * u;
    const right = reelBox(2).x + frame.w / 2 + 3.6 * u;
    ctx.fillRect(left, frame.y - 0.35 * u, right - left, 0.7 * u);
    for (const [x, d] of [[left, 1], [right, -1]] as const) {
      ctx.beginPath();
      ctx.moveTo(x, frame.y - 2 * u);
      ctx.lineTo(x + d * 2.6 * u, frame.y);
      ctx.lineTo(x, frame.y + 2 * u);
      ctx.closePath();
      ctx.fillStyle = palette.gold;
      ctx.fill();
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 0.5 * u;
      ctx.stroke();
    }
    ctx.font = font(2.3 * u, 700);
    ctx.textAlign = "center";
    ctx.fillStyle = palette.starlight;
    ctx.fillText(`Reel speed ×${(speed / speedFor(0)).toFixed(2)}`, t.w * 0.37, frame.y - frame.h / 2 - 4.5 * u);
    if (phase === "spinning") {
      const r = stopped.indexOf(null);
      if (r >= 0) pill(ctx, "next", reelBox(r).x, frame.y + frame.h / 2 + 4 * u, 2 * u, palette.gold);
    }
    t.pile(t.w * 0.37, t.h * 0.9, phase === "spinning" ? stake : 0, t.w * 0.016);
    if (phase === "spinning") t.set({ under: [0, 1, 2].map((r) => segmentAt(posOf(r)).p).join(" ") });
  });

  t.showBet(null);
  sync();

  return () => {
    if (phase === "spinning") {
      while (stopped.includes(null)) {
        const r = stopped.indexOf(null);
        stopped[r] = posOf(r);
        landed.push(segmentAt(stopped[r]!).p);
      }
      settle();
    }
    t.dispose();
  };
};

export default mount;
