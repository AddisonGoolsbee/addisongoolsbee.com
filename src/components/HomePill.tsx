import { useNavigate } from "@solidjs/router";
import { createSignal, Show, type JSX } from "solid-js";
import { Portal } from "solid-js/web";
import { DESTINATIONS, type DestinationId } from "../features/space/destinations";

export const ZOOM_OUT_MS = 760;
const SHRINK = 1 / 2.8;
const SPACE = "#05070f";

export interface HomePillProps {
  scene: () => HTMLElement;
  toward: DestinationId;
  class?: string;
  testid?: string;
  children: JSX.Element;
}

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
      <a href="/" data-testid={props.testid} data-leaving={String(leaving())} class={props.class} on:pointerdown={(e) => e.stopPropagation()} on:click={onClick}>
        {props.children}
      </a>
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
