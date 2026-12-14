import { createSignal, For, Match, onCleanup, onMount, Show, Switch, type JSX } from "solid-js";
import { render } from "solid-js/web";
import { borrowLook } from "../../engine/look/bind";
import { sfx } from "../../engine/sound";
import { pouchCorner } from "../../pocket/live";
import { hideMessage } from "../../utils/message";
import type { Letter } from "./ids";
import { LETTER_TEXT, type Block } from "./letters";
import css from "./letter.css?inline";

export type Opening = "arrive" | "read";
type Phase = "envelope" | "flap" | "rise" | "open" | "fold";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const SHOUTY = /^[A-Z][A-Z'’.,!?]+$/;

function words(text: string): JSX.Element[] {
  return text.split(/(\s+)/).map((w) => (SHOUTY.test(w) && w.replace(/[^A-Z]/g, "").length > 1 ? <strong class="font-extrabold">{w}</strong> : w));
}

function Body(props: { block: Block }) {
  const b = props.block;
  return (
    <Switch>
      <Match when={b.kind === "date" && b}>{(d) => <p class="text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{d().text}</p>}</Match>
      <Match when={b.kind === "title" && b}>{(d) => <h2 class="font-display font-semibold text-3xl text-center tracking-wide">{d().text}</h2>}</Match>
      <Match when={b.kind === "meta" && b}>
        {(d) => (
          <div class="nb-meta text-sm leading-snug text-muted">
            <For each={d().lines}>{(l) => <p>{l}</p>}</For>
          </div>
        )}
      </Match>
      <Match when={b.kind === "p" && b}>{(d) => <p>{words(d().text)}</p>}</Match>
      <Match when={b.kind === "list" && b}>
        {(d) => (
          <ol class="nb-list">
            <For each={d().items}>{(l) => <li>{words(l)}</li>}</For>
          </ol>
        )}
      </Match>
      <Match when={b.kind === "shout" && b}>{(d) => <p class="nb-shout font-display font-semibold text-2xl text-center">{d().text}</p>}</Match>
      <Match when={b.kind === "sign" && b}>
        {(d) => (
          <div class="nb-sign">
            <p>{d().lines[0]}</p>
            <svg viewBox="0 0 160 44" class="nb-squiggle" aria-hidden="true">
              <path d="M6 30 C 20 4, 30 40, 44 22 S 62 8, 70 26 S 92 40, 98 18 S 118 6, 126 28 C 132 38, 146 20, 154 14" />
            </svg>
            <p class="font-display font-semibold text-xl">{d().lines[1]}</p>
          </div>
        )}
      </Match>
      <Match when={b.kind === "ps" && b}>{(d) => <p class="text-sm text-muted">{d().text}</p>}</Match>
    </Switch>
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
      <g class="nb-env-ink">
        <text x="40" y="170" class="nb-env-to">{urgent ? "THE CLAPPER" : "TO THE LOUD ONE"}</text>
        <text x="40" y="190" class="nb-env-addr">Earth (the noisy bit)</text>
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
    later(620, props.close);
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
        class="nb-card paper rounded-3xl"
        classList={{ "nb-card-hidden": phase() === "envelope" || phase() === "flap", "nb-card-rise": phase() === "rise", "nb-card-open": phase() === "open", "nb-card-fold": phase() === "fold" }}
        style={fly() ? { "--fx": `${fly()!.x}px`, "--fy": `${fly()!.y}px` } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" class="pill press nb-close w-9 h-9 grid place-items-center" data-testid="neighbor-letter-close" aria-label="Fold it up" onClick={close}>
          ×
        </button>
        <div class="nb-text" classList={{ "nb-legal": props.letter === "cease" }}>
          <For each={text.blocks}>{(b) => <Body block={b} />}</For>
        </div>
        <i class="nb-crease" style={{ top: "33.3%" }} />
        <i class="nb-crease" style={{ top: "66.6%" }} />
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
  render(
    () => (
      <>
        <style>{css}</style>
        <Show when={queue()[0]} keyed>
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

