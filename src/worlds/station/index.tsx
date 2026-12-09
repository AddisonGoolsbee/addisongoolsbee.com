import { A, useNavigate } from "@solidjs/router";
import { createSignal, For, onCleanup, onMount, Show, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import { loadMuted, StationSound, storeMuted } from "./sound";
import { createStation, type HudState, type Station } from "./world";

declare global {
  interface Window {
    __station?: Station["test"];
  }
}

interface Toast {
  id: number;
  text: string;
  leaving: boolean;
}

const StationWorld: Component = () => {
  const navigate = useNavigate();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [touch, setTouch] = createSignal(window.matchMedia("(pointer: coarse)").matches);
  const [ready, setReady] = createSignal(false);
  const [intro, setIntro] = createSignal(false);
  const [hinted, setHinted] = createSignal(false);
  const [muted, setMuted] = createSignal(loadMuted());
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reducedMotion ? 0 : 1, ms: 0 });
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const [hud, setHud] = createStore<HudState>({
    mode: "intro",
    area: "airlock",
    prompt: null,
    held: null,
    airlock: "vacuum",
    pressure: "0.00",
    floor: "-y",
    power: "0/3",
    grounded: false,
    zeroG: false,
    walked: 0,
    crouched: false,
    finder: false,
    frame: 0,
  });
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let station: Station | undefined;
  const sound = new StationSound(muted());
  const timers: number[] = [];
  let toastId = 0;

  onMount(() => {
    station = createStation({
      root,
      canvas,
      reducedMotion,
      touch: touch(),
      sound,
      navigate: (path) => navigate(path),
      hud: {
        ready: () => setReady(true),
        state: (patch) => setHud(patch),
        toast(text) {
          const id = ++toastId;
          setToasts((list) => [...list.slice(-2), { id, text, leaving: false }]);
          timers.push(window.setTimeout(() => setToasts((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t))), 4200));
          timers.push(window.setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), 4700));
        },
        fade: (color, opacity, ms) => setFade({ color, opacity, ms }),
        intro: (on) => {
          setIntro(on);
          if (!on) timers.push(window.setTimeout(() => setHinted(true), 14000));
        },
      },
    });
    requestAnimationFrame(() => setFade((f) => (intro() ? { ...f, opacity: 0, ms: 900 } : { ...f, opacity: 0, ms: reducedMotion ? 0 : 900 })));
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
  };
  const stop = (e: Event) => e.stopPropagation();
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
      data-prompt={hud.prompt?.label ?? ""}
      data-crouched={String(hud.crouched)}
      class="fixed inset-0 overflow-hidden bg-space select-none font-display text-starlight"
      style={{ "touch-action": "none", "-webkit-user-select": "none", cursor: hud.prompt ? "pointer" : "default" }}
    >
      <canvas ref={canvas} data-testid="station-canvas" class="absolute inset-0 w-full h-full block outline-none" />

      <div class="absolute inset-x-0 top-[38%] flex flex-col items-center pointer-events-none transition-opacity duration-700" style={{ opacity: intro() ? 1 : 0 }}>
        <h1 class="text-6xl sm:text-8xl font-semibold tracking-tight text-moonlit motion-safe:animate-pop-in drop-shadow-[0_6px_30px_rgba(47,198,179,0.45)]">Perigee</h1>
        <p class="mt-2 text-lg sm:text-xl text-starlight/75 motion-safe:animate-fade-in">a station, slightly derelict</p>
        <p class="mt-6 text-sm text-starlight/50">click to skip</p>
      </div>

      <div class="absolute top-0 inset-x-0 p-4 flex items-start justify-between pointer-events-none" on:pointerdown={stop}>
        <A href="/" data-testid="station-home" class="press pointer-events-auto rounded-full bg-moonlit-hi text-ink px-4 py-2 text-base font-semibold">
          ← Home
        </A>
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

      <div class="absolute top-20 inset-x-0 flex flex-col items-center gap-2 pointer-events-none px-4" aria-live="polite">
        <For each={toasts()}>
          {(t) => (
            <div
              data-testid="station-toast"
              class="max-w-[92vw] text-center rounded-full bg-moonlit text-ink px-4 py-1.5 text-sm sm:text-base font-medium shadow-float motion-safe:animate-pop-in transition-all duration-500"
              style={{ opacity: t.leaving ? 0 : 1, transform: t.leaving ? "translateY(-8px) scale(0.9)" : "none" }}
            >
              {t.text}
            </div>
          )}
        </For>
      </div>

      <Show when={hud.mode === "scope"}>
        <div class="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(circle at 50% 50%, transparent 32vmin, rgba(5,7,15,0.96) 36vmin)" }} />
        <div class="absolute left-1/2 top-1/2 w-6 h-6 -ml-3 -mt-3 rounded-full ring-2 ring-gold/70 pointer-events-none" />
        <p class="absolute bottom-8 inset-x-0 text-center text-sm text-starlight/80 pointer-events-none">
          {hud.finder ? "Hold the card up: one hole has no star behind it, just right of the brightest pair. Line it up." : "Stars. So many stars. One of them seems to be missing."}
        </p>
      </Show>

      <Show when={playing() && !touch() && hud.prompt}>
        {(p) => (
          <div class="absolute pointer-events-none" style={{ left: `${Math.min(p().x + 18, window.innerWidth - 260)}px`, top: `${p().y + 18}px` }}>
            <div data-testid="station-prompt" class="flex items-center gap-2 rounded-full bg-night/85 pl-1.5 pr-3 py-1 ring-1 ring-gold/40 motion-safe:animate-pop-in whitespace-nowrap">
              <kbd class="rounded-full bg-gold text-ink px-2 text-sm font-semibold">{p().verb}</kbd>
              <span class="text-sm">{p().label}</span>
            </div>
          </div>
        )}
      </Show>

      <Show when={playing() && hud.held}>
        <div class="absolute bottom-16 inset-x-0 flex justify-center pointer-events-none">
          <p data-testid="station-held" class="rounded-full bg-night/80 px-4 py-1.5 text-sm ring-1 ring-lagoon/50">
            Holding {hud.held} · {touch() ? "tap Throw" : "click to throw, Q to drop"}
          </p>
        </div>
      </Show>

      <Show when={playing() && !hinted() && !hud.held}>
        <div class="absolute bottom-5 inset-x-0 flex justify-center pointer-events-none px-4">
          <p data-testid="station-hint" class="text-center text-xs sm:text-sm text-starlight/75 bg-night/60 rounded-full px-4 py-1.5">
            {touch()
              ? "Left thumb moves, drag to look, tap things to use them"
              : hud.zeroG
                ? "Zero g: WASD drifts where you look, Space and C go up and down"
                : "WASD to walk · Move the mouse to look · Click or E to use · Space to jump"}
          </p>
        </div>
      </Show>

      <Show when={touch() && playing()}>
        <div class="absolute left-8 bottom-14 w-28 h-28 rounded-full ring-2 ring-starlight/20 pointer-events-none" />
        <div class="absolute left-1/2 top-1/2 w-2 h-2 -ml-1 -mt-1 rounded-full bg-starlight/70 pointer-events-none" />
        <div class="absolute right-5 bottom-10 flex flex-col items-end gap-3" on:pointerdown={stop}>
          <Show when={!hud.held && hud.prompt}>
            {(p) => (
              <button
                type="button"
                data-testid="station-act"
                class="press pointer-events-auto max-w-[55vw] rounded-full press-gold text-ink px-5 py-3 text-base font-semibold motion-safe:animate-pop-in"
                on:pointerdown={() => station?.act(true)}
                on:pointerup={() => station?.act(false)}
                on:pointercancel={() => station?.act(false)}
              >
                {p().verb} · {p().label.split(" · ")[0]}
              </button>
            )}
          </Show>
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
