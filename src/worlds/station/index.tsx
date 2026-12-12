import { useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { HEADLAMP } from "../ringline/routes";
import { setJugMuted } from "../../engine/props/jug";
import { clearProgress } from "./save";
import { loadMuted, StationSound, storeMuted } from "./sound";
import { createStation, type HudState, type Station } from "./world";

declare global {
  interface Window {
    __station?: Station["test"];
  }
}

const StationWorld: Component = () => {
  const navigate = useNavigate();
  const arrival = take();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [touch, setTouch] = createSignal(window.matchMedia("(pointer: coarse)").matches);
  const [ready, setReady] = createSignal(false);
  const [intro, setIntro] = createSignal(false);
  const [muted, setMuted] = createSignal(loadMuted());
  const [fade, setFade] = createSignal(arrival?.edge === "headlamp" ? { color: HEADLAMP.color, opacity: 1, ms: 0 } : { color: "#05070f", opacity: reducedMotion || arrival ? 0 : 1, ms: 0 });
  const [hud, setHud] = createStore<HudState>({
    mode: "intro",
    area: "airlock",
    hover: "",
    held: null,
    airlock: "vacuum",
    pressure: "0.00",
    floor: "-y",
    power: "0/3",
    grounded: false,
    zeroG: false,
    walked: 0,
    crouched: false,
    paused: false,
    frame: 0,
  });
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let station: Station | undefined;
  const sound = new StationSound(muted());
  setJugMuted(muted());
  const timers: number[] = [];

  onMount(() => {
    station = createStation({
      root,
      canvas,
      reducedMotion,
      sound,
      arrival,
      leave: (route, handoff) => leave(navigate, route, handoff, canvas),
      shown: dissolve,
      hud: {
        ready: () => setReady(true),
        state: (patch) => setHud(patch),
        intro: (on) => setIntro(on),
      },
    });
    requestAnimationFrame(() => setFade((f) => ({ ...f, opacity: 0, ms: reducedMotion ? 0 : 900 })));
    if (import.meta.env.DEV) window.__station = station.test;
    const onTouch = (e: PointerEvent) => e.pointerType === "touch" && setTouch(true);
    root.addEventListener("pointerdown", onTouch);
    onCleanup(() => {
      root.removeEventListener("pointerdown", onTouch);
      timers.forEach(clearTimeout);
      if (import.meta.env.DEV) delete window.__station;
      station?.destroy();
      sound.close();
    });
  });

  const toggleMute = () => {
    const next = !muted();
    setMuted(next);
    storeMuted(next);
    sound.setMuted(next);
    setJugMuted(next);
  };
  const stop = (e: Event) => e.stopPropagation();
  const restart = () => {
    clearProgress();
    location.reload();
  };
  const playing = () => hud.mode === "play";

  return (
    <div
      ref={root}
      data-testid="station"
      data-ready={ready() ? "1" : "0"}
      data-mode={hud.mode}
      data-area={hud.area}
      data-airlock={hud.airlock}
      data-pressure={hud.pressure}
      data-floor={hud.floor}
      data-power={hud.power}
      data-grounded={String(hud.grounded)}
      data-zerog={String(hud.zeroG)}
      data-walked={hud.walked}
      data-held={hud.held ?? ""}
      data-hover={hud.hover}
      data-crouched={String(hud.crouched)}
      data-paused={String(hud.paused)}
      class="fixed inset-0 overflow-hidden bg-space select-none font-display text-starlight"
      style={{ "touch-action": "none", "-webkit-user-select": "none" }}
    >
      <canvas ref={canvas} data-testid="station-canvas" class="absolute inset-0 w-full h-full block outline-none" />

      <div class="absolute inset-x-0 bottom-[12%] flex flex-col items-center pointer-events-none transition-opacity duration-700" style={{ opacity: intro() ? 1 : 0 }}>
        <h1 class="text-6xl sm:text-8xl font-semibold tracking-tight text-moonlit motion-safe:animate-pop-in drop-shadow-[0_6px_30px_rgba(47,198,179,0.45)]">Perigee</h1>
        <p class="mt-2 text-lg sm:text-xl text-starlight/75 motion-safe:animate-fade-in">a station, slightly derelict</p>
      </div>

      <Show when={hud.mode === "scope"}>
        <div class="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(circle at 50% 50%, transparent 32vmin, rgba(5,7,15,0.96) 36vmin)" }} />
        <div class="absolute left-1/2 top-1/2 w-6 h-6 -ml-3 -mt-3 rounded-full ring-2 ring-gold/70 pointer-events-none" />
      </Show>

      <Show when={hud.paused}>
        <div data-testid="station-paused" class="absolute inset-0 pointer-events-none bg-night/45 transition-opacity flex items-end justify-center pb-[18%]" on:pointerdown={stop}>
          <button type="button" data-testid="station-restart" onClick={restart} class="press pointer-events-auto rounded-full bg-night/80 text-starlight px-4 py-2 text-base font-semibold ring-1 ring-starlight/20">
            Start over
          </button>
        </div>
      </Show>

      <div class="absolute top-0 inset-x-0 p-4 flex items-start justify-between pointer-events-none" on:pointerdown={stop}>
        <HomePill scene={() => root} toward="moon" testid="station-home" class="press pointer-events-auto rounded-full bg-moonlit-hi text-ink px-4 py-2 text-base font-semibold 2xl:px-6 2xl:py-3 2xl:text-xl">
          ← Home
        </HomePill>
        <div class="flex gap-2">
          <Show when={hud.mode === "scope"}>
            <button type="button" data-testid="station-back" onClick={() => station?.leaveScope()} class="press pointer-events-auto rounded-full bg-moonlit-hi text-ink px-4 py-2 text-base font-semibold">
              Step back
            </button>
          </Show>
          <button
            type="button"
            data-testid="station-mute"
            aria-pressed={muted()}
            onClick={toggleMute}
            class="press pointer-events-auto rounded-full bg-night/80 text-starlight px-4 py-2 text-base font-semibold ring-1 ring-starlight/20"
          >
            {muted() ? "Sound off" : "Sound on"}
          </button>
        </div>
      </div>

      <Show when={touch() && playing()}>
        <div class="absolute right-5 bottom-40 flex flex-col items-end gap-3" on:pointerdown={stop}>
          <Show when={hud.held}>
            <div class="flex gap-2">
              <button type="button" class="press pointer-events-auto rounded-full bg-night/80 text-starlight px-4 py-3 font-semibold ring-1 ring-starlight/30" on:pointerdown={() => station?.drop()}>
                Drop
              </button>
              <button type="button" data-testid="station-throw" class="press pointer-events-auto rounded-full press-gold text-ink px-5 py-3 font-semibold" on:pointerdown={() => station?.throwHeld()}>
                Throw
              </button>
            </div>
          </Show>
        </div>
      </Show>

      <div class="absolute inset-0 pointer-events-none" style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in-out` }} />
    </div>
  );
};

export default StationWorld;
