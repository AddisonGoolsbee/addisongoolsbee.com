import { useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { DESTINATIONS, type DestinationId } from "../features/space/destinations";

export const ZOOM_OUT_MS = 760;
const SHRINK = 1 / 2.8;
const SPACE = "#05070f";

export interface HomePillProps {
  scene: () => HTMLElement;
  toward: DestinationId;
  testid?: string;
}

const LOOK = "pill press px-4 py-2 text-base font-semibold 2xl:px-6 2xl:py-3 2xl:text-xl";

export default function HomePill(props: HomePillProps) {
  const navigate = useNavigate();
  const [leaving, setLeaving] = createSignal(false);
  let disc!: HTMLDivElement;
  let dusk!: HTMLDivElement;

  const zoomOut = async () => {
    const d = DESTINATIONS.find((x) => x.id === props.toward)!;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const r = Math.min(w, h) * 0.09;
    const far = Math.hypot(w, h) / 2 + 40;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await dusk.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out", fill: "forwards" }).finished;
      return;
    }
    const scene = props.scene();
    disc.style.background = `radial-gradient(circle at 50% 50%, ${d.glow} 0, ${d.core} ${r}px, transparent ${r + 1}px)`;
    scene.style.transformOrigin = "50% 50%";
    scene.animate(
      [
        { transform: "scale(1)", clipPath: `circle(${far}px at 50% 50%)` },
        { transform: "scale(1.04)", clipPath: `circle(${far}px at 50% 50%)`, offset: 0.2 },
        { transform: `scale(${SHRINK})`, clipPath: `circle(${r / SHRINK}px at 50% 50%)` },
      ],
      { duration: ZOOM_OUT_MS, easing: "cubic-bezier(.3,.75,.45,1)", fill: "forwards" },
    );
    await disc.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: ZOOM_OUT_MS, easing: "ease-in", fill: "forwards" }).finished;
  };

  const onClick = async (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (leaving()) return;
    setLeaving(true);
    await zoomOut();
    navigate("/");
  };

  return (
    <>
      <span aria-hidden="true" class={`${LOOK} invisible shrink-0`}>← Home</span>
      <Portal mount={document.body}>
        <a
          href="/"
          data-testid={props.testid}
          data-leaving={String(leaving())}
          class={`${LOOK} fixed left-3 top-3 sm:left-5 sm:top-5 z-[2400] print:hidden`}
          on:pointerdown={(e) => e.stopPropagation()}
          on:click={onClick}
        >
          ← Home
        </a>
      </Portal>
      <Show when={leaving()}>
        <Portal mount={document.body}>
          <div data-testid="home-zoom" class="fixed inset-0" style={{ background: SPACE, "z-index": -1 }} />
          <div class="pointer-events-auto fixed inset-0 z-[9000]">
            <div ref={disc} class="absolute inset-0 opacity-0" />
            <div ref={dusk} class="absolute inset-0 opacity-0" style={{ background: SPACE }} />
          </div>
        </Portal>
      </Show>
    </>
  );
}
