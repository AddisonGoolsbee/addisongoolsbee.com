import { For, createMemo, createSignal, onCleanup, onMount, type Component } from "solid-js";
import { formatDay, formatMonth } from "./data";
import type { Timeline } from "./timeline";

const BINS = 140;
const MONTH = 30.44 * 86400;

const Scrubber: Component<{
  timeline: Timeline;
  times: number[];
  u: number;
  playing: boolean;
  sound: boolean;
  onSeek: (u: number) => void;
  onToggle: () => void;
  onSound: () => void;
}> = (props) => {
  let track!: HTMLDivElement;
  const [trackWidth, setTrackWidth] = createSignal(600);
  onMount(() => {
    const ro = new ResizeObserver(() => setTrackWidth(track.clientWidth));
    ro.observe(track);
    onCleanup(() => ro.disconnect());
  });
  const tl = () => props.timeline;
  const yearTicks = createMemo(() => {
    let last = -Infinity;
    return tl().years.map((y) => {
      const x = tl().warp(y.u);
      const labelled = (x - last) * trackWidth() > 30;
      if (labelled) last = x;
      return { ...y, x, labelled };
    });
  });
  const span = () => tl().end - tl().start;

  const area = createMemo(() => {
    const bins = new Array<number>(BINS).fill(0);
    for (const u of props.times) bins[Math.min(BINS - 1, Math.floor(tl().warp(u) * BINS))]++;
    const smooth = bins.map((_, i) => (bins[Math.max(0, i - 1)] + 2 * bins[i] + bins[Math.min(BINS - 1, i + 1)]) / 4);
    const max = Math.max(...smooth);
    const pts = smooth.map((v, i) => `${((i + 0.5) / BINS) * 1000},${40 - Math.sqrt(v / max) * 36}`);
    return `M0,40 L${pts.join(" L")} L1000,40 Z`;
  });

  const p = () => tl().warp(props.u);
  const label = () => (props.u >= 1 ? `Up to ${formatDay(tl().end)}` : formatMonth(tl().toTime(props.u)));
  const count = createMemo(() => {
    let lo = 0;
    let hi = props.times.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (props.times[mid] <= props.u) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  });

  const seekAt = (clientX: number) => {
    const rect = track.getBoundingClientRect();
    props.onSeek(tl().unwarp((clientX - rect.left) / rect.width));
  };

  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: MONTH, ArrowUp: MONTH, ArrowLeft: -MONTH, ArrowDown: -MONTH, PageUp: 12 * MONTH, PageDown: -12 * MONTH }[e.key];
    if (step) props.onSeek(props.u + step / span());
    else if (e.key === "Home") props.onSeek(0);
    else if (e.key === "End") props.onSeek(1);
    else return;
    e.preventDefault();
  };

  return (
    <div data-testid="scrubber" class="pj-glass rounded-[1.6rem] flex items-center gap-3 sm:gap-4 pl-2.5 pr-4 sm:pr-6 py-2.5 w-full">
      <button
        type="button"
        data-testid="play"
        aria-label={props.playing ? "Pause history" : "Replay history"}
        class="press press-gold shrink-0 w-12 h-12 rounded-full grid place-items-center text-ink"
        onClick={() => props.onToggle()}
      >
        <svg viewBox="0 0 24 24" class="w-5 h-5" aria-hidden="true">
          {props.playing ? (
            <path d="M7 5h3.2v14H7zM13.8 5H17v14h-3.2z" fill="currentColor" />
          ) : (
            <path d="M8 4.8v14.4a1 1 0 0 0 1.5.86l11.2-7.2a1 1 0 0 0 0-1.72L9.5 3.94A1 1 0 0 0 8 4.8Z" fill="currentColor" />
          )}
        </svg>
      </button>
      <div class="flex-1 min-w-0">
        <div class="flex items-baseline gap-2 font-display text-starlight leading-none mb-1.5">
          <span data-testid="scrubber-date" class="text-lg font-medium">{label()}</span>
          <button
            type="button"
            data-testid="sound"
            aria-label="Chimes"
            aria-pressed={props.sound}
            title={props.sound ? "Chimes on" : "Chimes off"}
            class={`self-center w-7 h-7 -my-1 rounded-full grid place-items-center transition-[transform,color,background-color] duration-300 ease-spring hover:scale-110 active:scale-90 ${
              props.sound ? "text-gold bg-gold/15" : "text-starlight/45 hover:text-starlight"
            }`}
            onClick={() => props.onSound()}
          >
            <svg viewBox="0 0 20 20" class="w-4 h-4" aria-hidden="true">
              <path d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z" fill="currentColor" />
              {props.sound ? (
                <path d="M13.5 7a4 4 0 0 1 0 6M15.5 4.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              ) : (
                <path d="m13.5 7.5 4 5m0-5-4 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              )}
            </svg>
          </button>
          <span class="flex-1" />
          <span class="text-xs font-semibold text-starlight/60">
            <span data-testid="scrubber-count">{count().toLocaleString("en-US")}</span> commits
          </span>
        </div>
        <div
          ref={track}
          role="slider"
          tabindex="0"
          aria-label="History timeline"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(props.u * 100)}
          aria-valuetext={label()}
          class="relative h-10 cursor-pointer touch-none rounded-lg"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            seekAt(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) seekAt(e.clientX);
          }}
          onKeyDown={onKey}
        >
          <svg viewBox="0 0 1000 40" preserveAspectRatio="none" class="absolute inset-0 w-full h-full" aria-hidden="true">
            <defs>
              <clipPath id="pj-lit">
                <rect x="0" y="0" width={p() * 1000} height="40" />
              </clipPath>
            </defs>
            <path d={area()} fill="rgba(232,237,255,.13)" />
            <path d={area()} fill="#4fd8c8" clip-path="url(#pj-lit)" opacity=".85" />
          </svg>
          <For each={yearTicks()}>
            {(y) => (
              <span class="absolute bottom-0 h-full border-l border-starlight/15" style={{ left: `${y.x * 100}%` }} aria-hidden="true">
                {y.labelled && <span class="absolute -bottom-[15px] left-1 text-[10px] font-bold text-starlight/45">{y.year}</span>}
              </span>
            )}
          </For>
          <span
            class="absolute top-[-4px] bottom-[-4px] w-[3px] -ml-[1.5px] rounded-full bg-gold shadow-[0_0_12px_2px_rgba(255,207,63,.55)]"
            style={{ left: `${p() * 100}%` }}
            aria-hidden="true"
          />
        </div>
        <div class="h-3" />
      </div>
    </div>
  );
};

export default Scrubber;
