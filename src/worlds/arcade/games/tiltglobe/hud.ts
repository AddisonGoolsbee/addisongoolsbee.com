export const tenthsOf = (t: number) => Math.floor(Math.round(t * 1000) / 100);

export const clock = (t: number) => {
  const tenths = tenthsOf(t);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, "0")}.${tenths % 10}`;
};

export interface TrackInfo {
  name: string;
  gates: number;
  best: number | null;
}

export interface CardData {
  kind: "ready" | "done" | "paused";
  pick: number;
  tracks: TrackInfo[];
  result?: { track: number; time: number; best: boolean; falls: number };
  touch: boolean;
}

const el = (tag: string, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function createHud(root: HTMLElement, on: { pick(i: number): void; start(): void; back(): void; tilt(): void }, touch: boolean) {
  const wrap = el("div", "pointer-events-none absolute inset-0 select-none font-sans text-ink");
  wrap.dataset.testid = "tiltglobe-hud";
  const bar = el("div", "absolute inset-x-0 top-0 grid grid-cols-3 items-start gap-[0.6em] p-[0.8em] portrait:pt-[64px]");
  const mid = el("span", "flex flex-col items-center gap-[0.3em]");
  const timer = el("span", "font-display text-[1.9em] font-semibold leading-none text-starlight tabular-nums [text-shadow:0_0.08em_0.3em_#05070f,0_0_0.12em_#05070f]");
  const name = el("span", "whitespace-nowrap font-display text-[0.95em] font-semibold text-starlight/90 [text-shadow:0_0_0.25em_#05070f,0_0_0.1em_#05070f]");
  mid.append(timer, name);
  const right = el("span", "flex flex-col items-end gap-[0.35em]");
  const gate = el("span", "pill rounded-full px-[0.9em] py-[0.25em] font-display font-semibold tabular-nums");
  const best = el("span", "text-[0.8em] font-extrabold uppercase tracking-[0.08em] text-starlight/70");
  right.append(gate, best);
  bar.append(el("span", ""), mid, right);
  const toastRow = el("div", "absolute inset-x-0 top-[17%] flex justify-center");
  const toast = el("div", "paper rounded-full px-[1.1em] py-[0.35em] font-display text-[1.35em] font-semibold text-ink opacity-0 transition-opacity duration-300");
  toastRow.append(toast);
  toast.dataset.testid = "tiltglobe-toast";
  const cardRow = el("div", "absolute inset-0 grid place-items-center");
  const card = el("div", "paper pointer-events-auto w-[min(30em,92%)] rounded-3xl p-[1.2em]");
  cardRow.append(card);
  card.dataset.testid = "tiltglobe-card";
  const ring = el("div", "absolute hidden rounded-full border-[3px] border-starlight/60");
  const knob = el("div", "absolute hidden h-[1.6em] w-[1.6em] rounded-full border-[3px] border-ink bg-gold");
  const buttons = el("div", "pointer-events-auto absolute bottom-0 right-0 flex gap-[0.8em] p-[0.8em]");
  const backBtn = el("button", "pill press rounded-full px-[1.1em] py-[0.5em] font-display font-semibold", "Back");
  const tiltBtn = el("button", "pill press rounded-full px-[1.1em] py-[0.5em] font-display font-semibold", "Tilt");
  backBtn.dataset.testid = "tiltglobe-back";
  tiltBtn.dataset.testid = "tiltglobe-tilt";
  backBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    on.back();
  });
  tiltBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    on.tilt();
  });
  buttons.append(backBtn, tiltBtn);
  wrap.append(bar, toastRow, ring, knob, cardRow);
  if (touch) wrap.append(buttons);
  root.append(wrap);
  let toastUntil = 0;
  let shown = "init";

  const tile = (info: TrackInfo, i: number, on2: boolean) => {
    const b = el("button", "press flex min-w-0 flex-1 flex-col items-start gap-[0.15em] rounded-2xl bg-moonlit-lo p-[0.65em] text-left");
    b.dataset.testid = `tiltglobe-track-${i + 1}`;
    if (on2) b.classList.add("ring-on");
    const head = el("span", "flex items-center gap-[0.4em]");
    head.append(el("span", "grid h-[1.6em] w-[1.6em] shrink-0 place-items-center rounded-full border-2 border-ink bg-moonlit-hi font-display font-semibold", String(i + 1)));
    head.append(el("span", "font-display text-[1.05em] font-semibold leading-tight", info.name));
    b.append(head);
    b.append(el("span", "text-[0.85em] font-bold text-muted", `${info.gates} gates`));
    b.append(el("span", "text-[0.85em] font-bold text-turquoise tabular-nums", info.best === null ? "not rolled yet" : `best ${clock(info.best)}`));
    b.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      on.pick(i);
    });
    return b;
  };

  return {
    resize(w: number) {
      wrap.style.fontSize = `${Math.max(11, Math.min(20, w / 50))}px`;
    },
    top(o: { track: string; time: number; gate: number; gates: number; best: number | null; show: boolean }) {
      bar.style.visibility = o.show ? "visible" : "hidden";
      buttons.style.visibility = o.show ? "visible" : "hidden";
      const n = o.track;
      if (name.textContent !== n) name.textContent = n;
      const t = clock(o.time);
      if (timer.textContent !== t) timer.textContent = t;
      const g = `Gate ${o.gate} / ${o.gates}`;
      if (gate.textContent !== g) gate.textContent = g;
      const b = o.best === null ? "" : `best ${clock(o.best)}`;
      if (best.textContent !== b) best.textContent = b;
    },
    toast(text: string, ms = 1300) {
      toast.textContent = text;
      toast.style.opacity = "1";
      toast.classList.remove("animate-pop-in");
      void toast.offsetWidth;
      toast.classList.add("animate-pop-in");
      toastUntil = performance.now() + ms;
    },
    tick() {
      if (toastUntil && performance.now() > toastUntil) {
        toast.style.opacity = "0";
        toastUntil = 0;
      }
    },
    card(d: CardData | null) {
      const key = d ? JSON.stringify(d) : "";
      if (key === shown) return;
      shown = key;
      card.replaceChildren();
      card.style.display = d ? "" : "none";
      card.dataset.kind = d?.kind ?? "";
      if (!d) return;
      card.classList.remove("animate-pop-in");
      void card.offsetWidth;
      card.classList.add("animate-pop-in");
      if (d.kind === "paused") {
        card.append(el("p", "font-display text-[1.9em] font-semibold leading-tight text-turquoise", "Paused"));
        card.append(el("p", "mt-[0.3em] leading-snug", "The ball waits where you left it."));
        const go = el("button", "pill pill-gold press mt-[0.9em] rounded-full px-[1.1em] py-[0.4em] font-display font-semibold", d.touch ? "Tap to keep rolling" : "Space to keep rolling");
        go.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          on.start();
        });
        card.append(go);
        return;
      }
      card.append(el("p", "font-display text-[1.9em] font-semibold leading-tight text-turquoise", "Tiltglobe"));
      const r = d.result;
      card.append(
        el(
          "p",
          "mt-[0.25em] leading-snug",
          r ? `${d.tracks[r.track].name} in ${clock(r.time)}${r.best ? ". New best!" : "."}${r.falls ? ` ${r.falls} ${r.falls === 1 ? "fall" : "falls"}.` : " No falls."}` : "Tilt the globe. Roll the ball through every numbered gate into the gold cup.",
        ),
      );
      const row = el("div", "mt-[0.9em] flex gap-[0.5em]");
      d.tracks.forEach((t, i) => row.append(tile(t, i, i === d.pick)));
      card.append(row);
      const go = el("button", "pill pill-gold press mt-[0.9em] rounded-full px-[1.1em] py-[0.4em] font-display font-semibold", d.touch ? `Tap to roll ${d.tracks[d.pick].name}` : `Space to roll ${d.tracks[d.pick].name}`);
      go.dataset.testid = "tiltglobe-go";
      go.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        on.start();
      });
      card.append(go);
    },
    drag(origin: { x: number; y: number; r: number } | null, at?: { x: number; y: number }) {
      ring.classList.toggle("hidden", !origin);
      knob.classList.toggle("hidden", !origin);
      if (!origin || !at) return;
      Object.assign(ring.style, { left: `${origin.x - origin.r}px`, top: `${origin.y - origin.r}px`, width: `${origin.r * 2}px`, height: `${origin.r * 2}px` });
      Object.assign(knob.style, { left: `${at.x}px`, top: `${at.y}px`, transform: "translate(-50%, -50%)" });
    },
    tiltOn(on2: boolean) {
      tiltBtn.classList.toggle("ring-on", on2);
    },
    dispose() {
      wrap.remove();
    },
  };
}

export type Hud = ReturnType<typeof createHud>;
