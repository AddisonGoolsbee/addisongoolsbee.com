import { createSignal, For, onCleanup, onMount } from "solid-js";
import { look } from "../look";

const hat = () => (
  <svg viewBox="0 0 120 60" class="w-full h-full overflow-visible">
    <path d="M4 44 Q60 64 116 44 Q112 54 60 58 Q8 54 4 44 Z" fill="#6b3f1f" />
    <path d="M30 46 Q28 14 44 8 Q60 16 76 8 Q92 14 90 46 Q60 52 30 46 Z" fill="#8a5528" />
    <path d="M31 38 Q60 46 89 38 L89 44 Q60 50 31 44 Z" fill="#3a2414" />
  </svg>
);

const PLACE = { hat: { left: 0.2, top: -0.13, width: 0.6, height: 0.3 } } as const;

export default function Props(props: { image?: HTMLImageElement }) {
  const [box, setBox] = createSignal<DOMRect | null>(null);
  onMount(() => {
    let raf = 0;
    const tick = () => {
      setBox(props.image?.getBoundingClientRect() ?? null);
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
          {hat()}
        </div>
      )}
    </For>
  );
}
