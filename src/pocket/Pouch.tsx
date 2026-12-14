import { createEffect, createSignal, on, onCleanup, Show } from "solid-js";
import { createShaker, rubber, settled, stepSpring, type Spring } from "./shake";
import { nudged, pulse, reducedMotion, setPouchEl } from "./live";
import { looking } from "../engine/look/bind";
import { ramps } from "../palette";

const teal = ramps.teal;
const FACETS: [string, string][] = [
  ["23,20 32,21 33,37", teal[3]],
  ["32,21 41,20 33,37", teal[5]],
  ["23,20 33,37 10,37", teal[4]],
  ["41,20 54,37 33,37", teal[7]],
  ["10,37 33,37 16,51", teal[6]],
  ["33,37 32,57 16,51", teal[8]],
  ["33,37 54,37 48,51", teal[8]],
  ["33,37 48,51 32,57", teal[9]],
  ["19,11 26,14 23,20", teal[0]],
  ["26,14 32,9 32,18", teal[1]],
  ["32,9 38,14 32,18", teal[3]],
  ["38,14 45,11 41,20", teal[5]],
  ["26,14 32,18 23,20", teal[2]],
  ["38,14 41,20 32,18", teal[4]],
];
const OUTLINE = "19,11 26,14 32,9 38,14 45,11 41,20 54,37 48,51 32,57 16,51 10,37 23,20";

export interface PouchProps {
  golden: boolean;
  open: boolean;
  fresh: boolean;
  label: string;
  onToggle: () => void;
  onShake: () => void;
}

export default function Pouch(props: PouchProps) {
  const [pose, setPose] = createSignal({ x: 0, y: 0, r: 0, sx: 1, sy: 1 });
  const [dragging, setDragging] = createSignal(false);
  const [jiggle, setJiggle] = createSignal(0);
  const sx: Spring = { x: 0, v: 0 };
  const sy: Spring = { x: 0, v: 0 };
  const sr: Spring = { x: 0, v: 0 };
  let start: { x: number; y: number; t: number } | undefined;
  let moved = false;
  let shaker = createShaker();
  let frame = 0;
  let last = 0;
  let keys: { key: string; t: number }[] = [];

  const draw = () => {
    const squash = 1 + Math.min(Math.abs(sr.v) / 900, 0.12);
    setPose({ x: sx.x, y: sy.x, r: sr.x, sx: squash, sy: 2 - squash });
  };

  const relax = (t: number) => {
    const dt = Math.min((t - last) / 1000, 1 / 30);
    last = t;
    for (const [s, target] of [[sx, 0], [sy, 0], [sr, 0]] as const) stepSpring(s, target, dt);
    draw();
    if ([sx, sy, sr].every((s) => settled(s, 0))) {
      sx.x = sy.x = sr.x = sx.v = sy.v = sr.v = 0;
      draw();
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(relax);
  };

  const release = () => {
    cancelAnimationFrame(frame);
    if (reducedMotion()) {
      sx.x = sy.x = sr.x = 0;
      draw();
      return;
    }
    last = performance.now();
    frame = requestAnimationFrame(relax);
  };

  const shook = () => {
    setJiggle((j) => j + 1);
    props.onShake();
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cancelAnimationFrame(frame);
    start = { x: e.clientX, y: e.clientY, t: performance.now() };
    moved = false;
    shaker = createShaker();
    shaker.feed(e.timeStamp, e.clientX, e.clientY);
    setDragging(true);
  };

  const move = (e: PointerEvent) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 6) moved = true;
    if (!moved) return;
    const prev = sx.x;
    sx.x = rubber(dx);
    sy.x = rubber(dy);
    sr.v = (sx.x - prev) * 40;
    sr.x = Math.max(-28, Math.min(28, sr.x * 0.7 + (sx.x - prev) * 2.2));
    draw();
    if (shaker.feed(e.timeStamp, e.clientX, e.clientY)) shook();
  };

  const up = (e: PointerEvent) => {
    if (!start) return;
    const tap = !moved && performance.now() - start.t < 600;
    start = undefined;
    setDragging(false);
    sx.v = sy.v = 0;
    release();
    if (tap && e.type === "pointerup") props.onToggle();
    if (looking()) (e.currentTarget as HTMLElement).blur();
  };

  const key = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const t = performance.now();
    keys = [...keys.filter((k) => t - k.t < 1400), { key: e.key, t }];
    sr.v += e.key === "ArrowLeft" ? -320 : 320;
    sx.v += e.key === "ArrowLeft" ? -260 : 260;
    release();
    const flips = keys.filter((k, i) => i > 0 && k.key !== keys[i - 1].key).length;
    if (flips >= 5) {
      keys = [];
      shook();
    }
  };

  createEffect(
    on(
      nudged,
      (n) => {
        if (!n || reducedMotion()) return;
        sy.v -= 420;
        sr.v += 260;
        release();
      },
      { defer: true },
    ),
  );

  onCleanup(() => cancelAnimationFrame(frame));

  return (
    <button
      ref={setPouchEl}
      type="button"
      class="pk-pouch"
      classList={{ "pk-drag": dragging(), "pk-open": props.open, "pk-gold": props.golden }}
      data-testid="pocket-pouch"
      aria-label={props.label}
      aria-expanded={props.open}
      on:pointerdown={down}
      on:pointermove={move}
      on:pointerup={up}
      on:pointercancel={up}
      on:keydown={key}
      on:click={(e) => {
        if (e.detail === 0) props.onToggle();
      }}
      style={{
        transform: `translate(${pose().x}px, ${pose().y}px) rotate(${pose().r}deg) scale(${pose().sx}, ${pose().sy})`,
      }}
    >
      <span class="pk-bob">
        <span class="pk-wobble" data-jiggle={jiggle() + pulse() ? (jiggle() + pulse()) % 2 : undefined}>
          <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
            {FACETS.map(([points, fill]) => (
              <polygon points={points} fill={fill} stroke={fill} stroke-width="0.6" stroke-linejoin="round" />
            ))}
            <polygon class="pk-edge" points={OUTLINE} />
            <polygon class="pk-cord" points="22,18.5 32,20 42,18.5 42,22.5 32,24 22,22.5" />
            <polyline class="pk-string" points="40,22 45,29 47,34" fill="none" stroke-width="1.4" stroke-linecap="round" />
            <polygon class="pk-cord" points="47,32 49.4,35 47,38 44.6,35" />
            <polygon class="pk-star" points="37,38 38.3,41.2 41.6,42 38.3,42.8 37,46 35.7,42.8 32.4,42 35.7,41.2" />
            <Show when={props.golden}>
              <polyline class="pk-stitch" points="14,40 18,48 26,53 34,54.5 44,51" fill="none" />
            </Show>
          </svg>
        </span>
      </span>
      <Show when={props.golden}>
        <span class="pk-orbit" aria-hidden="true">
          <span />
        </span>
      </Show>
      <Show when={props.fresh}>
        <span class="pk-dot" aria-hidden="true" />
      </Show>
    </button>
  );
}
