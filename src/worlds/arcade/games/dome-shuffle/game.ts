import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { clamp01, pill } from "../../casino/deck";
import { drawGlyph, shade } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { follow, plan, potAfter, ROUNDS, swapMs } from "./rules";

type Phase = "idle" | "show" | "shuffle" | "pick" | "won" | "settled";
const DIGITS = ["Digit1", "Digit2", "Digit3"];
const SLOTS = [28, 50, 72];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "dome-shuffle", label: "Three domes, one hides a gem", accent: palette.go, sayAt: "84%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let gem = 1;
  let round = 0;
  let bet = 0;
  let pot = 0;
  let swaps: [number, number][] = [];
  let swapAt = 0;
  let lift = [0, 0, 0];
  let was = [0, 0, 0];
  let liftAt = 0;
  let chosen = -1;

  const sync = () => {
    t.set({ state: phase, round, pot, gem, chosen });
    if (phase === "won")
      t.actions([
        { id: "take", label: `Take ${pot}`, keys: ["KeyT", "Backspace"], run: take, left: true },
        { id: "again", label: round >= ROUNDS ? "Done" : "Double", keys: ["Space", "Enter"], run: round >= ROUNDS ? take : shuffle, gold: true },
      ]);
    else if (phase === "idle" || phase === "settled") t.actions([{ id: "play", label: "Play", keys: ["Space", "Enter"], run: start, gold: true, stakes: true }]);
    else t.actions([]);
  };

  const raise = (on: number[]) => {
    was = lift;
    lift = on;
    liftAt = t.now();
  };

  const start = () => {
    bet = t.bet();
    if (!t.stake(bet)) return;
    t.busy(true);
    t.say("");
    pot = bet;
    round = 0;
    gem = rng.int(0, 2);
    phase = "show";
    raise([gem === 0 ? 1 : 0, gem === 1 ? 1 : 0, gem === 2 ? 1 : 0]);
    t.react("think");
    sync();
    t.after(t.calm ? 500 : 1000, shuffle);
  };

  const shuffle = () => {
    t.say("");
    raise([0, 0, 0]);
    swaps = plan(rng, round);
    swapAt = t.now() + (t.calm ? 200 : 450);
    phase = "shuffle";
    sync();
    const total = swaps.length * swapMs(round);
    t.after(total + (t.calm ? 200 : 450), () => {
      gem = follow(gem, swaps);
      swaps = [];
      phase = "pick";
      t.dealer.look(0);
      sync();
    });
  };

  const pick = (i: number) => {
    if (phase !== "pick") return;
    chosen = i;
    const up = [0, 0, 0];
    up[i] = 1;
    up[gem] = 1;
    raise(up);
    if (i === gem) {
      round++;
      pot = potAfter(bet, round);
      phase = "won";
      t.jingle("match");
      t.react("sad");
      t.say("Found it!", `pot ${pot}`);
    } else {
      phase = "settled";
      t.pay(0, bet);
      t.say("Not there", `−${bet}`);
      t.set({ outcome: "lose" });
      t.busy(false);
    }
    sync();
  };

  const take = () => {
    if (phase !== "won") return;
    t.pay(pot, bet, [slotX(gem), t.h * 0.6]);
    t.say("Banked", `+${pot - bet}`);
    t.set({ outcome: "win" });
    phase = "settled";
    t.busy(false);
    sync();
  };

  const slotX = (s: number) => (t.w * SLOTS[s]) / 100;
  const place = (dome: number, now: number): [number, number, number] => {
    const y = t.h * 0.6;
    if (phase !== "shuffle" || now < swapAt) return [slotX(dome), y, 1];
    const per = swapMs(round);
    const k = Math.floor((now - swapAt) / per);
    let pos = [0, 1, 2];
    for (let j = 0; j < Math.min(k, swaps.length); j++) pos = pos.map((p) => (p === swaps[j][0] ? swaps[j][1] : p === swaps[j][1] ? swaps[j][0] : p));
    const s = swaps[k];
    const here = pos[dome];
    if (!s || (here !== s[0] && here !== s[1])) return [slotX(here), y, 1];
    const to = here === s[0] ? s[1] : s[0];
    const p = clamp01((now - swapAt - k * per) / per);
    const e = p * p * (3 - 2 * p);
    const front = here === s[0] ? 1 : -1;
    return [slotX(here) + (slotX(to) - slotX(here)) * e, y + Math.sin(p * Math.PI) * front * t.h * 0.06, 1 + Math.sin(p * Math.PI) * front * 0.08];
  };

  const drawDome = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, up: number) => {
    const u = t.w / 100;
    ctx.fillStyle = "rgba(2,3,10,0.45)";
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.08, r * 1.05, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    const top = y - up * r * 1.1;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI + (i / n) * Math.PI;
      const a1 = Math.PI + ((i + 1) / n) * Math.PI;
      for (const [b0, b1, k] of [[0, 0.55, 0], [0.55, 1, 1]] as const) {
        const ring = (a: number, b: number): [number, number] => [x + Math.cos(a) * r * Math.cos((b * Math.PI) / 2), top + Math.sin(a) * r * 0.2 * Math.cos((b * Math.PI) / 2) - Math.sin((b * Math.PI) / 2) * r * 1.05];
        const lit = Math.cos(((i + 0.5) / n) * Math.PI + 0.9) * 0.28 + k * 0.1;
        ctx.fillStyle = shade(palette.go, lit - 0.1);
        ctx.beginPath();
        ctx.moveTo(...ring(a0, b0));
        ctx.lineTo(...ring(a1, b0));
        ctx.lineTo(...ring(a1, b1));
        ctx.lineTo(...ring(a0, b1));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.ellipse(x, top, r, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(palette.go, -0.2);
    ctx.beginPath();
    ctx.ellipse(x, top - r * 0.03, r * 0.9, r * 0.16, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.arc(x, top - r * 1.1, 1.4 * u, 0, Math.PI * 2);
    ctx.fill();
  };

  t.host(t.w / 2, t.h * 0.19, t.w * 0.055);
  t.tap((x) => {
    const i = SLOTS.findIndex((s) => Math.abs(x - (t.w * s) / 100) < t.w * 0.1);
    if (i >= 0) pick(i);
  });
  t.key((e) => {
    const i = DIGITS.indexOf(e.code.replace("Numpad", "Digit"));
    if (i < 0) return false;
    pick(i);
    return true;
  });

  t.draw((ctx, now) => {
    const u = t.w / 100;
    t.host(t.w / 2, t.h * 0.19, t.w * 0.055);
    const r = 9 * u;
    const k = t.calm ? 1 : clamp01((now - liftAt) / 260);
    const order = [0, 1, 2].map((d) => ({ d, at: place(d, now) })).sort((a, b) => a.at[1] - b.at[1]);
    for (const { d, at } of order) {
      const [x, y, s] = at;
      const up = was[d] + (lift[d] - was[d]) * k;
      if (d === gem && phase !== "shuffle") drawGlyph(ctx, "crystal", x, y - r * 0.35, r * 0.42);
      drawDome(ctx, x, y, r * s, up);
      if (phase === "pick") pill(ctx, String(d + 1), x, y + r * 0.62, 2.4 * u, "rgba(232,237,255,0.16)", palette.starlight);
    }
    if (pot && phase !== "settled" && phase !== "idle") {
      t.pile(t.w * 0.12, t.h * 0.62, Math.min(8, round + 1));
      pill(ctx, String(pot), t.w * 0.12, t.h * 0.68, 2.8 * u, palette.night, palette.gold);
    }
    for (let i = 0; i < ROUNDS; i++) {
      ctx.fillStyle = i < round ? palette.gold : "rgba(232,237,255,0.16)";
      ctx.beginPath();
      ctx.arc(t.w * 0.88, t.h * (0.38 + i * 0.07), 1.2 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  sync();

  return () => {
    if (phase === "won" || (round > 0 && phase !== "settled")) {
      phase = "won";
      take();
    } else if (phase === "show" || phase === "shuffle" || phase === "pick") t.refund(bet);
    t.dispose();
  };
};

export default mount;
