import { createSignal, For, onCleanup, onMount, type JSX } from "solid-js";
import { look, type PropId } from "../look";

const ART: Record<PropId, () => JSX.Element> = {
  hat: () => (
    <svg viewBox="0 0 120 60" class="w-full h-full overflow-visible">
      <path d="M4 44 Q60 64 116 44 Q112 54 60 58 Q8 54 4 44 Z" fill="#6b3f1f" />
      <path d="M30 46 Q28 14 44 8 Q60 16 76 8 Q92 14 90 46 Q60 52 30 46 Z" fill="#8a5528" />
      <path d="M31 38 Q60 46 89 38 L89 44 Q60 50 31 44 Z" fill="#3a2414" />
    </svg>
  ),
  shades: () => (
    <svg viewBox="0 0 100 24" class="w-full h-full">
      <path d="M2 4 H98 V8 H92 Q90 22 72 22 Q56 22 54 8 H46 Q44 22 28 22 Q10 22 8 8 H2 Z" fill="#111" />
      <path d="M14 9 L22 9 L16 16 Z M60 9 L68 9 L62 16 Z" fill="#fff" opacity="0.5" />
    </svg>
  ),
  brows: () => (
    <svg viewBox="0 0 100 20" class="w-full h-full">
      <path d="M4 4 L40 16 L38 19 L2 8 Z M96 4 L60 16 L62 19 L98 8 Z" fill="#3b2a1d" />
    </svg>
  ),
  cap: () => (
    <svg viewBox="0 0 120 70" class="w-full h-full overflow-visible">
      <path d="M60 4 L118 24 L60 44 L2 24 Z" fill="#1b1836" />
      <path d="M30 34 V52 Q60 66 90 52 V34 L60 44 Z" fill="#26224a" />
      <path d="M100 30 V56" stroke="#ffcf3f" stroke-width="3" />
      <circle cx="100" cy="58" r="4" fill="#ffcf3f" />
    </svg>
  ),
  sparkles: () => (
    <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
      {[
        [8, 20, 7],
        [90, 14, 6],
        [96, 60, 8],
        [4, 70, 5],
        [50, 2, 5],
      ].map(([x, y, r]) => (
        <path d={`M${x} ${y - r} L${x + r / 3} ${y - r / 3} L${x + r} ${y} L${x + r / 3} ${y + r / 3} L${x} ${y + r} L${x - r / 3} ${y + r / 3} L${x - r} ${y} L${x - r / 3} ${y - r / 3} Z`} fill="#ffcf3f" />
      ))}
    </svg>
  ),
  mustache: () => (
    <svg viewBox="0 0 100 30" class="w-full h-full">
      <path d="M50 8 Q40 0 24 6 Q8 12 2 26 Q16 18 30 20 Q44 22 50 14 Q56 22 70 20 Q84 18 98 26 Q92 12 76 6 Q60 0 50 8 Z" fill="#4a3322" />
    </svg>
  ),
  cloud: () => (
    <svg viewBox="0 0 120 80" class="w-full h-full overflow-visible">
      <path d="M24 44 Q8 44 8 32 Q8 20 24 20 Q28 4 48 6 Q62 -4 76 8 Q98 4 102 24 Q116 26 114 38 Q112 46 100 46 Z" fill="#8a93ad" />
      {[30, 50, 70, 90].map((x, i) => (
        <path d={`M${x} ${54 + (i % 2) * 6} l-3 10`} stroke="#6fa8ff" stroke-width="3" stroke-linecap="round" />
      ))}
    </svg>
  ),
};

const PLACE: Record<PropId, { left: number; top: number; width: number; height: number }> = {
  hat: { left: 0.2, top: -0.13, width: 0.6, height: 0.3 },
  cap: { left: 0.24, top: -0.1, width: 0.52, height: 0.3 },
  cloud: { left: 0.26, top: -0.3, width: 0.48, height: 0.32 },
  brows: { left: 0.37, top: 0.27, width: 0.24, height: 0.05 },
  shades: { left: 0.35, top: 0.31, width: 0.28, height: 0.07 },
  mustache: { left: 0.415, top: 0.425, width: 0.15, height: 0.05 },
  sparkles: { left: 0.05, top: 0.02, width: 0.9, height: 0.7 },
};

export default function Props(props: { image?: HTMLImageElement }) {
  const [box, setBox] = createSignal<DOMRect | null>(null);
  onMount(() => {
    let raf = 0;
    const tick = () => {
      setBox(look().props.length ? (props.image?.getBoundingClientRect() ?? null) : null);
      raf = requestAnimationFrame(tick);
    };
    tick();
    onCleanup(() => cancelAnimationFrame(raf));
  });
  const flip = () => look().filters.includes("mirror");
  return (
    <For each={look().props}>
      {(id) => (
        <div
          data-testid={`prop-${id}`}
          aria-hidden="true"
          class="fixed z-[520] pointer-events-none print:hidden"
          style={(() => {
            const b = box();
            const p = PLACE[id];
            if (!b) return { display: "none" };
            const left = flip() ? 1 - p.left - p.width : p.left;
            return { left: `${b.left + left * b.width}px`, top: `${b.top + p.top * b.height}px`, width: `${p.width * b.width}px`, height: `${p.height * b.height}px` };
          })()}
        >
          {ART[id]()}
        </div>
      )}
    </For>
  );
}
