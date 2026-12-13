import { palette } from "../../../palette";
import { AudioManager, type Sfx } from "../../../vendor/chipstack/lib/audio";
import { createRng, hashSeed } from "../../../vendor/chipstack/lib/rng";
import type { ArcadeHost } from "../types";
import { createDealer, type Mood } from "./dealer";
import { mix, shade } from "./glyphs";
import { JINGLES, type Jingle } from "./jingle";
import { createPurse, MAX_BET, STAKE } from "./wallet";

export interface Action {
  id: string;
  label: string;
  keys?: readonly string[];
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
}

export type Table = ReturnType<typeof createTable>;

const BTN = "press pointer-events-auto rounded-full px-[3.4cqw] py-[1.5cqw] text-[3.7cqw] font-bold leading-none disabled:opacity-40";
const LESS = ["Minus", "NumpadSubtract", "BracketLeft"];
const MORE = ["Equal", "NumpadAdd", "BracketRight"];
const COIN = "inline-block rounded-full border-[0.55cqw] border-gold-deep bg-gold shadow-[inset_0_-0.4cqw_0_rgba(0,0,0,.18)]";
const FLY = 520;

export function createTable(root: HTMLElement, host: ArcadeHost, o: TableOptions) {
  const el = document.createElement("div");
  el.dataset.testid = o.id;
  el.className = "absolute inset-0 overflow-hidden select-none font-display text-starlight";
  el.style.containerType = "size";
  el.innerHTML = `<canvas role="img" aria-label="${o.label}" class="absolute inset-0 h-full w-full" style="touch-action:manipulation"></canvas>
<div class="pointer-events-none absolute inset-x-[2.5cqw] top-[2.2cqw] flex items-start justify-between">
  <div data-role="purse" class="paper flex items-center gap-[1.2cqw] rounded-full py-[0.9cqw] pl-[1cqw] pr-[2.4cqw] text-[3.6cqw] font-bold text-ink shadow-float">
    <span class="${COIN} h-[3.9cqw] w-[3.9cqw]"></span><span data-role="count"></span><span data-role="wait" class="text-[2.8cqw] text-muted"></span>
  </div>
  <button data-testid="${o.id}-bet" aria-label="Bet" class="press pointer-events-auto flex items-center gap-[0.7cqw] rounded-full bg-white/10 px-[1.4cqw] py-[1.1cqw] disabled:opacity-60"></button>
</div>
<div data-role="say" aria-live="polite" style="top:${o.sayAt ?? "49.5%"};opacity:0;transform:translate(-50%,-50%) scale(.6)" class="paper pointer-events-none absolute left-1/2 flex items-baseline gap-[1.6cqw] whitespace-nowrap rounded-full px-[3.4cqw] py-[1cqw] text-ink shadow-float transition-[transform,opacity] duration-500 ease-spring">
  <p data-role="title" class="text-[4.2cqw] font-bold leading-none"></p><p data-role="sub" class="text-[3.4cqw] font-bold leading-none text-turquoise"></p>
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
  betBtn.innerHTML = Array.from({ length: MAX_BET }, () => `<span class="${COIN} h-[3.4cqw] w-[3.4cqw] transition-transform duration-300 ease-spring"></span>`).join("");
  const pips = [...betBtn.children] as HTMLElement[];
  const purseEl = q("[data-role=purse]");
  const countEl = q("[data-role=count]");
  const waitEl = q("[data-role=wait]");
  const sayEl = q("[data-role=say]");
  const bars = { left: q("[data-role=left]"), right: q("[data-role=right]") };

  const purse = createPurse(localStorage);
  const sfx = new AudioManager();
  const dealer = createDealer();
  const betKey = `arcade:${o.id}:bet`;
  let wanted = Number(localStorage.getItem(betKey)) || 1;
  let cap = MAX_BET;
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
  let seat: Point = [0, 0];
  let seatR = 1;
  let showDealer = true;
  let betHook: (() => void) | null = null;
  let forced: number | null = null;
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
    b.fillStyle = palette.space;
    b.fillRect(0, 0, w, h);
    const rng = createRng(hashSeed(o.id));
    const cols = 10;
    const rows = 8;
    const pts: [number, number][][] = [];
    for (let j = 0; j <= rows; j++) {
      pts.push([]);
      for (let i = 0; i <= cols; i++) {
        const edge = i === 0 || j === 0 || i === cols || j === rows;
        pts[j].push([(i + (edge ? 0 : rng.next() - 0.5) * 0.8) * (w / cols), (j + (edge ? 0 : rng.next() - 0.5) * 0.8) * (h / rows)]);
      }
    }
    const felt = mix(palette.night, o.accent, 0.2);
    const inside = (x: number, y: number) => ((x - w / 2) / (w * 0.47)) ** 2 + ((y - h * 0.52) / (h * 0.4)) ** 2 < 1.2;
    const rim = (r: number) =>
      Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2;
        return [w / 2 + Math.cos(a) * w * 0.47 * r, h * 0.52 + Math.sin(a) * h * 0.4 * r] as const;
      });
    const outer = rim(1.06);
    const inner = rim(1);
    const mesh = (base: string, lift: number) => {
      const tone = createRng(hashSeed(o.id));
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const [a, b2, c, d] = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]];
          for (const tri of [[a, b2, c], [a, c, d]]) {
            const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
            b.fillStyle = shade(base, (tone.next() - 0.5) * 0.12 * lift - (cy / h) * 0.08);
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
    mesh(palette.abyss, 0.6);
    b.save();
    b.beginPath();
    inner.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)));
    b.clip();
    mesh(felt, 1);
    b.restore();
    for (let i = 0; i < 28; i++) {
      const j = (i + 1) % 28;
      const lit = Math.sin((i / 28) * Math.PI * 2 + 0.6);
      b.fillStyle = shade(palette["gold-deep"], lit > 0 ? lit * 0.35 : lit * 0.45);
      b.beginPath();
      b.moveTo(...outer[i]);
      b.lineTo(...outer[j]);
      b.lineTo(...inner[j]);
      b.lineTo(...inner[i]);
      b.closePath();
      b.fill();
    }
    for (let i = 0; i < 40; i++) {
      const x = rng.next() * w;
      const y = rng.next() * h;
      if (inside(x, y)) continue;
      b.fillStyle = `rgba(232,237,255,${0.25 + rng.next() * 0.5})`;
      b.fillRect(x, y, 1.4, 1.4);
    }
  };

  const place = () => {
    pot = [w / 2, h * 0.52];
    seatR = w * 0.052;
    seat = [w / 2, h * 0.145];
  };
  const resize = () => {
    w = Math.max(1, root.clientWidth);
    h = Math.max(1, root.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    place();
    paintBg();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  offs.push(() => ro.disconnect());
  resize();

  const bet = () => forced ?? Math.max(1, Math.min(wanted, cap, purse.coins() || 1));
  const refresh = () => {
    const coins = purse.coins();
    const b = bet();
    pips.forEach((p, i) => {
      p.style.opacity = i < cap ? (i < b ? "1" : "0.22") : "0.06";
      p.style.transform = `translateY(${i < b ? "-0.5cqw" : "0"}) scale(${i < b ? 1 : 0.82})`;
    });
    betBtn.disabled = locked && !betHook;
    el.dataset.coins = String(coins);
    el.dataset.bet = String(b);
    el.dataset.cap = String(cap);
    el.dataset.broke = String(broke);
  };
  const step = (dir: number) => {
    if (betHook) return dir > 0 && betHook();
    if (locked) return;
    const top = Math.min(cap, Math.max(1, purse.coins()));
    const b = bet();
    wanted = dir > 0 ? (b >= top ? 1 : b + 1) : Math.max(1, b - 1);
    localStorage.setItem(betKey, String(wanted));
    sfx.play("coin");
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
        b.textContent = a.label;
        b.className = `${BTN} ${a.gold ? "press-gold text-ink" : "bg-white/15 text-starlight"}`;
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
    const count = Math.min(n, 24);
    for (let i = 0; i < count; i++) {
      const j = (k: number) => (Math.sin(i * 12.9898 + k) * 43758.5453) % 1;
      flights.push({ at: clock + i * (host.reducedMotion ? 0 : 55), from: [a[0] + j(1) * w * 0.02, a[1] + j(2) * w * 0.02], to: [b[0] + j(3) * w * 0.03, b[1] + j(4) * w * 0.02], home: to === "purse" });
    }
  };
  const drawCoin = (x: number, y: number, r: number, spin: number) => {
    const sx = Math.max(0.25, Math.abs(Math.cos(spin)));
    ctx.fillStyle = palette["gold-deep"];
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.18, r * sx, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.ellipse(x, y, r * sx, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(palette.gold, 0.45);
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25 * sx, y - r * 0.3, r * 0.3 * sx, r * 0.22, -0.5, 0, Math.PI * 2);
    ctx.fill();
  };
  const flightsStep = () => {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      const p = (clock - f.at) / (host.reducedMotion ? 160 : FLY);
      if (p < 0) continue;
      if (p >= 1) {
        flights.splice(i, 1);
        sfx.play("coin");
        continue;
      }
      const e = 1 - (1 - p) * (1 - p);
      const x = f.from[0] + (f.to[0] - f.from[0]) * e;
      const y = f.from[1] + (f.to[1] - f.from[1]) * e - Math.sin(p * Math.PI) * h * (host.reducedMotion ? 0 : 0.12);
      drawCoin(x, y, w * 0.018, p * 9);
    }
  };

  const checkBroke = () => {
    const left = purse.refillIn();
    const was = broke;
    broke = left !== null;
    const s = Math.ceil((left ?? 0) / 1000);
    waitEl.textContent = left === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    if (was && !broke) {
      fly(STAKE, seat, "purse");
      dealer.react("glad", clock);
      sfx.melody(JINGLES.win);
    }
    if (was !== broke) {
      actions(list);
      refresh();
    }
  };

  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(100, t - last) : 16;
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
      shown += (coins - shown) * Math.min(1, dt / 160);
      if (Math.abs(coins - shown) < 0.5) shown = coins;
    }
    countEl.textContent = Math.round(shown).toLocaleString("en-US");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(bg, 0, 0, w, h);
    if (showDealer) dealer.draw(ctx, seat[0], seat[1], seatR, clock, host.reducedMotion, seat[0] > w * 0.75 ? 0 : seat[0] > w * 0.6 ? -1 : 1);
    draw(ctx, clock, dt);
    flightsStep();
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
  listen(document, "visibilitychange", () => {
    if (document.hidden) {
      stop();
      sfx.suspend();
    } else {
      start();
      sfx.resume();
    }
  });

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
    } else if (LESS.includes(e.code)) step(-1);
    else if (MORE.includes(e.code)) step(1);
  });

  refresh();
  checkBroke();
  start();

  const react = (m: Mood) => dealer.react(m, clock);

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
    set(data: Record<string, string | number | boolean>) {
      for (const [k, v] of Object.entries(data)) el.dataset[k] = String(v);
    },
    after(ms: number, fn: () => void) {
      timers.push({ at: clock + ms, fn });
    },
    play(s: Sfx) {
      sfx.play(s);
    },
    jingle(j: Jingle) {
      sfx.melody(JINGLES[j], j === "lose" ? "sine" : "triangle");
    },
    react,
    dealer,
    host(x: number, y: number, r: number, visible = true) {
      seat = [x, y];
      seatR = r;
      showDealer = visible;
    },
    pot(x: number, y: number) {
      pot = [x, y];
    },
    fly,
    coins: () => purse.coins(),
    coin: drawCoin,
    pile(x: number, y: number, n: number, r = w * 0.022) {
      for (let i = 0; i < n; i++) drawCoin(x + ((i * 7) % 3) * r * 0.08, y - i * r * 0.42, r, 0);
    },
    onBet(fn: (() => void) | null) {
      betHook = fn;
      refresh();
    },
    showBet(n: number | null) {
      forced = n;
      refresh();
    },
    bet,
    cap(n: number) {
      cap = Math.max(1, Math.min(MAX_BET, n));
      refresh();
    },
    busy(on: boolean, lock = on) {
      locked = lock;
      idle = !on;
      if (idle) checkBroke();
      refresh();
    },
    lockBet(on: boolean) {
      locked = on;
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
    pay(gross: number, staked: number, from: Spot = "pot") {
      purse.give(gross);
      host.submit(purse.coins());
      if (gross > 0) fly(gross, from, "purse");
      const big = gross >= staked * 4 && gross > 0;
      sfx.melody(JINGLES[big ? "big" : gross > staked ? "win" : gross === staked ? "push" : "lose"], gross < staked ? "sine" : "triangle");
      react(big ? "wow" : gross > staked ? "sad" : gross === staked ? "think" : "glad");
      refresh();
    },
    dispose() {
      stop();
      for (const off of offs) off();
      timers.length = 0;
      sfx.close();
      el.remove();
    },
  };
}
