import { pouchCorner } from "../../../../pocket/live";
import { jugOutline, type Poly } from "./geometry";
import { FILL, type Kind } from "./physics";
import type { Placard } from "./placard";
import type { Upcoming } from "./queue";
import type { ScoreLine } from "./score";
import { water } from "./slosh";

const POUCH_GAP = 8;

const pathOf = (poly: Poly) => poly.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("") + "Z";
const OUTLINE = pathOf(jugOutline());
const WATER: Record<Kind, string> = {
  full: pathOf(water(FILL.full, { x: 0, y: 1 }).poly),
  half: pathOf(water(FILL.half, { x: 0, y: 1 }).poly),
  empty: "",
};

function icon(u: Upcoming, size: number) {
  const cap = u.gilded ? "#ffcf3f" : "#2f7bd8";
  return `<svg viewBox="-30 -52 60 104" width="${size * 0.58}" height="${size}" aria-hidden="true">
    <path d="${OUTLINE}" fill="rgba(150,205,255,0.35)" stroke="rgba(28,80,160,0.7)" stroke-width="2.4"/>
    ${FILL[u.kind] > 0 ? `<path d="${WATER[u.kind]}" fill="rgba(48,130,226,0.8)"/>` : ""}
    <rect x="-11" y="-49" width="22" height="9" rx="2.5" fill="${cap}"/>
  </svg>`;
}

export interface Card {
  kicker: string;
  placard: Placard;
  year: number;
  lines: ScoreLine[];
  total: number;
  note: string;
  record: boolean;
  animate: boolean;
  actions: HTMLButtonElement[];
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const ICON = {
  sound: "M5 9h3l5-4v14l-5-4H5V9Zm11 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12",
  mute: "M5 9h3l5-4v14l-5-4H5V9Zm11 1 5 5m0-5-5 5",
  restart: "M5 12a7 7 0 1 0 2.1-5M5 4v4h4",
};

const glyph = (d: string) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

const signed = (n: number, plus: string) => `${n < 0 ? "−" : n > 0 ? plus : ""}${Math.abs(n).toLocaleString("en-US")}`;

const action = "h-11 flex-1 min-w-0 whitespace-nowrap px-3 text-sm sm:text-base";
const chip = "pointer-events-auto rounded-2xl bg-moonlit/90 shadow-float px-3 py-2 text-ink";
const tool = "w-9 h-9 grid place-items-center bg-moonlit/90 text-ink/70 shadow-float";
const button =
  "pointer-events-auto rounded-full font-display font-semibold transition-transform duration-300 ease-spring active:scale-90 hover:scale-105 disabled:opacity-40 disabled:hover:scale-100";

export class Hud {
  readonly el = el("div", "absolute inset-0 pointer-events-none font-display select-none");
  readonly rotate = el("button", `${button} w-14 h-14 bg-moonlit text-ink shadow-float text-2xl grid place-items-center`, "↻");
  readonly exhibit = el("button", `${button} h-14 px-6 bg-gold text-ink shadow-float text-lg`, "Exhibit");
  readonly restart = el("button", `${button} ${tool}`);
  readonly mute = el("button", `${button} ${tool}`);
  readonly again = el("button", `${button} ${action} bg-gold text-ink`, "Another piece");
  readonly leave = el("button", `${button} ${action} bg-ink/10 text-ink`, "Leave gallery");
  readonly close = el("button", `${button} ${action} bg-turquoise text-moonlit`, "Back to the plinth");
  readonly artwork = el(
    "button",
    "pointer-events-auto absolute left-0 top-0 rounded-sm opacity-0 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold hover:bg-white/10",
  );
  private readonly piece = el("div", "text-xs uppercase tracking-widest text-muted");
  private readonly queue = el("div", "flex flex-wrap items-end gap-1 mt-1");
  private readonly height = el("div", "text-2xl min-[360px]:text-3xl font-semibold leading-none text-turquoise tabular-nums", "0.00 m");
  private readonly forecast = el("div", "text-xs text-muted mt-1");
  private readonly overhang = el("div", "mt-1");
  private readonly overhangValue = el("span", "text-lg font-semibold text-gold-deep tabular-nums");
  private readonly banner = el(
    "div",
    "absolute left-1/2 top-[22%] -translate-x-1/2 whitespace-nowrap rounded-full bg-ink/85 text-starlight px-5 py-2 text-base sm:text-lg shadow-float transition-all duration-500 ease-spring opacity-0 scale-75",
  );
  private readonly slot = el("div", "absolute flex pointer-events-none");
  private readonly card = el(
    "div",
    "w-[min(23rem,calc(100vw-2rem))] max-h-full flex flex-col overflow-hidden paper rounded-3xl shadow-float text-ink font-sans transition-all duration-700 ease-spring",
  );
  private readonly body = el("div", "grid content-start min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-4 sm:px-6 sm:pt-6");
  private readonly more = el("div", "pointer-events-none hidden justify-center -mt-1 mb-2 transition-opacity duration-300");
  private details?: HTMLElement;
  private readonly sum = el("div", "flex items-center justify-between gap-3");
  private readonly actions = el("div", "flex gap-2 mt-3");
  private readonly footer = el("div", "shrink-0 px-5 pb-5 pt-3 sm:px-6 sm:pb-6 border-t border-ink/15");
  private readonly top = el("div", "absolute left-3 right-3 top-3 flex items-start justify-between gap-2");
  private readonly bottom = el("div", "absolute inset-x-3 bottom-3 flex items-end justify-between gap-3");
  private readonly zoomed: HTMLElement[] = [];
  private readonly playing = [this.top, this.bottom];
  private readonly sizes = new ResizeObserver(() => this.measure());
  private narrow = false;
  private icons = { first: 34, rest: 22 };
  private items: { items: Upcoming[]; holding: boolean } = { items: [], holding: false };
  insets = { top: 0, bottom: 0 };
  private lastQueue = "";
  private countUp = 0;

  constructor() {
    const topLeft = el("div", `${chip} min-w-0`);
    topLeft.append(this.piece, this.queue);
    const topRight = el("div", `${chip} shrink-0 text-right`);
    topLeft.dataset.testid = "jugs-pieces";
    topRight.dataset.testid = "jugs-stats";
    this.top.append(topLeft, topRight);
    const tools = el("div", "flex gap-2");
    tools.append(this.restart, this.mute);
    this.overhang.append(this.overhangValue, el("span", "text-xs text-muted ml-1", "overhang"));
    topRight.append(this.height, el("div", "text-xs text-muted", "tallest standing"), this.overhang, this.forecast);
    const actions = el("div", "flex items-center gap-3");
    actions.append(this.rotate, this.exhibit);
    this.bottom.append(tools, actions);
    this.zoomed.push(topLeft, topRight, tools, actions, this.banner, this.card);
    for (const e of this.playing) e.classList.add("transition-opacity", "duration-300");
    this.rotate.setAttribute("aria-label", "Turn jug");
    this.rotate.dataset.testid = "jugs-rotate";
    this.restart.innerHTML = glyph(ICON.restart);
    this.restart.setAttribute("aria-label", "Start this piece over");
    this.restart.title = "Start over";
    this.restart.dataset.testid = "jugs-restart";
    this.mute.dataset.testid = "jugs-mute";
    this.setMuted(false);
    for (const b of [this.rotate, this.exhibit, this.restart, this.mute]) b.addEventListener("mousedown", (e) => e.preventDefault());
    this.exhibit.dataset.testid = "jugs-exhibit";
    this.again.dataset.testid = "jugs-again";
    this.leave.dataset.testid = "jugs-leave";
    this.close.dataset.testid = "jugs-close";
    this.artwork.dataset.testid = "jugs-artwork";
    this.card.dataset.testid = "jugs-placard";
    this.more.append(el("span", "rounded-full bg-ink/80 px-3 py-0.5 text-[0.7rem] font-display text-moonlit shadow-float", "more below ↓"));
    this.more.dataset.testid = "jugs-more";
    this.footer.append(this.more, this.sum, this.actions);
    this.card.append(this.body, this.footer);
    this.body.addEventListener("scroll", () => this.fade(), { passive: true });
    for (const e of [this.body, this.top, this.bottom]) this.sizes.observe(e);
    this.hideCard();
    this.slot.append(this.card);
    this.el.append(this.artwork, this.top, this.banner, this.bottom, this.slot);
  }

  layout(wide: boolean, w: number, h: number) {
    const zoom = wide ? Math.round(Math.min(2, Math.max(1, Math.min(w / 1280, h / 760))) * 20) / 20 : h < 320 ? 0.85 : 1;
    for (const e of this.zoomed) e.style.zoom = String(zoom);
    this.slot.className = wide
      ? "absolute inset-y-4 right-[6%] flex items-center pointer-events-none"
      : "absolute inset-x-4 bottom-4 flex items-end justify-center pointer-events-none";
    this.slot.style.top = wide ? "" : "max(0.75rem, min(38%, calc(100% - 28rem)))";
    const clear = this.pouchClearance();
    this.top.style.right = clear ? `${clear}px` : "";
    this.slot.style.right = wide && clear ? `max(6%, ${clear}px)` : "";
    const narrow = w < 420;
    if (narrow !== this.narrow) {
      this.narrow = narrow;
      this.icons = narrow ? { first: 26, rest: 16 } : { first: 34, rest: 22 };
      this.lastQueue = "";
      this.setQueue(this.items.items, this.items.holding);
    }
  }

  private pouchClearance() {
    const corner = pouchCorner();
    if (!corner) return 0;
    const box = this.el.getBoundingClientRect();
    return corner.left < box.right && corner.bottom > box.top && corner.top < box.bottom ? box.right - corner.left + POUCH_GAP : 0;
  }

  private measure() {
    this.insets = { top: this.top.offsetTop + this.top.offsetHeight, bottom: this.el.offsetHeight - this.bottom.offsetTop };
    this.fade();
  }

  setMuted(muted: boolean) {
    this.mute.innerHTML = glyph(muted ? ICON.mute : ICON.sound);
    this.mute.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    this.mute.title = muted ? "Unmute" : "Mute";
    this.mute.dataset.muted = String(muted);
  }

  cardLeft() {
    return this.slot.offsetLeft;
  }

  setPiece(n: number, forecast: { dir: number; strength: number }) {
    this.piece.textContent = `Piece No. ${n}`;
    const dots = "●".repeat(forecast.strength) + "○".repeat(5 - forecast.strength);
    this.forecast.textContent = `gust ${forecast.dir > 0 ? "→" : "←"} ${dots}`;
  }

  setQueue(items: Upcoming[], holding: boolean) {
    this.items = { items, holding };
    const key = items.map((u) => u.kind + u.gilded).join() + holding;
    if (key === this.lastQueue) return;
    this.lastQueue = key;
    this.queue.innerHTML = items
      .map((u, i) => `<span class="${i === 0 && holding ? "" : "opacity-60"}">${icon(u, i === 0 ? this.icons.first : this.icons.rest)}</span>`)
      .join("");
  }

  showPlay(show: boolean) {
    for (const e of this.playing) {
      e.classList.toggle("opacity-0", !show);
      e.inert = !show;
    }
  }

  setHeight(cm: number) {
    this.height.textContent = `${(cm / 100).toFixed(2)} m`;
  }

  setOverhang(cm: number) {
    this.overhangValue.classList.toggle("opacity-40", cm <= 0);
    this.overhangValue.textContent = `${cm} cm`;
  }

  placeArtwork(rect: { x: number; y: number; w: number; h: number } | undefined, title: string) {
    this.artwork.hidden = !rect;
    if (!rect) return;
    this.artwork.setAttribute("aria-label", `Your best piece, ${title}. Show its placard.`);
    this.artwork.style.width = `${rect.w}px`;
    this.artwork.style.height = `${rect.h}px`;
    this.artwork.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
  }

  private fade() {
    const b = this.body;
    const over = b.scrollHeight > b.clientHeight + 1;
    this.details?.classList.toggle("order-last", over);
    this.more.classList.toggle("hidden", !over);
    this.more.classList.toggle("flex", over);
    this.more.classList.toggle("opacity-0", b.scrollTop + b.clientHeight >= b.scrollHeight - 4);
  }

  say(text: string | null) {
    if (text) this.banner.textContent = text;
    this.banner.classList.toggle("opacity-0", !text);
    this.banner.classList.toggle("scale-75", !text);
  }

  hideCard() {
    this.card.classList.add("opacity-0", "scale-75", "pointer-events-none");
    this.card.classList.remove("pointer-events-auto");
    this.card.inert = true;
  }

  showCard(c: Card) {
    const body = this.body;
    body.replaceChildren();
    body.scrollTop = 0;
    const list = el("ul", "mt-3 border-t border-ink/15 pt-3 space-y-1 text-sm");
    list.dataset.testid = "jugs-lines";
    for (const line of c.lines) {
      const li = el("li", "flex justify-between gap-4");
      li.append(el("span", "", line.label), el("span", "tabular-nums font-semibold", signed(line.points, "+")));
      list.append(li);
    }
    if (!c.lines.length) list.append(el("li", "text-muted", "Nothing left standing to score."));
    const details = el("div", "mt-3");
    details.append(
      el("div", "text-sm", `You, ${c.year}`),
      el("div", "text-sm text-muted", c.placard.medium),
      el("blockquote", "mt-3 font-display italic text-base leading-snug", `“${c.placard.critic}”`),
      el("div", "text-xs text-muted mt-1", "said a critic, deadpan"),
    );
    this.details = details;
    body.append(
      el("div", "text-[0.7rem] uppercase tracking-[0.2em] text-muted", c.kicker),
      el("h2", "font-display text-xl sm:text-2xl font-semibold italic leading-tight mt-2", c.placard.title),
      details,
      list,
    );
    const value = el("span", "font-display text-3xl sm:text-4xl font-semibold leading-none text-turquoise tabular-nums", "0");
    value.dataset.testid = "jugs-total";
    const label = el("div", "min-w-0");
    label.append(
      el("div", "font-display text-lg leading-tight", "Total"),
      el("div", `text-xs ${c.record ? "text-gold-deep font-semibold" : "text-muted"}`, c.note),
    );
    this.sum.replaceChildren(label, value);
    this.actions.replaceChildren(...c.actions);
    this.card.classList.remove("opacity-0", "scale-75", "pointer-events-none");
    this.card.classList.add("pointer-events-auto");
    this.card.inert = false;
    cancelAnimationFrame(this.countUp);
    const start = performance.now();
    const tick = (now: number) => {
      const k = c.animate ? Math.min(1, (now - start) / 900) : 1;
      value.textContent = signed(Math.round(c.total * (1 - Math.pow(1 - k, 3))), "");
      if (k < 1 && this.card.isConnected) this.countUp = requestAnimationFrame(tick);
    };
    this.countUp = requestAnimationFrame(tick);
    this.fade();
    c.actions[0].focus({ preventScroll: true });
  }

  dispose() {
    cancelAnimationFrame(this.countUp);
    this.sizes.disconnect();
    this.el.remove();
  }
}
