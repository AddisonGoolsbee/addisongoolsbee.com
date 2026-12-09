import { jugOutline, type Poly } from "./geometry";
import { FILL, type Kind } from "./physics";
import type { Placard } from "./placard";
import type { Upcoming } from "./queue";
import type { ScoreLine } from "./score";
import { water } from "./slosh";

const DESCRIBE: Record<Kind, string> = {
  full: "Full. Heavy and steady.",
  half: "Half full. It sloshes.",
  empty: "Empty. Light and bouncy.",
};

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

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const chip = "pointer-events-auto rounded-2xl bg-moonlit/90 shadow-float px-3 py-2 text-ink";
const button =
  "pointer-events-auto rounded-full font-display font-semibold transition-transform duration-300 ease-spring active:scale-90 hover:scale-105 disabled:opacity-40 disabled:hover:scale-100";

export class Hud {
  readonly el = el("div", "absolute inset-0 pointer-events-none font-display select-none");
  readonly rotate = el("button", `${button} w-14 h-14 bg-moonlit text-ink shadow-float text-2xl grid place-items-center`, "↻");
  readonly exhibit = el("button", `${button} h-14 px-6 bg-gold text-ink shadow-float text-lg`, "Exhibit");
  readonly again = el("button", `${button} h-11 px-5 bg-gold text-ink text-base`, "Another piece");
  readonly leave = el("button", `${button} h-11 px-5 bg-ink/10 text-ink text-base`, "Leave gallery");
  private readonly piece = el("div", "text-xs uppercase tracking-widest text-muted");
  private readonly queue = el("div", "flex items-end gap-1 mt-1");
  private readonly about = el("div", "text-sm text-ink/80 mt-1");
  private readonly height = el("div", "text-3xl font-semibold leading-none text-turquoise tabular-nums", "0.00 m");
  private readonly forecast = el("div", "text-xs text-muted mt-1");
  private readonly banner = el(
    "div",
    "absolute left-1/2 top-[22%] -translate-x-1/2 whitespace-nowrap rounded-full bg-ink/85 text-starlight px-5 py-2 text-base sm:text-lg shadow-float transition-all duration-500 ease-spring opacity-0 scale-75",
  );
  private readonly hint = el("div", "text-sm text-ink/70 bg-moonlit/80 rounded-full px-4 py-2 shadow-float");
  private readonly slot = el("div", "absolute flex pointer-events-none");
  private readonly card = el(
    "div",
    "w-[min(23rem,calc(100vw-2rem))] max-h-full overflow-auto paper rounded-3xl shadow-float p-6 text-ink font-sans transition-all duration-700 ease-spring",
  );
  private readonly playing: HTMLElement[] = [];
  private lastQueue = "";
  private countUp = 0;

  constructor(touch: boolean) {
    const topLeft = el("div", `${chip} absolute left-3 top-3 max-w-[60%]`);
    topLeft.append(this.piece, this.queue, this.about);
    const topRight = el("div", `${chip} absolute right-3 top-3 text-right`);
    topRight.append(this.height, el("div", "text-xs text-muted", "tallest standing"), this.forecast);
    const bottom = el("div", "absolute inset-x-3 bottom-3 flex items-end justify-between gap-3");
    this.hint.textContent = touch
      ? "Drag to aim, lift to drop. ↻ turns the jug."
      : "Click to drop. Scroll, Q/E or right click to turn. Enter exhibits.";
    const actions = el("div", "flex items-center gap-3 ml-auto");
    actions.append(this.rotate, this.exhibit);
    bottom.append(this.hint, actions);
    this.playing.push(topLeft, topRight, bottom);
    for (const e of this.playing) e.classList.add("transition-opacity", "duration-300");
    this.rotate.setAttribute("aria-label", "Turn jug");
    this.rotate.dataset.testid = "jugs-rotate";
    this.exhibit.dataset.testid = "jugs-exhibit";
    this.again.dataset.testid = "jugs-again";
    this.leave.dataset.testid = "jugs-leave";
    this.card.dataset.testid = "jugs-placard";
    this.hideCard();
    this.slot.append(this.card);
    this.el.append(topLeft, topRight, this.banner, bottom, this.slot);
  }

  layout(wide: boolean) {
    this.slot.className = wide
      ? "absolute inset-y-4 right-[6%] flex items-center pointer-events-none"
      : "absolute inset-x-4 bottom-4 top-[38%] flex items-end justify-center pointer-events-none";
  }

  setPiece(n: number, forecast: { dir: number; strength: number }) {
    this.piece.textContent = `Piece No. ${n}`;
    const dots = "●".repeat(forecast.strength) + "○".repeat(5 - forecast.strength);
    this.forecast.textContent = `gust ${forecast.dir > 0 ? "→" : "←"} ${dots}`;
  }

  setQueue(items: Upcoming[], holding: boolean) {
    const key = items.map((u) => u.kind + u.gilded).join() + holding;
    if (key === this.lastQueue) return;
    this.lastQueue = key;
    this.queue.innerHTML = items
      .map((u, i) => `<span class="${i === 0 && holding ? "" : "opacity-60"}">${icon(u, i === 0 ? 34 : 22)}</span>`)
      .join("");
    const first = items[0];
    this.about.textContent = !first ? "That was the last jug." : first.gilded ? "Gold cap. Put it on top." : DESCRIBE[first.kind];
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

  say(text: string | null) {
    if (text) this.banner.textContent = text;
    this.banner.classList.toggle("opacity-0", !text);
    this.banner.classList.toggle("scale-75", !text);
  }

  showHint(show: boolean) {
    this.hint.classList.toggle("invisible", !show);
  }

  hideCard() {
    this.card.classList.add("opacity-0", "scale-75", "pointer-events-none");
    this.card.classList.remove("pointer-events-auto");
    this.card.inert = true;
  }

  showCard(p: Placard, piece: number, lines: ScoreLine[], total: number, best: number, animate: boolean) {
    const card = this.card;
    card.replaceChildren();
    card.append(
      el("div", "text-[0.7rem] uppercase tracking-[0.2em] text-muted", `Gallery 5 · Piece No. ${piece}`),
      el("h2", "font-display text-2xl font-semibold italic leading-tight mt-2", p.title),
      el("div", "text-sm mt-1", `You, ${new Date().getFullYear()}`),
      el("div", "text-sm text-muted", p.medium),
    );
    const list = el("ul", "mt-4 border-t border-ink/15 pt-3 space-y-1 text-sm");
    for (const line of lines) {
      const li = el("li", "flex justify-between gap-4");
      li.append(el("span", "", line.label), el("span", "tabular-nums font-semibold", `+${line.points.toLocaleString()}`));
      list.append(li);
    }
    if (!lines.length) list.append(el("li", "text-muted", "Nothing left standing to score."));
    const totalRow = el("div", "flex items-baseline justify-between mt-3 border-t border-ink/15 pt-3");
    const value = el("span", "font-display text-4xl font-semibold text-turquoise tabular-nums", "0");
    value.dataset.testid = "jugs-total";
    totalRow.append(el("span", "font-display text-lg", "Total"), value);
    const record = total > best && total > 0;
    const bestRow = el(
      "div",
      `text-sm text-right ${record ? "text-gold-deep font-semibold" : "text-muted"}`,
      record ? "A new personal best" : `Best ${best.toLocaleString()}`,
    );
    const quote = el("blockquote", "mt-4 font-display italic text-base leading-snug", `“${p.critic}”`);
    const by = el("div", "text-xs text-muted mt-1", "said a critic, deadpan");
    const actions = el("div", "flex gap-2 mt-5 flex-wrap");
    actions.append(this.again, this.leave);
    card.append(list, totalRow, bestRow, quote, by, actions);
    card.classList.remove("opacity-0", "scale-75", "pointer-events-none");
    card.classList.add("pointer-events-auto");
    card.inert = false;
    const start = performance.now();
    const tick = (now: number) => {
      const k = animate ? Math.min(1, (now - start) / 900) : 1;
      value.textContent = Math.round(total * (1 - Math.pow(1 - k, 3))).toLocaleString();
      if (k < 1 && card.isConnected) this.countUp = requestAnimationFrame(tick);
    };
    this.countUp = requestAnimationFrame(tick);
    this.again.focus({ preventScroll: true });
  }

  dispose() {
    cancelAnimationFrame(this.countUp);
    this.el.remove();
  }
}
