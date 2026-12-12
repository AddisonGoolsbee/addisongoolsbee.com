import { palette } from "../../../palette";
import { AudioManager, type Sfx } from "../../../vendor/chipstack/lib/audio";
import { createRng, hashSeed } from "../../../vendor/chipstack/lib/rng";
import type { ArcadeHost } from "../types";
import { mix, shade } from "./glyphs";
import { BETS, clampBet, createWallet, STAKE } from "./wallet";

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

export type Table = ReturnType<typeof createTable>;

const BTN = "press pointer-events-auto rounded-full px-[3.4cqw] py-[1.5cqw] text-[3.7cqw] font-bold leading-none disabled:opacity-40";
const ROUND = "press grid h-[5.8cqw] w-[5.8cqw] place-items-center rounded-full bg-white/10 text-starlight disabled:opacity-30";
const LESS = ["Minus", "NumpadSubtract", "BracketLeft"];
const MORE = ["Equal", "NumpadAdd", "BracketRight"];

export function createTable(root: HTMLElement, host: ArcadeHost, o: TableOptions) {
  const el = document.createElement("div");
  el.dataset.testid = o.id;
  el.className = "absolute inset-0 overflow-hidden select-none font-display text-starlight";
  el.style.containerType = "size";
  el.innerHTML = `<canvas role="img" aria-label="${o.label}" class="absolute inset-0 h-full w-full" style="touch-action:manipulation"></canvas>
<div class="pointer-events-none absolute inset-x-[2.5cqw] top-[2.2cqw] flex items-start justify-between">
  <div class="paper flex items-center gap-[1.2cqw] rounded-full py-[0.9cqw] pl-[1cqw] pr-[2.4cqw] text-[3.5cqw] font-bold text-ink shadow-float">
    <span class="inline-block h-[3.8cqw] w-[3.8cqw] rounded-full border-[0.8cqw] border-dashed border-cream bg-berry"></span>
    <span data-role="count"></span><span data-role="wait" class="text-[2.8cqw] text-muted"></span>
  </div>
  <div class="pointer-events-auto flex items-center gap-[1cqw] rounded-full bg-white/10 p-[0.6cqw] text-[3.4cqw] font-bold">
    <button data-testid="${o.id}-less" aria-label="Lower bet" class="${ROUND}">−</button>
    <span data-role="bet" class="min-w-[8cqw] text-center text-gold"></span>
    <button data-testid="${o.id}-more" aria-label="Raise bet" class="${ROUND}">+</button>
  </div>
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
  const [lessBtn, moreBtn] = el.querySelectorAll<HTMLButtonElement>("[aria-label$=bet]");
  const countEl = q("[data-role=count]");
  const waitEl = q("[data-role=wait]");
  const betEl = q("[data-role=bet]");
  const sayEl = q("[data-role=say]");
  const bars = { left: q("[data-role=left]"), right: q("[data-role=right]") };

  const wallet = createWallet(localStorage);
  const sfx = new AudioManager();
  const betKey = `arcade:${o.id}:bet`;
  let wanted = Number(localStorage.getItem(betKey)) || 25;
  let locked = false;
  let idle = true;
  let broke = false;
  let shown = wallet.chips();
  let w = 1;
  let h = 1;
  let dpr = 1;
  let clock = 0;
  let last = 0;
  let raf = 0;
  let nextBrokeCheck = 0;
  let list: Action[] = [];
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

  const resize = () => {
    w = Math.max(1, root.clientWidth);
    h = Math.max(1, root.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    paintBg();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  offs.push(() => ro.disconnect());
  resize();

  const bet = () => clampBet(wanted, wallet.chips());
  const refresh = () => {
    const chips = wallet.chips();
    const b = bet();
    betEl.textContent = String(b);
    lessBtn.disabled = locked || b <= BETS[0];
    moreBtn.disabled = locked || BETS.every((x) => x <= b || x > chips);
    el.dataset.chips = String(chips);
    el.dataset.bet = String(b);
    el.dataset.broke = String(broke);
  };
  const step = (dir: number) => {
    if (locked) return;
    const b = bet();
    const i = BETS.indexOf(b as (typeof BETS)[number]);
    const next = BETS[Math.max(0, Math.min(BETS.length - 1, i + dir))];
    if (next > wallet.chips()) return;
    wanted = next;
    localStorage.setItem(betKey, String(wanted));
    sfx.play("click");
    refresh();
  };
  listen(lessBtn, "click", () => step(-1));
  listen(moreBtn, "click", () => step(1));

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

  const checkBroke = () => {
    const left = wallet.refillIn();
    const was = broke;
    broke = left !== null;
    const s = Math.ceil((left ?? 0) / 1000);
    waitEl.textContent = left === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    if (was && !broke) {
      sfx.play("chipWin");
      say(`+${STAKE}`);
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
    const chips = wallet.chips();
    if (shown !== chips) {
      shown += (chips - shown) * Math.min(1, dt / 90);
      if (Math.abs(chips - shown) < 0.5) shown = chips;
    }
    countEl.textContent = Math.round(shown).toLocaleString("en-US");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(bg, 0, 0, w, h);
    draw(ctx, clock, dt);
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

  return {
    el,
    sfx,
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
    chips: () => wallet.chips(),
    bet,
    busy(on: boolean, lock = on) {
      locked = lock;
      idle = !on;
      if (idle) checkBroke();
      refresh();
    },
    stake(n = bet()) {
      if (!wallet.take(n)) return false;
      sfx.play("chipBet");
      refresh();
      return true;
    },
    refund(n: number) {
      wallet.give(n);
      refresh();
    },
    pay(gross: number, staked: number) {
      wallet.give(gross);
      host.submit(wallet.chips());
      sfx.play(gross >= staked * 10 && gross > 0 ? "bigWin" : gross > staked ? "chipWin" : gross === staked ? "click" : "lose");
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
