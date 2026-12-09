import { A } from "@solidjs/router";
import { createSignal, onCleanup, onMount, type Component } from "solid-js";
import type { Area } from "./layout";
import { createStation, type Station } from "./world";

declare global {
  interface Window {
    __station?: Station["test"];
  }
}

const StationWorld: Component = () => {
  const [ready, setReady] = createSignal(false);
  const [area, setArea] = createSignal<Area>("airlock");
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    const station = createStation({
      root,
      canvas,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      hud: { ready: () => setReady(true), area: setArea },
    });
    if (import.meta.env.DEV) window.__station = station.test;
    onCleanup(() => {
      if (import.meta.env.DEV) delete window.__station;
      station.destroy();
    });
  });

  return (
    <div
      ref={root}
      data-testid="station"
      data-ready={ready() ? "1" : "0"}
      data-area={area()}
      class="fixed inset-0 overflow-hidden bg-space select-none font-display text-starlight"
      style={{ "touch-action": "none" }}
    >
      <canvas ref={canvas} data-testid="station-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <A href="/" data-testid="station-home" class="press absolute top-4 left-4 z-10 rounded-full bg-moonlit-hi px-4 py-2 text-ink font-semibold text-base">
        ← Home
      </A>
    </div>
  );
};

export default StationWorld;
