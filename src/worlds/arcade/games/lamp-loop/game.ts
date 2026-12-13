import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { font, pill, roundRect } from "../../casino/deck";
import { drawGlyph, GLYPH_COLOR, mix, PICTURES, shade } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { cellAt, CORNERS, keyOf, payout, PICTURE_PAY, RING, SIDES, wins, type Side, type Spot } from "./rules";

type Phase = "idle" | "running" | "settled";
interface Bet {
  spot: Spot;
  coins: number;
}
const SIDE_KEYS: Record<string, Side> = { ArrowUp: "top", ArrowRight: "right", ArrowDown: "bottom", ArrowLeft: "left" };
const CORNER_KEYS: Record<string, number> = { KeyQ: 0, KeyE: 4, KeyC: 8, KeyZ: 12 };
const DIGITS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "lamp-loop", label: "A ring of picture lamps with a betting board inside", accent: palette.berry, sayAt: "50%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let bets: Bet[] = [];
  let last: Bet[] = [];
  let lamp = rng.int(0, 15);
  let from = lamp;
  let steps = 0;
  let began = 0;
  let span = 0;
  let landed = -1;
  let staked = 0;

  const total = () => bets.reduce((s, b) => s + b.coins, 0);

  const sync = () => {
    t.set({ state: phase, lamp: lamp % 16, landed, table: total(), bets: bets.map((b) => `${keyOf(b.spot)}=${b.coins}`).join(" ") });
    if (phase === "running") return t.actions([]);
    const again = !bets.length && last.length > 0;
    t.actions([
      again ? { id: "rebet", label: "Rebet", keys: ["KeyR", "Backspace"], run: rebet, left: true } : { id: "clear", label: "Clear", keys: ["KeyX", "Backspace"], run: clear, left: true, off: !bets.length },
      { id: "go", label: "Go", keys: ["Space", "Enter"], run: go, gold: true, off: !bets.length },
    ]);
  };

  const place = (spot: Spot, coins = t.bet()) => {
    if (phase === "running" || coins < 1) return;
    if (phase === "settled") {
      phase = "idle";
      landed = -1;
      t.say("");
    }
    if (!t.stake(coins, at(spot))) return t.jingle("miss");
    const b = bets.find((x) => keyOf(x.spot) === keyOf(spot));
    if (b) b.coins += coins;
    else bets.push({ spot, coins });
    t.dealer.look(at(spot)[0] < t.w / 2 ? -1 : 1);
    sync();
  };

  const clear = () => {
    if (phase === "running" || !bets.length) return;
    for (const b of bets) t.refund(b.coins, at(b.spot));
    bets = [];
    sync();
  };

  const rebet = () => {
    for (const b of last) place(b.spot, b.coins);
  };

  const go = () => {
    if (phase === "running" || !bets.length) return;
    staked = total();
    last = bets.map((b) => ({ ...b }));
    t.busy(true);
    t.say("");
    from = lamp;
    const target = rng.int(0, 15);
    steps = 32 + ((target - (from % 16) + 16) % 16);
    span = t.calm ? 900 : 2600;
    began = t.now();
    landed = -1;
    phase = "running";
    t.react("think");
    t.play("spin");
    sync();
  };

  const settle = () => {
    landed = lamp % 16;
    const gross = payout(bets, landed);
    t.pay(gross, staked, cellPoint(landed));
    t.say(gross ? "Lit!" : "Missed", gross > staked ? `+${gross - staked}` : gross < staked ? `−${staked - gross}` : "");
    t.set({ outcome: gross > staked ? "win" : gross < staked ? "lose" : "push" });
    bets = [];
    phase = "settled";
    t.busy(false);
    sync();
  };

  const geometry = () => {
    const s = t.h * 0.64;
    const c = s / 5;
    return { c, x0: t.w * 0.47 - s / 2, y0: t.h * 0.52 - s / 2 };
  };
  const cellPoint = (i: number): [number, number] => {
    const { c, x0, y0 } = geometry();
    const [cx, cy] = cellAt(i);
    return [x0 + (cx + 0.5) * c, y0 + (cy + 0.5) * c];
  };
  const tilePoint = (k: number): [number, number] => {
    const { c, x0, y0 } = geometry();
    return [x0 + c * (1.5 + (k % 3)), y0 + c * (1.75 + Math.floor(k / 3) * 1.5)];
  };
  const sidePoint = (side: Side): [number, number] => {
    const { c, x0, y0 } = geometry();
    const mid = [x0 + 2.5 * c, y0 + 2.5 * c];
    const out = 2.5 * c + c * 0.5;
    return side === "top" ? [mid[0], mid[1] - out] : side === "bottom" ? [mid[0], mid[1] + out] : side === "left" ? [mid[0] - out, mid[1]] : [mid[0] + out, mid[1]];
  };
  const at = (s: Spot): [number, number] => (s.kind === "side" ? sidePoint(s.side) : s.kind === "corner" ? cellPoint(s.cell) : tilePoint(PICTURES.indexOf(s.p)));

  t.host(t.w * 0.885, t.h * 0.42, t.w * 0.05);
  t.tap((x, y) => {
    const { c, x0, y0 } = geometry();
    const cx = Math.floor((x - x0) / c);
    const cy = Math.floor((y - y0) / c);
    for (const side of SIDES) {
      const [sx, sy] = sidePoint(side);
      const flat = side === "top" || side === "bottom";
      if (Math.abs(x - sx) < (flat ? 2.5 : 0.35) * c && Math.abs(y - sy) < (flat ? 0.35 : 2.5) * c) return place({ kind: "side", side });
    }
    if (cx < 0 || cy < 0 || cx > 4 || cy > 4) return;
    const ring = cx === 0 || cy === 0 || cx === 4 || cy === 4;
    if (ring) {
      const i = Array.from({ length: 16 }, (_, k) => k).find((k) => cellAt(k)[0] === cx && cellAt(k)[1] === cy)!;
      if (CORNERS.includes(i as 0)) return place({ kind: "corner", cell: i });
      const side = cy === 0 ? "top" : cx === 4 ? "right" : cy === 4 ? "bottom" : "left";
      return place({ kind: "side", side });
    }
    PICTURES.forEach((p, k) => {
      const [px, py] = tilePoint(k);
      if (Math.abs(x - px) < c / 2 && Math.abs(y - py) < c * 0.75) place({ kind: "picture", p });
    });
  });
  t.key((e) => {
    if (SIDE_KEYS[e.code]) place({ kind: "side", side: SIDE_KEYS[e.code] });
    else if (e.code in CORNER_KEYS) place({ kind: "corner", cell: CORNER_KEYS[e.code] });
    else if (DIGITS.includes(e.code.replace("Numpad", "Digit"))) place({ kind: "picture", p: PICTURES[DIGITS.indexOf(e.code.replace("Numpad", "Digit"))] });
    else return false;
    return true;
  });

  t.draw((ctx, now) => {
    const u = t.w / 100;
    t.host(t.w * 0.885, t.h * 0.42, t.w * 0.05);
    if (phase === "running") {
      const p = Math.min(1, (now - began) / span);
      const pos = from + Math.round(steps * (1 - (1 - p) ** 3));
      if (pos !== lamp) {
        lamp = pos;
        t.play("click");
        t.set({ lamp: lamp % 16 });
      }
      if (p >= 1) settle();
    }
    const { c, x0, y0 } = geometry();
    const hit = landed >= 0 ? landed : -1;
    ctx.fillStyle = shade(palette.berry, -0.62);
    roundRect(ctx, x0 - c * 0.12, y0 - c * 0.12, c * 5.24, c * 5.24, c * 0.22);
    ctx.fill();
    for (let i = 0; i < 16; i++) {
      const [px, py] = cellPoint(i);
      const on = i === lamp % 16;
      const corner = CORNERS.includes(i as 0);
      const glow = on && (phase === "running" || hit === i);
      ctx.fillStyle = glow ? palette.cream : corner ? mix(palette.night, palette.gold, 0.25) : mix(palette.night, palette.berry, 0.12);
      roundRect(ctx, px - c * 0.44, py - c * 0.44, c * 0.88, c * 0.88, c * 0.14);
      ctx.fill();
      if (glow) {
        ctx.strokeStyle = palette.gold;
        ctx.lineWidth = c * 0.06;
        ctx.stroke();
      }
      drawGlyph(ctx, RING[i], px, py - (corner ? c * 0.08 : 0), c * 0.27);
      if (corner) {
        ctx.font = font(c * 0.17, 700);
        ctx.fillStyle = glow ? palette.ink : palette.gold;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("×15", px, py + c * 0.3);
      }
    }
    for (const side of SIDES) {
      const [sx, sy] = sidePoint(side);
      const lit = hit >= 0 && wins({ kind: "side", side }, hit) > 0;
      pill(ctx, "×3", sx, sy, 2.4 * u, lit ? palette.gold : "rgba(232,237,255,0.14)", lit ? palette.ink : palette.starlight);
    }
    PICTURES.forEach((p, k) => {
      const [px, py] = tilePoint(k);
      const lit = hit >= 0 && RING[hit] === p;
      ctx.fillStyle = lit ? mix(palette.cream, GLYPH_COLOR[p], 0.35) : mix(palette.night, GLYPH_COLOR[p], 0.22);
      roundRect(ctx, px - c * 0.45, py - c * 0.7, c * 0.9, c * 1.4, c * 0.14);
      ctx.fill();
      drawGlyph(ctx, p, px, py - c * 0.12, c * 0.26);
      ctx.font = font(c * 0.2, 700);
      ctx.fillStyle = lit ? palette.ink : palette.starlight;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`×${PICTURE_PAY[p]}`, px, py + c * 0.42);
    });
    for (const b of bets) {
      const [bx, by] = at(b.spot);
      t.pile(bx + c * 0.3, by - c * 0.12, Math.min(5, b.coins), c * 0.13);
      if (b.coins > 1) pill(ctx, String(b.coins), bx + c * 0.3, by - c * 0.52, c * 0.16, palette.night, palette.gold);
    }
  });

  sync();

  return () => {
    if (phase === "running") {
      lamp = from + steps;
      settle();
    } else if (bets.length) t.refund(total());
    t.dispose();
  };
};

export default mount;
