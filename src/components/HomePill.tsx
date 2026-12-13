import { useNavigate } from "@solidjs/router";
import { createSignal, Show, type JSX } from "solid-js";
import { Portal } from "solid-js/web";
import type { DestinationId } from "../features/space/destinations";
import { arriveFromPoint } from "../features/space/arrive";
import { palette } from "../palette";

export const ZOOM_OUT_MS = 760;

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
  let dusk!: HTMLDivElement;

  const zoomOut = async () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await dusk.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out", fill: "forwards" }).finished;
      return;
    }
    const scene = props.scene();
    const far = Math.hypot(window.innerWidth, window.innerHeight) / 2 + 40;
    scene.style.transformOrigin = "50% 50%";
    await scene.animate(
      [
        { transform: "scale(1)", clipPath: `circle(${far}px at 50% 50%)` },
        { transform: "scale(1.04)", clipPath: `circle(${far}px at 50% 50%)`, offset: 0.2 },
        { transform: "scale(0.02)", clipPath: "circle(0px at 50% 50%)" },
      ],
      { duration: ZOOM_OUT_MS, easing: "cubic-bezier(.55,0,.75,.4)", fill: "forwards" },
    ).finished;
    arriveFromPoint();
  };

  const onClick = async (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (leaving()) return;
    setLeaving(true);
    void import("../pages/Home");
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
          <div data-testid="home-zoom" class="fixed inset-0" style={{ background: palette.space, "z-index": -1 }} />
          <div class="pointer-events-auto fixed inset-0 z-[9000]">
            <div ref={dusk} class="absolute inset-0 opacity-0" style={{ background: palette.space }} />
          </div>
        </Portal>
      </Show>
    </>
  );
}
