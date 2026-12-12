import { createSignal, Show } from "solid-js";
import { pocket } from "../../pocket";
import { his } from "../his";
import { showMoves } from "../look";

pocket.register({ unlocks: [{ id: "hot-soup", name: "Hot Soup", blurb: "You spilled it on him. On purpose.", model: { shape: "disc", color: "#e8a23c", accent: "#fff5dc" } }] });

export const over = (p: { x: number; y: number }, r: { left: number; top: number; right: number; bottom: number }) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;

export default function Soup(props: { image?: HTMLImageElement }) {
  const src = his("soup");
  const [at, setAt] = createSignal<{ x: number; y: number } | null>(null);
  const drop = (e: PointerEvent) => {
    const r = props.image?.getBoundingClientRect();
    setAt(null);
    if (!r || !over({ x: e.clientX, y: e.clientY }, r)) return;
    pocket.unlock("hot-soup");
    showMoves([{ channel: "persona", id: "soup", data: { portrait: src! } }]);
  };
  return (
    <Show when={src}>
      <svg
        data-testid="soup"
        viewBox="0 0 64 40"
        class="fixed z-[650] w-14 cursor-grab touch-none select-none print:hidden"
        style={at() ? { left: `${at()!.x - 28}px`, top: `${at()!.y - 18}px` } : { right: "4vw", bottom: "2vh" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setAt({ x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => at() && setAt({ x: e.clientX, y: e.clientY })}
        onPointerUp={drop}
      >
        <ellipse cx="32" cy="12" rx="28" ry="7" fill="#e8a23c" />
        <path d="M4 12 Q8 38 32 38 Q56 38 60 12 Z" fill="#f3f2ee" />
        <path d="M22 4 q3 -4 0 -8 M32 4 q3 -4 0 -8 M42 4 q3 -4 0 -8" stroke="#fff" stroke-width="1.5" fill="none" opacity="0.7" />
      </svg>
    </Show>
  );
}
