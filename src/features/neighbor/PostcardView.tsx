import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { render } from "solid-js/web";
import { borrowLook } from "../../engine/look/bind";
import { sfx } from "../../engine/sound";
import { palette, type PaletteName } from "../../palette";
import { pouchCorner } from "../../pocket/live";
import { hideMessage } from "../../utils/message";
import { FoldCorner } from "./FoldCorner";
import { inked } from "./ink";
import type { Opening } from "./LetterView";
import { HUSH, planetFacets, POSTCARD_TEXT, ringBand } from "./postcard";
import css from "./letter.css?inline";

type Phase = "drop" | "front" | "back" | "fold";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ink = (c: string) => (c in palette ? palette[c as PaletteName] : c);
const path = (pts: [number, number][]) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L")} Z`;

function lerp(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(ink(a).slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(ink(b).slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(",")})`;
}

const STARS = Array.from({ length: 46 }, (_, i) => {
  const s = Math.sin(i * 91.7) * 4375.5;
  const t = Math.sin(i * 37.3 + 4) * 9173.1;
  return { x: (s - Math.floor(s)) * 360, y: (t - Math.floor(t)) * 240, r: 0.6 + ((i * 7) % 5) * 0.25 };
});

export function Picture() {
  const cx = 168;
  const cy = 128;
  const r = 66;
  const ring = { inner: 86, outer: 116, squash: 0.26, angle: -0.32 };
  const facets = planetFacets(cx, cy, r);
  const dome = { x: cx - Math.sin(0.32) * r * 0.86, y: cy - Math.cos(0.32) * r * 0.86 };
  return (
    <svg viewBox="0 0 360 240" class="nb-pc-art" aria-hidden="true">
      <rect width="360" height="240" fill={ink(HUSH.sky)} />
      <For each={STARS}>{(s) => <circle cx={s.x} cy={s.y} r={s.r} fill={ink("starlight")} opacity={0.4 + (s.r - 0.6) * 0.6} />}</For>
      <For each={ringBand(cx, cy, ring.inner, ring.outer, ring.squash, ring.angle, "back")}>{(q, i) => <path d={path(q)} fill={i() % 3 === 1 ? ink(HUSH["ring-lo"]) : ink(HUSH.ring)} opacity="0.7" />}</For>
      <For each={facets}>{(f) => <path d={path(f.points)} fill={lerp(HUSH["ground-lo"] as string, HUSH["ground-hi"] as string, 0.15 + f.shade * 0.85)} stroke={lerp(HUSH["ground-lo"] as string, HUSH["ground-hi"] as string, 0.15 + f.shade * 0.85)} stroke-width="0.6" stroke-linejoin="round" />}</For>
      <g transform={`translate(${dome.x} ${dome.y}) rotate(-18)`}>
        <path d="M-7 1 A7 7 0 0 1 7 1 Z" fill={ink("moonlit-hi")} />
        <rect x="8" y="-3.5" width="5" height="4.5" fill={ink("gold-lo")} />
      </g>
      <For each={ringBand(cx, cy, ring.inner, ring.outer, ring.squash, ring.angle, "front")}>{(q, i) => <path d={path(q)} fill={i() % 3 === 1 ? ink(HUSH["ring-lo"]) : ink(HUSH.ring)} />}</For>
      <circle cx="296" cy="52" r="15" fill={ink(HUSH.moon)} />
      <circle cx="290" cy="47" r="4" fill={ink("moonlit-lo")} />
      <circle cx="58" cy="196" r="8" fill={ink(HUSH.moonlet)} />
    </svg>
  );
}

function View(props: { opening: Opening; close: () => void }) {
  const still = calm();
  const [phase, setPhase] = createSignal<Phase>(still || props.opening === "read" ? "front" : "drop");
  const [fly, setFly] = createSignal<{ x: number; y: number } | null>(null);
  const [turning, setTurning] = createSignal(false);
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let card!: HTMLDivElement;
  let closing = false;

  const close = () => {
    if (closing || phase() === "drop") return;
    closing = true;
    sfx("panel.close");
    if (still) return props.close();
    const corner = pouchCorner();
    const r = card.getBoundingClientRect();
    if (props.opening === "arrive" && corner) setFly({ x: corner.left + corner.width / 2 - (r.left + r.width / 2), y: corner.top + corner.height / 2 - (r.top + r.height / 2) });
    setPhase("fold");
    later(620, props.close);
  };
  const flip = () => {
    if (phase() !== "front" && phase() !== "back") return;
    sfx("panel.open");
    setPhase(phase() === "front" ? "back" : "front");
    if (still) return;
    setTurning(true);
    later(700, () => setTurning(false));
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
    if (phase() === "drop") {
      sfx("pocket.find");
      later(700, () => {
        setPhase("front");
        hideMessage();
      });
    } else hideMessage();
    later(props.opening === "arrive" ? 2300 : 1100, () => phase() === "front" && flip());
    requestAnimationFrame(() => card.focus({ preventScroll: true }));
  });
  onCleanup(() => timers.forEach(clearTimeout));

  return (
    <div class="nb-host" data-testid="neighbor-postcard" data-phase={phase()} data-side={phase() === "back" ? "back" : "front"} data-opening={props.opening}>
      <div class="nb-dim" classList={{ "nb-dim-on": phase() !== "fold" }} onClick={close} />
      <div
        ref={card}
        tabindex="-1"
        role="dialog"
        aria-label={POSTCARD_TEXT.name}
        class="nb-pc"
        classList={{ "nb-pc-drop": phase() === "drop", "nb-pc-fold": phase() === "fold", "nb-pc-flipped": phase() === "back" }}
        style={fly() ? { "--fx": `${fly()!.x}px`, "--fy": `${fly()!.y}px` } : undefined}
        onClick={(e) => {
          e.stopPropagation();
          flip();
        }}
      >
        <div class="nb-pc-turn">
          <div class="nb-pc-face nb-pc-front" data-testid="neighbor-postcard-front">
            <Picture />
          </div>
          <div class="nb-pc-face nb-pc-back" data-testid="neighbor-postcard-back">
            <div class="nb-pc-words">
              <p class="nb-pc-message">{POSTCARD_TEXT.message}</p>
              <p class="nb-pc-door">{POSTCARD_TEXT.door}</p>
            </div>
            <i class="nb-pc-rule" />
            <div class="nb-pc-addr">
              <div class="nb-pc-post">
                <div class="nb-pc-stamp">
                  <span class="nb-pc-stamp-dot" />
                  <span>{POSTCARD_TEXT.stamp}</span>
                </div>
                <svg class="nb-pc-mark" viewBox="0 0 120 60" aria-hidden="true">
                  <path d="M4 16 q8 -5 16 0 t16 0 t16 0 M4 30 q8 -5 16 0 t16 0 t16 0 M4 44 q8 -5 16 0 t16 0 t16 0" />
                  <circle cx="86" cy="30" r="22" />
                  <circle cx="86" cy="30" r="16" />
                </svg>
              </div>
              <p>THE CLAPPER</p>
              <p>Earth (the noisy bit)</p>
            </div>
          </div>
        </div>
        <Show when={phase() === "front" || phase() === "back"}>
          <div class="nb-pc-corner" classList={{ "nb-pc-corner-hide": turning() }}>
            <FoldCorner testid="neighbor-postcard-close" label="Put it away" word="away" onFold={close} />
          </div>
        </Show>
      </div>
    </div>
  );
}

let host: HTMLDivElement | null = null;
let dispose: (() => void) | null = null;

export function showPostcard(opening: Opening, closed: () => void) {
  if (host) return closed();
  host = document.createElement("div");
  host.dataset.testid = "neighbor-postcards";
  document.body.append(host);
  const ready = inked();
  dispose = render(
    () => (
      <>
        <style>{css}</style>
        <Show when={ready()}>
          <View
            opening={opening}
            close={() => {
              dispose?.();
              host?.remove();
              host = null;
              dispose = null;
              closed();
            }}
          />
        </Show>
      </>
    ),
    host,
  );
}
