import { createSignal, For, Match, onCleanup, onMount, Show, Switch, type JSX } from "solid-js";
import { render } from "solid-js/web";
import { borrowLook } from "../../engine/look/bind";
import { sfx } from "../../engine/sound";
import { pouchCorner } from "../../pocket/live";
import { hideMessage } from "../../utils/message";
import { FoldCorner } from "./FoldCorner";
import type { Letter } from "./ids";
import { inked } from "./ink";
import { LETTER_TEXT, type Block } from "./letters";
import css from "./letter.css?inline";

export type Opening = "arrive" | "read";
type Phase = "envelope" | "flap" | "rise" | "open" | "fold";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const SHOUTY = /^[A-Z][A-Z'’.,!?]+$/;

function words(text: string): JSX.Element[] {
  return text.split(/(\s+)/).map((w) => (SHOUTY.test(w) && w.replace(/[^A-Z]/g, "").length > 1 ? <strong class="nb-loud">{w}</strong> : w));
}

const TORN = Array.from({ length: 41 }, (_, i) => {
  const s = Math.sin(i * 78.233 + 1.7) * 43758.5;
  return `${(i * 2.5).toFixed(1)}% ${(1 + (s - Math.floor(s)) * 6).toFixed(1)}px`;
}).join(", ");
const DOG = "var(--nb-dog)";
const clipFor = (letter: Letter) => `polygon(${letter === "complaint" ? TORN : "0 0, 100% 0"}, 100% calc(100% - ${DOG}), calc(100% - ${DOG}) 100%, 0 100%)`;

function Meta(props: { line: string }) {
  const at = props.line.indexOf(": ");
  return at < 0 ? (
    <p class="nb-typed">{props.line}</p>
  ) : (
    <p class="nb-field">
      <span class="nb-typed">{props.line.slice(0, at + 1)}</span>
      <span class="nb-fill">{props.line.slice(at + 2)}</span>
    </p>
  );
}

function Body(props: { block: Block }) {
  const b = props.block;
  return (
    <Switch>
      <Match when={b.kind === "date" && b}>{(d) => <p class="nb-date">{d().text}</p>}</Match>
      <Match when={b.kind === "title" && b}>{(d) => <h2 class="nb-title">{d().text}</h2>}</Match>
      <Match when={b.kind === "meta" && b}>
        {(d) => (
          <div class="nb-meta">
            <For each={d().lines}>{(l) => <Meta line={l} />}</For>
          </div>
        )}
      </Match>
      <Match when={b.kind === "p" && b}>{(d) => <p class="nb-p">{words(d().text)}</p>}</Match>
      <Match when={b.kind === "list" && b}>
        {(d) => (
          <ol class="nb-list">
            <For each={d().items}>{(l) => <li>{words(l)}</li>}</For>
          </ol>
        )}
      </Match>
      <Match when={b.kind === "shout" && b}>{(d) => <p class="nb-shout">{d().text}</p>}</Match>
      <Match when={b.kind === "sign" && b}>
        {(d) => (
          <div class="nb-sign">
            <p>{d().lines[0]}</p>
            <p class="nb-name">
              {d().lines[1]}
              <svg viewBox="0 0 160 30" class="nb-squiggle" aria-hidden="true">
                <path d="M4 18 C 30 26, 60 4, 84 14 S 128 24, 156 6" />
              </svg>
            </p>
          </div>
        )}
      </Match>
      <Match when={b.kind === "ps" && b}>{(d) => <p class="nb-ps">{d().text}</p>}</Match>
    </Switch>
  );
}

function Stamps(props: { word: string }) {
  return (
    <>
      <span class="nb-stamp nb-stamp-1" aria-hidden="true">{props.word}</span>
      <span class="nb-stamp nb-stamp-2" aria-hidden="true">{props.word}</span>
      <span class="nb-stamp nb-stamp-3" aria-hidden="true">{props.word}</span>
    </>
  );
}

function Seal() {
  const teeth = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const b = ((i + 0.5) / 24) * Math.PI * 2;
    return `${i ? "L" : "M"}${(40 + Math.cos(a) * 37).toFixed(1)} ${(40 + Math.sin(a) * 37).toFixed(1)} L${(40 + Math.cos(b) * 32).toFixed(1)} ${(40 + Math.sin(b) * 32).toFixed(1)}`;
  }).join(" ");
  return (
    <svg class="nb-seal" viewBox="0 0 80 80" aria-hidden="true">
      <path d={`${teeth} Z`} class="nb-seal-edge" />
      <circle cx="40" cy="40" r="24" class="nb-seal-ring" />
      <path d="M46 28 A13 13 0 1 0 46 52 A10 10 0 1 1 46 28 Z" class="nb-seal-moon" />
    </svg>
  );
}

function Crest() {
  return (
    <svg class="nb-crest" viewBox="0 0 120 34" aria-hidden="true">
      <path d="M8 17 H40 M80 17 H112" />
      <path d="M66 6 A11 11 0 1 0 66 28 A8.5 8.5 0 1 1 66 6 Z" class="nb-crest-moon" />
      <path d="M48 9 l1.6 3.4 3.6 .5 -2.6 2.5 .6 3.6 -3.2 -1.7 -3.2 1.7 .6 -3.6 -2.6 -2.5 3.6 -.5 Z" class="nb-crest-star" />
    </svg>
  );
}

function Envelope(props: { letter: Letter; phase: Phase }) {
  const urgent = props.letter === "cease";
  return (
    <svg class="nb-env" viewBox="0 0 340 220" aria-hidden="true">
      <path class="nb-env-back" d="M10 14 H330 V206 H10 Z" />
      <path class="nb-env-side" d="M10 206 L150 116 L10 14 Z" />
      <path class="nb-env-side nb-env-dim" d="M330 206 L190 116 L330 14 Z" />
      <path class="nb-env-front" d="M10 206 L170 104 L330 206 Z" />
      <g class="nb-env-flap" classList={{ "nb-env-flap-open": props.phase !== "envelope" }}>
        <path d="M10 14 L170 128 L330 14 Z" />
      </g>
      <g class="nb-env-ink" classList={{ "nb-env-typed": urgent }}>
        <text x="40" y="170" class="nb-env-to">{urgent ? "THE CLAPPER" : "To the loud one"}</text>
        <text x="40" y="192" class="nb-env-addr">Earth (the noisy bit)</text>
      </g>
      <g transform="translate(262 30) rotate(6)">
        <rect class="nb-env-stamp" width="52" height="60" rx="4" />
        <circle class="nb-env-moon" cx="26" cy="26" r="13" />
        <text x="26" y="52" class="nb-env-stamp-text">{LETTER_TEXT[props.letter].stamp}</text>
      </g>
      <Show when={urgent}>
        <text x="60" y="80" class="nb-env-urgent" transform="rotate(-8 120 70)">
          URGENT
        </text>
      </Show>
    </svg>
  );
}

function View(props: { letter: Letter; opening: Opening; close: () => void }) {
  const still = calm();
  const [phase, setPhase] = createSignal<Phase>(props.opening === "read" || still ? "open" : "envelope");
  const [fly, setFly] = createSignal<{ x: number; y: number } | null>(null);
  const text = LETTER_TEXT[props.letter];
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let card!: HTMLDivElement;
  let closing = false;

  const close = () => {
    if (closing || phase() !== "open") return;
    closing = true;
    sfx("panel.close");
    if (still) return props.close();
    const corner = pouchCorner();
    const r = card.getBoundingClientRect();
    if (props.opening === "arrive" && corner) setFly({ x: corner.left + corner.width / 2 - (r.left + r.width / 2), y: corner.top + corner.height / 2 - (r.top + r.height / 2) });
    setPhase("fold");
    later(760, props.close);
  };

  onMount(() => {
    const giveBack = borrowLook();
    onCleanup(() => giveBack(true));
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", key, true);
    onCleanup(() => window.removeEventListener("keydown", key, true));
    if (phase() === "open") {
      hideMessage();
      sfx("panel.open");
      requestAnimationFrame(() => card.focus({ preventScroll: true }));
      return;
    }
    sfx("pocket.find");
    later(650, () => setPhase("flap"));
    later(1050, () => {
      setPhase("rise");
      hideMessage();
    });
    later(1500, () => {
      setPhase("open");
      sfx("panel.open");
      card.focus({ preventScroll: true });
    });
  });
  onCleanup(() => timers.forEach(clearTimeout));

  return (
    <div class="nb-host" data-testid="neighbor-letter" data-letter={props.letter} data-phase={phase()} data-opening={props.opening}>
      <div class="nb-dim" classList={{ "nb-dim-on": phase() !== "fold" }} onClick={close} />
      <Show when={phase() !== "open" && phase() !== "fold"}>
        <div class="nb-env-wrap" classList={{ "nb-env-drop": phase() === "rise" }}>
          <Envelope letter={props.letter} phase={phase()} />
        </div>
      </Show>
      <div
        ref={card}
        tabindex="-1"
        role="dialog"
        aria-label={text.name}
        class={`nb-card nb-${props.letter}`}
        classList={{ "nb-card-hidden": phase() === "envelope" || phase() === "flap", "nb-card-rise": phase() === "rise", "nb-card-open": phase() === "open", "nb-card-fold": phase() === "fold" }}
        style={{ "clip-path": clipFor(props.letter), ...(fly() ? { "--fx": `${fly()!.x}px`, "--fy": `${fly()!.y}px` } : {}) }}
        onClick={(e) => e.stopPropagation()}
      >
        <div class="nb-scroll" data-testid="neighbor-letter-paper">
          <div class="nb-text">
            <Show when={props.letter === "invite"}>
              <Crest />
            </Show>
            <For each={text.blocks}>{(b) => <Body block={b} />}</For>
            <Show when={props.letter === "cease"}>
              <Stamps word={text.stamp} />
              <Seal />
            </Show>
          </div>
        </div>
        <i class="nb-crease" aria-hidden="true" />
        <FoldCorner testid="neighbor-letter-close" label="Fold it up" word="fold" onFold={close} />
      </div>
    </div>
  );
}

const [queue, setQueue] = createSignal<{ letter: Letter; opening: Opening; closed: () => void }[]>([]);
let host: HTMLDivElement | null = null;

export function showLetter(letter: Letter, opening: Opening, closed: () => void) {
  if (queue().some((x) => x.letter === letter)) return closed();
  setQueue((q) => [...q, { letter, opening, closed }]);
  if (host) return;
  host = document.createElement("div");
  host.dataset.testid = "neighbor-letters";
  document.body.append(host);
  const ready = inked();
  render(
    () => (
      <>
        <style>{css}</style>
        <Show when={ready() && queue()[0]} keyed>
          {(top) => <View letter={top.letter} opening={top.opening} close={() => {
                setQueue((q) => q.slice(1));
                top.closed();
              }} />}
        </Show>
      </>
    ),
    host,
  );
}
