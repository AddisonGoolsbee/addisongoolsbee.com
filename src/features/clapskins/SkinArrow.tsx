import { createSignal, onCleanup } from "solid-js";
import { pickedSkin, pickSkin, skinAfter, skinName, SKINS, skinsFresh, type SkinId } from "./choice";
import { playClap } from "./sound";

const NAME_MS = 1600;

export default function SkinArrow(props: { from: () => HTMLElement | undefined; throwAt: (skin: SkinId, x: number, y: number, amount: number) => void }) {
  const [named, setNamed] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  const place = () => SKINS.findIndex((s) => s.id === pickedSkin()) + 1;

  const go = (by: number) => {
    const id = skinAfter(pickedSkin(), by);
    pickSkin(id);
    playClap(id, 0.7);
    const el = props.from();
    if (el) {
      const r = el.getBoundingClientRect();
      props.throwAt(id, r.left + r.width / 2, r.top + r.height / 2, 0.45);
    }
    setNamed(true);
    clearTimeout(timer);
    timer = setTimeout(() => setNamed(false), NAME_MS);
  };

  return (
    <div class="absolute left-full top-1/2 -translate-y-1/2 ml-2">
      <button
        type="button"
        data-testid="clap-skin-next"
        data-skin={pickedSkin()}
        data-sfx="off"
        aria-label={`Next clap skin, now ${skinName(pickedSkin())}, ${place()} of ${SKINS.length}`}
        class="press grid place-items-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-moonlit-lo"
        classList={{ "animate-pop-in": skinsFresh() }}
        style={{ "touch-action": "manipulation" }}
        onClick={() => go(1)}
        onKeyDown={(e) => {
          const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!by) return;
          e.preventDefault();
          go(by);
        }}
      >
        <svg viewBox="-10 -10 20 20" class="w-4 h-4 sm:w-[18px] sm:h-[18px] overflow-visible" aria-hidden="true">
          <polygon points="-4,-8 6,0 -4,8 -6,5.5 0.5,0 -6,-5.5" fill="var(--c-gold)" stroke="var(--c-ink)" stroke-width="2.2" stroke-linejoin="round" />
          <polygon points="-4,-8 6,0 0.5,0 -6,-5.5" fill="var(--c-gold-hi)" />
        </svg>
      </button>
      <p
        data-testid="clap-skin-name"
        role="status"
        class="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-moonlit transition-[opacity,transform] duration-300 ease-spring"
        classList={{ "opacity-0 translate-y-1": !named() }}
      >
        {skinName(pickedSkin())} <span class="tabular-nums text-moonlit/60">{place()}/{SKINS.length}</span>
      </p>
    </div>
  );
}
