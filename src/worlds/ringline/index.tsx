import HomePill from "../../components/HomePill";
import { useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import { dissolve, take } from "../../engine/handoff";
import { createRingline, type Ringline, type RinglineStatus } from "./world";

declare global {
  interface Window {
    __ringline?: Ringline["probe"];
  }
}

const RinglineWorld: Component = () => {
  const navigate = useNavigate();
  const arrival = take();
  const [status, setStatus] = createStore<RinglineStatus>({ tank: 0, throttle: 0, speed: 0, angle: 0, on: 0, cab: 0, tip: 0, dials: "", lid: 0, area: "", turn: 0, leaving: 0, riding: 0, via: "" });
  const [fade, setFade] = createSignal(true);
  const [fadeColor, setFadeColor] = createSignal("#05070f");
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let world: Ringline | undefined;

  onMount(() => {
    world = createRingline({
      root,
      canvas,
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      onStatus: (s) => setStatus(s),
      arrival,
      onFade: (on, color) => {
        setFadeColor(color ?? "#05070f");
        setFade(on);
      },
      onTravel: (path, h) => navigate(path, h ? { state: { handoff: h } } : undefined),
    });
    if (import.meta.env.DEV) window.__ringline = world.probe;
    requestAnimationFrame(() => {
      setFade(false);
      dissolve();
    });
  });

  onCleanup(() => {
    if (import.meta.env.DEV) delete window.__ringline;
    world?.dispose();
    world = undefined;
  });

  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="ringline"
      data-tank={status.tank}
      data-throttle={status.throttle}
      data-speed={status.speed}
      data-angle={status.angle}
      data-on={status.on}
      data-cab={status.cab}
      data-tip={status.tip}
      data-dials={status.dials}
      data-lid={status.lid}
      data-area={status.area}
      data-turn={status.turn}
      data-leaving={status.leaving}
      data-riding={status.riding}
      data-via={status.via}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-display select-none"
      style={{ "touch-action": "none" }}
    >
      <canvas ref={canvas} data-testid="ringline-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <div class="absolute top-4 left-4 right-24 flex items-center gap-3 pointer-events-none">
        <HomePill scene={() => root} toward="moon" testid="ringline-home" />
      </div>
      <div class="absolute inset-0 pointer-events-none transition-opacity duration-700 ease-in-out" style={{ opacity: fade() ? 1 : 0, background: fadeColor() }} />
    </div>
  );
};

export default RinglineWorld;
