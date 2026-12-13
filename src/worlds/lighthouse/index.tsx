import HomePill from "../../components/HomePill";
import { useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import { dissolve, leave, take } from "../../engine/handoff";
import { createLighthouse, type Lighthouse, type LighthouseStatus } from "./world";

declare global {
  interface Window {
    __lighthouse?: Lighthouse["probe"];
  }
}

const LighthouseWorld: Component = () => {
  const navigate = useNavigate();
  const arrival = take();
  const [status, setStatus] = createStore<LighthouseStatus>({ shutter: 0, lampYaw: 0, lampPitch: 0, light: "dark", solid: 0, door: 0, area: "isle", film: 0, riding: "", via: "", train: 0 });
  const [fade, setFade] = createSignal(arrival?.edge !== "comet");
  const [fadeColor, setFadeColor] = createSignal("#05070f");
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let world: Lighthouse | undefined;

  onMount(() => {
    world = createLighthouse({
      root,
      canvas,
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      onStatus: (s) => setStatus(s),
      arrival,
      onFade: (on, color) => {
        setFadeColor(color ?? "#05070f");
        setFade(on);
      },
      onHome: () => navigate("/"),
      onTravel: (route, h, snapshot) => (snapshot ? leave(navigate, route, h, canvas) : navigate(route, { state: { handoff: h } })),
    });
    if (import.meta.env.DEV) window.__lighthouse = world.probe;
    requestAnimationFrame(() => {
      setFade(false);
      dissolve();
    });
  });

  onCleanup(() => {
    if (import.meta.env.DEV) delete window.__lighthouse;
    world?.dispose();
    world = undefined;
  });

  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="lighthouse"
      data-shutter={status.shutter}
      data-lamp-yaw={status.lampYaw}
      data-lamp-pitch={status.lampPitch}
      data-light={status.light}
      data-solid={status.solid}
      data-door={status.door}
      data-area={status.area}
      data-film={status.film}
      data-riding={status.riding}
      data-via={status.via}
      data-train={status.train}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-display select-none"
      style={{ "touch-action": "none" }}
    >
      <canvas ref={canvas} data-testid="lighthouse-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <div class="absolute top-4 left-4 right-24 flex items-center gap-3 pointer-events-none">
        <HomePill scene={() => root} toward="moon" testid="lighthouse-home" />
      </div>
      <div class="absolute inset-0 pointer-events-none transition-opacity duration-700 ease-in-out" style={{ opacity: fade() ? 1 : 0, background: fadeColor() }} />
    </div>
  );
};

export default LighthouseWorld;
