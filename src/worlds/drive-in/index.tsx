import { A, useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import { dissolve, leave, take } from "../../engine/handoff";
import { createDriveIn, type DriveIn, type DriveInStatus } from "./world";

declare global {
  interface Window {
    __drivein?: DriveIn["probe"];
  }
}

const MUTE_KEY = "drive-in:muted";

const DriveInWorld: Component = () => {
  const navigate = useNavigate();
  const arrival = take();
  const [status, setStatus] = createStore<DriveInStatus>({ delay: 4, tau: 0, film: "empty", plugged: 0, vents: "0,0", lift: 0, area: "lot", riding: 0, via: "" });
  const [fade, setFade] = createSignal(arrival?.edge !== "comet");
  const [muted, setMuted] = createSignal(localStorage.getItem(MUTE_KEY) === "1");
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let world: DriveIn | undefined;

  onMount(() => {
    world = createDriveIn({
      root,
      canvas,
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      onStatus: (s) => setStatus(s),
      arrival,
      onFade: setFade,
      onHome: () => navigate("/"),
      onTravel: (route, h) => leave(navigate, route, h, canvas),
    });
    world.setMuted(muted());
    if (import.meta.env.DEV) window.__drivein = world.probe;
    requestAnimationFrame(() => {
      setFade(false);
      dissolve();
    });
  });

  onCleanup(() => {
    if (import.meta.env.DEV) delete window.__drivein;
    world?.dispose();
    world = undefined;
  });

  const toggle = () => {
    const next = !muted();
    setMuted(next);
    localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    world?.setMuted(next);
  };
  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="drive-in"
      data-delay={status.delay}
      data-tau={status.tau}
      data-film={status.film}
      data-plugged={status.plugged}
      data-vents={status.vents}
      data-lift={status.lift}
      data-area={status.area}
      data-riding={status.riding}
      data-via={status.via}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-display select-none"
      style={{ "touch-action": "none" }}
    >
      <canvas ref={canvas} data-testid="drive-in-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <div class="absolute top-4 left-4 right-24 flex items-center gap-3 pointer-events-none">
        <A href="/" data-testid="drive-in-home" class="press pointer-events-auto rounded-full bg-moonlit-hi text-ink px-4 py-2 text-base font-semibold" on:pointerdown={stop}>
          ← Home
        </A>
        <button
          type="button"
          data-testid="drive-in-mute"
          aria-pressed={muted()}
          class="press pointer-events-auto rounded-full bg-night/80 text-starlight px-4 py-2 text-base font-semibold ring-1 ring-starlight/20"
          on:pointerdown={stop}
          onClick={toggle}
        >
          {muted() ? "Sound off" : "Sound on"}
        </button>
      </div>
      <div class="absolute inset-0 pointer-events-none bg-space transition-opacity duration-700 ease-in-out" style={{ opacity: fade() ? 1 : 0 }} />
    </div>
  );
};

export default DriveInWorld;
