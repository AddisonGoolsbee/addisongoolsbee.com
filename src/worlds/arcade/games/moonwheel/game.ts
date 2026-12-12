import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { colorOf, totalStake, WHEEL_ORDER, type BetSpot, type PlacedBet } from "../../../../vendor/chipstack/roulette/bets";
import { clamp01, font, pill, springOut } from "../../casino/deck";
import { mix, shade } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { BOARD, NAME, place, POCKET, settle, straight } from "./rules";

type Phase = "idle" | "spinning" | "settled";
const TAU = Math.PI * 2;
const N = WHEEL_ORDER.length;
const SLICE = TAU / N;
const SPOT = "press pointer-events-auto relative rounded-[2cqw] py-[1.7cqw] text-[3.3cqw] font-bold leading-none text-starlight";

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "moonwheel", label: "A spinning wheel", accent: palette.lagoon, sayAt: "89%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let bets: PlacedBet[] = [];
  let pick = 0;
  const board = document.createElement("div");
  board.className = "absolute left-[58cqw] top-[14cqw] grid w-[38cqw] grid-cols-2 gap-[1.3cqw]";
  t.el.append(board);
  const pickSpot = () => straight(WHEEL_ORDER[pick]);
  const spots = [...BOARD, { spot: pickSpot(), label: "" }].map(({ spot, label }, i) => {
    const b = document.createElement("button");
    b.dataset.testid = i === BOARD.length ? "moonwheel-spot-pick" : `moonwheel-spot-${spot.id.split(":")[0]}${spot.kind === "dozen" ? i - 5 : ""}`;
    b.className = SPOT;
    b.style.background = spot.kind === "red" ? POCKET.red : spot.kind === "black" ? mix(palette.ink, palette.dusk, 0.6) : "rgba(255,255,255,.12)";
    b.innerHTML = `<span>${label}</span><span data-role="chip" class="absolute -right-[1cqw] -top-[1.4cqw] hidden rounded-full bg-gold px-[1cqw] py-[0.4cqw] text-[2.4cqw] text-ink shadow-float"></span>`;
    b.addEventListener("click", () => add(i === BOARD.length ? pickSpot() : spot));
    board.append(b);
    return b;
  });

  let result = -1;
  let history: number[] = [];
  let wa = 0;
  let ba = -Math.PI / 2;
  let rb = 0.88;
  let spin: { at: number; dur: number; wa0: number; wa1: number; ba0: number; ba1: number; idx: number } | null = null;

  const sync = () => {
    const staked = totalStake(bets);
    t.set({ state: phase, staked, pick: WHEEL_ORDER[pick], result: result < 0 ? "" : result, bets: bets.map((b) => `${b.spot.id}=${b.amount}`).join(" ") });
    spots.forEach((b, i) => {
      const id = i === BOARD.length ? pickSpot().id : BOARD[i].spot.id;
      const amount = bets.find((x) => x.spot.id === id)?.amount ?? 0;
      const chip = b.querySelector<HTMLElement>("[data-role=chip]")!;
      chip.textContent = String(amount);
      chip.classList.toggle("hidden", !amount);
      if (i === BOARD.length) {
        const n = WHEEL_ORDER[pick];
        b.firstElementChild!.textContent = String(n);
        b.style.background = POCKET[colorOf(n)];
      }
      b.disabled = phase === "spinning";
    });
    if (phase === "spinning") t.actions([]);
    else
      t.actions([
        { id: "clear", label: "Clear", keys: ["Backspace", "KeyC"], run: clear, left: true, off: !staked },
        { id: "spin", label: "Spin", keys: ["Space"], run: go, gold: true, off: !staked },
      ]);
  };

  const add = (spot: BetSpot) => {
    if (phase === "spinning" || !t.stake(t.bet())) return;
    if (phase === "settled") {
      phase = "idle";
      t.say("");
    }
    bets = place(bets, spot, t.bet());
    t.busy(true, false);
    sync();
  };

  const clear = () => {
    t.refund(totalStake(bets));
    bets = [];
    t.busy(false);
    sync();
  };

  const go = () => {
    if (!bets.length || phase === "spinning") return;
    result = rng.int(0, N - 1);
    const idx = WHEEL_ORDER.indexOf(result);
    const wa1 = wa + TAU * 3 + rng.next() * TAU;
    const target = wa1 + idx * SLICE;
    const ba1 = target + TAU * Math.round((ba - TAU * 6 - target) / TAU);
    spin = { at: t.now(), dur: t.calm ? 1200 : 4600, wa0: wa, wa1, ba0: ba, ba1, idx };
    phase = "spinning";
    t.busy(true);
    t.say("");
    t.play("spin");
    t.set({ result: "" });
    sync();
  };

  const finish = () => {
    const { gross, staked } = settle(bets, result);
    spin = null;
    phase = "settled";
    history = [result, ...history].slice(0, 9);
    t.pay(gross, staked);
    const net = gross - staked;
    t.say(`${result} ${NAME[colorOf(result)]}`, net > 0 ? `+${net}` : net < 0 ? `−${-net}` : "Even");
    bets = [];
    t.busy(false);
    sync();
  };

  const wheel = () => {
    const u = t.w / 100;
    return { cx: t.w * 0.29, cy: t.h * 0.53, r: 24 * u };
  };

  t.tap((x, y) => {
    if (phase === "spinning") return;
    const { cx, cy, r } = wheel();
    const d = Math.hypot(x - cx, y - cy);
    if (d < r * 0.5 || d > r * 1.08) return;
    pick = (((Math.round((Math.atan2(y - cy, x - cx) - wa) / SLICE) % N) + N) % N);
    add(pickSpot());
  });
  t.key((e) => {
    const d = e.code === "ArrowLeft" ? -1 : e.code === "ArrowRight" ? 1 : 0;
    if (d && phase !== "spinning") {
      pick = (pick + d + N) % N;
      sync();
      return true;
    }
    if (e.code === "Enter" && phase !== "spinning") {
      add(pickSpot());
      return true;
    }
    return false;
  });

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    const { cx, cy, r } = wheel();
    if (spin) {
      const p = clamp01((now - spin.at) / spin.dur);
      const e = 1 - (1 - p) ** 4;
      wa = spin.wa0 + (spin.wa1 - spin.wa0) * e;
      ba = spin.ba0 + (spin.ba1 - spin.ba0) * (1 - (1 - p) ** 3);
      rb = 0.88 - 0.2 * springOut((p - 0.62) / 0.38);
      if (p >= 1) finish();
    } else {
      if (!t.calm) wa += dt * 0.00012;
      if (result >= 0) ba = wa + WHEEL_ORDER.indexOf(result) * SLICE;
    }
    const facets = 30;
    for (let i = 0; i < facets; i++) {
      const a0 = (i / facets) * TAU;
      const a1 = ((i + 1) / facets) * TAU;
      ctx.fillStyle = shade(palette["gold-deep"], Math.sin(a0 + 0.8) * 0.35);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * r * 1.1, cy + Math.sin(a0) * r * 1.1);
      ctx.lineTo(cx + Math.cos(a1) * r * 1.1, cy + Math.sin(a1) * r * 1.1);
      ctx.lineTo(cx + Math.cos(a1) * r * 0.97, cy + Math.sin(a1) * r * 0.97);
      ctx.lineTo(cx + Math.cos(a0) * r * 0.97, cy + Math.sin(a0) * r * 0.97);
      ctx.fill();
    }
    ctx.fillStyle = palette.abyss;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.97, 0, TAU);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font(2.3 * u);
    WHEEL_ORDER.forEach((n, i) => {
      const a = wa + i * SLICE;
      const a0 = a - SLICE / 2;
      const a1 = a + SLICE / 2;
      const c = POCKET[colorOf(n)];
      ctx.fillStyle = i === pick && phase !== "spinning" ? palette.gold : shade(c, i % 2 ? 0.08 : -0.08);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * r * 0.62, cy + Math.sin(a0) * r * 0.62);
      ctx.lineTo(cx + Math.cos(a0) * r * 0.94, cy + Math.sin(a0) * r * 0.94);
      ctx.lineTo(cx + Math.cos(a1) * r * 0.94, cy + Math.sin(a1) * r * 0.94);
      ctx.lineTo(cx + Math.cos(a1) * r * 0.62, cy + Math.sin(a1) * r * 0.62);
      ctx.fill();
      ctx.save();
      ctx.translate(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i === pick && phase !== "spinning" ? palette.ink : palette.cream;
      ctx.fillText(String(n), 0, 0);
      ctx.restore();
      if (bets.some((b) => b.spot.kind === "straight" && b.spot.numbers[0] === n)) {
        ctx.fillStyle = palette.gold;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r * 0.69, cy + Math.sin(a) * r * 0.69, 1.1 * u, 0, TAU);
        ctx.fill();
      }
    });
    for (let i = 0; i < 8; i++) {
      const a0 = wa * 0.5 + (i / 8) * TAU;
      const a1 = wa * 0.5 + ((i + 1) / 8) * TAU;
      ctx.fillStyle = shade(palette.moon, Math.sin(a0 * 2 + 1) * 0.25 - 0.1);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a0) * r * 0.56, cy + Math.sin(a0) * r * 0.56);
      ctx.lineTo(cx + Math.cos(a1) * r * 0.56, cy + Math.sin(a1) * r * 0.56);
      ctx.fill();
    }
    if (result >= 0 && phase !== "spinning") pill(ctx, String(result), cx, cy, 5 * u, POCKET[colorOf(result)], palette.cream);
    const bx = cx + Math.cos(ba) * r * rb;
    const by = cy + Math.sin(ba) * r * rb;
    ctx.fillStyle = palette.cream;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx.lineTo(bx + Math.cos((i / 6) * TAU) * 1.5 * u, by + Math.sin((i / 6) * TAU) * 1.5 * u);
    ctx.fill();
    ctx.fillStyle = palette["paper-dim"];
    ctx.beginPath();
    ctx.moveTo(bx, by);
    for (let i = 0; i <= 3; i++) ctx.lineTo(bx + Math.cos((i / 6) * TAU) * 1.5 * u, by + Math.sin((i / 6) * TAU) * 1.5 * u);
    ctx.fill();
    history.forEach((n, i) => {
      ctx.fillStyle = POCKET[colorOf(n)];
      ctx.beginPath();
      ctx.arc(t.w * 0.6 + i * 3.8 * u, t.h * 0.15 - 0.4 * u, 1.4 * u, 0, TAU);
      ctx.fill();
    });
  });

  sync();

  return () => {
    if (phase === "spinning") finish();
    else if (bets.length) t.refund(totalStake(bets));
    t.dispose();
  };
};

export default mount;
