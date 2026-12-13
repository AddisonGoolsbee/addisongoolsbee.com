import { palette } from "../../../palette";
import type { ArcadeHost } from "../types";
import { mix, shade } from "./glyphs";
import { createRng } from "./rng";
import { sound } from "./sound";
import { createPurse, MAX_BET, STAKE } from "./wallet";

export interface Action {
  id: string;
  label: string;
  keys?: readonly string[];
  cap?: string;
  run: () => void;
  off?: boolean;
  gold?: boolean;
  stakes?: boolean;
  left?: boolean;
}

export interface TableOptions {
  id: string;
  label: string;
  accent: string;
  sayAt?: string;
}

type Point = readonly [number, number];
type Spot = "purse" | "pot" | Point;
interface Flight {
  at: number;
  from: Point;
  to: Point;
  home: boolean;
  n: number;
}

export type Table = ReturnType<typeof createTable>;

export const PRIMARY = ["Space", "Enter", "KeyZ"];
export const SECONDARY = ["KeyX"];
const BTN = "pill press pointer-events-auto flex items-center gap-[1.2cqw] px-[3cqw] py-[1.4cqw] text-[3.4cqw] leading-none disabled:opacity-40";
const KEYCAP = "rounded-lg bg-ink/15 px-[1cqw] py-[0.5cqw] text-[2.3cqw] font-sans font-extrabold uppercase tracking-[0.08em]";
const LESS = ["ArrowDown", "KeyS", "Minus", "NumpadSubtract"];
const MORE = ["ArrowUp", "KeyW", "Equal", "NumpadAdd"];
const COIN = "inline-block rounded-full border-[0.5cqw] border-gold-deep bg-gold";
const FLY = 460;

export function createTable(root: HTMLElement, host: ArcadeHost, o: TableOptions) {
  const el = document.createElement("div");
  el.dataset.testid = o.id;
  el.className = "absolute inset-0 overflow-hidden select-none font-display text-starlight";
  el.style.containerType = "size";
  el.innerHTML = `<canvas role="img" aria-label="${o.label}" class="absolute inset-0 h-full w-full" style="touch-action:manipulation"></canvas>
<div class="pointer-events-none absolute inset-x-[2.5cqw] top-[2.2cqw] flex items-start justify-between gap-[2cqw]">
  <div class="flex flex-col items-start gap-[1cqw]">
    <div data-role="purse" class="paper flex items-center gap-[1.2cqw] rounded-full py-[0.9cqw] pl-[1cqw] pr-[2.4cqw] text-[3.6cqw] font-semibold text-ink transition-transform duration-300 ease-spring">
      <span class="${COIN} h-[3.9cqw] w-[3.9cqw]"></span><span data-role="count"></span><span data-role="wait" class="text-[2.6cqw] text-muted"></span>
    </div>
    <div data-role="streak" class="paper rounded-full px-[2cqw] py-[0.6cqw] text-[2.6cqw] font-semibold text-turquoise transition-[transform,opacity] duration-300 ease-spring" style="opacity:0"></div>
  </div>
  <div data-role="info" class="flex flex-col items-end gap-[1cqw]">
    <button data-testid="${o.id}-bet" aria-label="Bet" class="pill press pointer-events-auto flex items-center gap-[0.8cqw] px-[1.6cqw] py-[1cqw] disabled:opacity-60">
      <span class="text-[2.4cqw] font-sans font-extrabold uppercase tracking-[0.08em]">Bet</span><span data-role="pips" class="flex gap-[0.5cqw]"></span><span class="${KEYCAP}">↑↓</span>
    </button>
    <div data-role="card" class="paper rounded-2xl px-[1.8cqw] py-[1.2cqw] text-[2.4cqw] font-sans font-bold leading-snug text-ink" style="display:none"></div>
  </div>
</div>
<div data-role="say" aria-live="polite" style="top:${o.sayAt ?? "50%"};opacity:0;transform:translate(-50%,-50%) scale(.6)" class="paper pointer-events-none absolute left-1/2 flex items-baseline gap-[1.6cqw] whitespace-nowrap rounded-full px-[3.4cqw] py-[1cqw] text-ink transition-[transform,opacity] duration-300 ease-spring">
  <p data-role="title" class="text-[4.4cqw] font-semibold leading-none"></p><p data-role="sub" class="text-[3.6cqw] font-semibold leading-none text-turquoise"></p>
</div>
<div class="pointer-events-none absolute inset-x-[2.5cqw] bottom-[2.4cqw] flex items-end justify-between gap-[2cqw]">
  <div data-role="left" class="flex gap-[1.6cqw]"></div><div data-role="right" class="flex gap-[1.6cqw]"></div>
</div>`;
  root.append(el);
  el.addEventListener("click", (e) => {
    if (e.detail && e.target instanceof Element) e.target.closest("button")?.blur();
  });
  const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const canvas = q<HTMLCanvasElement>("canvas");
  const ctx = canvas.getContext("2d")!;
  const betBtn = q<HTMLButtonElement>("[aria-label=Bet]");
  const pipsEl = q("[data-role=pips]");
  pipsEl.innerHTML = Array.from({ length: MAX_BET }, () => `<span class="${COIN} h-[3cqw] w-[3cqw] transition-transform duration-300 ease-spring"></span>`).join("");
  const pips = [...pipsEl.children] as HTMLElement[];
  const purseEl = q("[data-role=purse]");
  const countEl = q("[data-role=count]");
  const waitEl = q("[data-role=wait]");
  const streakEl = q("[data-role=streak]");
  const cardEl = q("[data-role=card]");
  const sayEl = q("[data-role=say]");
  const bars = { left: q("[data-role=left]"), right: q("[data-role=right]") };

  const purse = createPurse(localStorage);
  const betKey = `arcade:${o.id}:bet`;
  let wanted = Number(localStorage.getItem(betKey)) || 1;
  let locked = false;
  let idle = true;
  let broke = false;
  let shown = purse.coins();
  let w = 1;
  let h = 1;
  let dpr = 1;
  let clock = 0;
  let last = 0;
  let raf = 0;
  let nextBrokeCheck = 0;
  let list: Action[] = [];
  let pot: Point = [0, 0];
  let forced: number | null = null;
  let shake = 0;
  let flash = 0;
  let landed = 0;
  const flights: Flight[] = [];
  const timers: { at: number; fn: () => void }[] = [];
  const buttons = new Map<string, HTMLButtonElement>();
  const offs: (() => void)[] = [];
  const bg = document.createElement("canvas");
  let draw: (ctx: CanvasRenderingContext2D, now: number, dt: number) => void = () => {};
  let onTap: (x: number, y: number) => void = () => {};
  let onKey: (e: KeyboardEvent) => boolean = () => false;

  const listen = <K extends keyof WindowEventMap>(target: Window | Document | HTMLElement, type: K | string, fn: (e: never) => void) => {
    target.addEventListener(type, fn as EventListener);
    offs.push(() => target.removeEventListener(type, fn as EventListener));
  };

  const paintBg = () => {
    bg.width = Math.round(w * dpr);
    bg.height = Math.round(h * dpr);
    const b = bg.getContext("2d")!;
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rng = createRng(o.id);
    const cols = 10;
    const rows = 7;
    const pts: [number, number][][] = [];
    for (let j = 0; j <= rows; j++) {
      pts.push([]);
      for (let i = 0; i <= cols; i++) {
        const edge = i === 0 || j === 0 || i === cols || j === rows;
        pts[j].push([(i + (edge ? 0 : rng.next() - 0.5) * 0.8) * (w / cols), (j + (edge ? 0 : rng.next() - 0.5) * 0.8) * (h / rows)]);
      }
    }
    const felt = mix(palette["turquoise-deep"], o.accent, 0.12);
    const tone = createRng(`${o.id}:tone`);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const [a, b2, c, d] = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]];
        for (const tri of [[a, b2, c], [a, c, d]]) {
          const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
          const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
          b.fillStyle = shade(felt, (tone.next() - 0.5) * 0.1 - (cy / h) * 0.07 - (cx / w) * 0.04);
          b.beginPath();
          b.moveTo(tri[0][0], tri[0][1]);
          b.lineTo(tri[1][0], tri[1][1]);
          b.lineTo(tri[2][0], tri[2][1]);
          b.closePath();
          b.fill();
          b.strokeStyle = b.fillStyle;
          b.lineWidth = 0.6;
          b.stroke();
        }
      }
  };

  const resize = () => {
    w = Math.max(1, root.clientWidth);
    h = Math.max(1, root.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    pot = [w / 2, h * 0.5];
    paintBg();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  offs.push(() => ro.disconnect());
  resize();

  const bet = () => forced ?? Math.max(1, Math.min(wanted, MAX_BET, purse.coins() || 1));
  const refresh = () => {
    const coins = purse.coins();
    const b = bet();
    pips.forEach((p, i) => {
      p.style.opacity = i < b ? "1" : "0.25";
      p.style.transform = `translateY(${i < b ? "-0.4cqw" : "0"}) scale(${i < b ? 1 : 0.8})`;
    });
    betBtn.disabled = locked;
    el.dataset.coins = String(coins);
    el.dataset.bet = String(b);
    el.dataset.broke = String(broke);
  };
  const step = (dir: number) => {
    if (locked) return;
    const top = Math.min(MAX_BET, Math.max(1, purse.coins()));
    const b = bet();
    wanted = dir > 0 ? (b >= top ? 1 : b + 1) : Math.max(1, b - 1);
    localStorage.setItem(betKey, String(wanted));
    sound.coin(wanted);
    refresh();
  };
  listen(betBtn, "click", () => step(1));

  const actions = (next: Action[]) => {
    list = next;
    const ids = new Set(next.map((a) => a.id));
    for (const [id, b] of buttons)
      if (!ids.has(id)) {
        b.remove();
        buttons.delete(id);
      }
    for (const side of ["left", "right"] as const) {
      const bar = bars[side];
      const mine = next.filter((a) => !!a.left === (side === "left"));
      const els = mine.map((a) => {
        let b = buttons.get(a.id);
        if (!b) {
          b = document.createElement("button");
          b.dataset.testid = `${o.id}-${a.id}`;
          b.addEventListener("click", () => list.find((x) => x.id === a.id)?.run());
          buttons.set(a.id, b);
        }
        b.innerHTML = `<span>${a.label}</span>${a.cap ? `<span class="${KEYCAP}">${a.cap}</span>` : ""}`;
        b.className = `${BTN} ${a.gold ? "pill-gold" : ""}`;
        b.disabled = !!a.off || (!!a.stakes && broke);
        return b;
      });
      if (els.some((b, i) => bar.children[i] !== b) || bar.children.length !== els.length) bar.replaceChildren(...els);
    }
  };

  const say = (title: string, sub = "") => {
    q("[data-role=title]").textContent = title;
    q("[data-role=sub]").textContent = sub;
    const on = title !== "";
    sayEl.style.opacity = on ? "1" : "0";
    sayEl.style.transform = `translate(-50%,-50%) scale(${on ? 1 : 0.6})`;
  };

  const pursePoint = (): Point => {
    const a = purseEl.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    const k = w / (c.width || 1);
    return [(a.left - c.left + a.height * 0.6) * k, (a.top - c.top + a.height / 2) * k];
  };
  const spot = (s: Spot): Point => (s === "purse" ? pursePoint() : s === "pot" ? pot : s);
  const fly = (n: number, from: Spot, to: Spot) => {
    const a = spot(from);
    const b = spot(to);
    const count = Math.min(n, 30);
    const gap = host.reducedMotion ? 0 : Math.max(18, 260 / count);
    for (let i = 0; i < count; i++) {
      const j = (k: number) => (Math.sin(i * 12.9898 + k) * 43758.5453) % 1;
      flights.push({ at: clock + i * gap, from: [a[0] + j(1) * w * 0.02, a[1] + j(2) * w * 0.02], to: [b[0] + j(3) * w * 0.012, b[1] + j(4) * w * 0.012], home: to === "purse", n: i });
    }
  };
  const drawCoin = (x: number, y: number, r: number, spin: number) => {
    const sx = Math.max(0.25, Math.abs(Math.cos(spin)));
    ctx.fillStyle = palette.ink;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.16, r * sx + 1.5, r + 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette["gold-deep"];
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.16, r * sx, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.ellipse(x, y, r * sx, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette["gold-hi"];
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25 * sx, y - r * 0.3, r * 0.32 * sx, r * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();
  };
  const flightsStep = () => {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      const p = (clock - f.at) / (host.reducedMotion ? 140 : FLY);
      if (p < 0) continue;
      if (p >= 1) {
        flights.splice(i, 1);
        sound.coin(f.n);
        if (f.home) {
          landed = clock;
        }
        continue;
      }
      const e = 1 - (1 - p) * (1 - p);
      const x = f.from[0] + (f.to[0] - f.from[0]) * e;
      const y = f.from[1] + (f.to[1] - f.from[1]) * e - Math.sin(p * Math.PI) * h * (host.reducedMotion ? 0 : 0.1);
      drawCoin(x, y, w * 0.017, p * 9);
    }
  };

  const checkBroke = () => {
    const left = purse.refillIn();
    const was = broke;
    broke = left !== null;
    const s = Math.ceil((left ?? 0) / 1000);
    waitEl.textContent = left === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    if (was && !broke) {
      fly(STAKE, [w / 2, -h * 0.05], "purse");
      sound.win();
    }
    if (was !== broke) {
      actions(list);
      refresh();
    }
  };

  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(1000, t - last) : 16;
    last = t;
    clock += dt;
    for (let i = 0; i < timers.length; ) {
      if (timers[i].at <= clock) timers.splice(i, 1)[0].fn();
      else i++;
    }
    if (idle && clock >= nextBrokeCheck) {
      nextBrokeCheck = clock + 250;
      checkBroke();
    }
    const coins = purse.coins();
    if (shown !== coins) {
      shown += (coins - shown) * Math.min(1, dt / 140);
      if (Math.abs(coins - shown) < 0.5) shown = coins;
    }
    countEl.textContent = Math.round(shown).toLocaleString("en-US");
    const bump = clock - landed < 120 && !host.reducedMotion;
    purseEl.style.transform = bump ? "scale(1.08) rotate(-2deg)" : "";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = Math.max(0, 1 - (clock - shake) / 320);
    if (k > 0 && !host.reducedMotion) {
      ctx.translate(Math.sin(clock * 0.09) * k * w * 0.008, Math.cos(clock * 0.11) * k * w * 0.005);
      ctx.drawImage(bg, -w * 0.02, -h * 0.02, w * 1.04, h * 1.04);
    } else ctx.drawImage(bg, 0, 0, w, h);
    draw(ctx, clock, dt);
    flightsStep();
    const f = Math.max(0, 1 - (clock - flash) / 260);
    if (f > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = `rgba(255,207,63,${0.22 * f})`;
      ctx.fillRect(0, 0, w, h);
    }
  };
  const start = () => {
    if (raf || document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  listen(document, "visibilitychange", () => (document.hidden ? stop() : start()));

  listen(canvas, "pointerdown", (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    onTap(((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * h) / r.height);
  });
  listen(window, "keydown", (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target instanceof HTMLButtonElement && el.contains(e.target) && (e.code === "Space" || e.code === "Enter")) return;
    if (onKey(e)) return e.preventDefault();
    const a = list.find((x) => x.keys?.includes(e.code));
    if (a) {
      e.preventDefault();
      if (!a.off && !(a.stakes && broke)) a.run();
    } else if (LESS.includes(e.code)) {
      e.preventDefault();
      step(-1);
    } else if (MORE.includes(e.code)) {
      e.preventDefault();
      step(1);
    }
  });

  refresh();
  checkBroke();
  start();

  return {
    el,
    calm: host.reducedMotion,
    get w() {
      return w;
    },
    get h() {
      return h;
    },
    now: () => clock,
    draw(fn: typeof draw) {
      draw = fn;
    },
    tap(fn: typeof onTap) {
      onTap = fn;
    },
    key(fn: typeof onKey) {
      onKey = fn;
    },
    actions,
    say,
    card(html: string) {
      cardEl.innerHTML = html;
      cardEl.style.display = html ? "" : "none";
    },
    streak(n: number, label = "in a row") {
      streakEl.textContent = `${n} ${label}`;
      streakEl.style.opacity = n >= 2 ? "1" : "0";
      streakEl.style.transform = n >= 2 && !host.reducedMotion ? `scale(${1 + Math.min(0.3, n * 0.04)})` : "";
      el.dataset.streak = String(n);
    },
    set(data: Record<string, string | number | boolean>) {
      for (const [k, v] of Object.entries(data)) el.dataset[k] = String(v);
    },
    after(ms: number, fn: () => void) {
      timers.push({ at: clock + (host.reducedMotion ? Math.min(ms, 60) : ms), fn });
    },
    shake() {
      shake = clock;
    },
    flash() {
      flash = clock;
    },
    pot(x: number, y: number) {
      pot = [x, y];
    },
    fly,
    coins: () => purse.coins(),
    coin: drawCoin,
    pile(x: number, y: number, n: number, r = w * 0.02) {
      for (let i = 0; i < Math.min(n, 40); i++) drawCoin(x + (i % 2 ? 1 : -1) * ((i * 7) % 3) * r * 0.06, y - i * r * 0.38, r, 0);
    },
    showBet(n: number | null) {
      forced = n;
      refresh();
    },
    bet,
    busy(on: boolean) {
      locked = on;
      idle = !on;
      if (idle) checkBroke();
      refresh();
    },
    stake(n = bet(), to: Spot = "pot") {
      if (!purse.take(n)) return false;
      fly(n, "purse", to);
      refresh();
      return true;
    },
    refund(n: number, from: Spot = "pot") {
      purse.give(n);
      fly(n, from, "purse");
      refresh();
    },
    pay(gross: number, staked: number, from: Spot = "pot", streak = 0) {
      purse.give(gross);
      host.submit(purse.coins());
      if (gross > 0) fly(gross, from, "purse");
      if (gross >= staked * 4 && gross > 0) {
        sound.big();
        flash = clock;
        shake = clock;
      } else if (gross > staked) sound.win(streak);
      else if (gross === staked) sound.push();
      else {
        sound.lose();
        shake = clock;
      }
      refresh();
    },
    dispose() {
      stop();
      for (const off of offs) off();
      timers.length = 0;
      el.remove();
    },
  };
}
