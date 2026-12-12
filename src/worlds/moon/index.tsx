import { useNavigate } from "@solidjs/router";
import { createSignal, For, onCleanup, onMount, Show, type Component } from "solid-js";
import HomePill from "../../components/HomePill";
import { leave, take } from "../../engine/handoff";
import { startMoon, type Arrival } from "./engine";
import { loadHere, loadMuted, storeMuted } from "./save";
import { createSound } from "./sound";

interface Toast {
  id: number;
  key: string;
  text: string;
  leaving: boolean;
}

const TITLE = "The moon | Addison Goolsbee";

const Speaker = (props: { muted: boolean }) => (
  <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    <Show when={!props.muted} fallback={<path d="M16 9.5l5 5M21 9.5l-5 5" />}>
      <path d="M16 9a4.5 4.5 0 0 1 0 6M18.6 6.5a8 8 0 0 1 0 11" />
    </Show>
  </svg>
);

const Moon: Component = () => {
  const navigate = useNavigate();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const handoff = take();
  const here = handoff ? null : loadHere();
  const arrival: Arrival = handoff ? { kind: "handoff", h: handoff } : here ? { kind: "resume", here } : { kind: "space" };
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reducedMotion || handoff ? 0 : 1, ms: 900 });
  const [muted, setMuted] = createSignal(loadMuted());
  const [title, setTitle] = createSignal(arrival.kind === "space");
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  const timers: number[] = [];
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  let toastId = 0;
  const sound = createSound(muted());
  const previousTitle = document.title;

  const toggleMute = () => {
    const next = !muted();
    setMuted(next);
    storeMuted(next);
    sound.setMuted(next);
  };

  const dropToast = (id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    later(() => setToasts((list) => list.filter((t) => t.id !== id)), 450);
  };

  onMount(() => {
    document.title = TITLE;
    const engine = startMoon({
      root,
      canvas,
      reducedMotion,
      arrival,
      sound,
      navigate: (path) => navigate(path),
      // Home has no canvas to dissolve a snapshot into, and the beacon leaves through a cyan fade.
      handoff: (route, h) => (route === "/" || h.edge === "beacon" ? navigate(route, { state: { handoff: h } }) : leave(navigate, route, h, canvas)),
      hud: {
        toast(text, key = `t${toastId + 1}`) {
          const id = ++toastId;
          setToasts((list) => [...list.filter((t) => t.key !== key).slice(-2), { id, key, text, leaving: false }]);
          later(() => dropToast(id), 4200);
        },
        fade: (color, opacity, ms) => setFade({ color, opacity, ms }),
        started: () => setTitle(false),
      },
    });
    if (!handoff) requestAnimationFrame(() => setFade({ color: "#05070f", opacity: 0, ms: reducedMotion ? 0 : arrival.kind === "resume" ? 600 : 1100 }));
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === "KeyM") toggleMute();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      window.removeEventListener("keydown", onKey);
      timers.forEach(clearTimeout);
      engine.dispose();
      sound.close();
      document.title = previousTitle;
    });
  });

  const stop = (e: Event) => e.stopPropagation();
  const unfocus = (e: MouseEvent) => {
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
  };
  const pill = "press pointer-events-auto rounded-full font-semibold shadow-[0_2px_0_rgba(5,7,15,0.35),0_0_0_2px_rgba(5,7,15,0.35)]";

  return (
    <div ref={root} data-testid="moon-world" class="fixed inset-0 overflow-hidden bg-space select-none font-display text-starlight" style={{ "touch-action": "none", "-webkit-user-select": "none" }}>
      <canvas ref={canvas} data-testid="moon-canvas" class="absolute inset-0 w-full h-full block outline-none" />

      <div class="absolute inset-x-0 top-[40%] flex flex-col items-center pointer-events-none transition-opacity duration-500" style={{ opacity: title() ? 1 : 0 }}>
        <h1 class="text-6xl sm:text-8xl font-semibold tracking-tight text-moonlit motion-safe:animate-pop-in drop-shadow-[0_6px_30px_rgba(150,170,255,0.45)]">the moon</h1>
        <p class="mt-2 text-lg sm:text-xl text-starlight/70 motion-safe:animate-fade-in">population: you</p>
      </div>

      <div class="absolute top-0 inset-x-0 p-3 sm:p-5 flex items-start justify-between gap-2 pointer-events-none" on:pointerdown={stop}>
        <HomePill scene={() => root} toward="moon" testid="moon-home" class={`${pill} bg-moonlit text-ink px-4 py-2 text-base 2xl:px-6 2xl:py-3 2xl:text-xl`}>
          ← Home
        </HomePill>
        <button
          type="button"
          data-testid="moon-mute"
          aria-pressed={muted()}
          aria-label={muted() ? "Unmute sound" : "Mute sound"}
          onClick={(e) => {
            unfocus(e);
            toggleMute();
          }}
          class={`${pill} bg-night/90 text-starlight w-10 h-10 flex items-center justify-center ring-1 ring-starlight/30`}
        >
          <Speaker muted={muted()} />
        </button>
      </div>

      <div class="absolute top-32 sm:top-24 inset-x-0 flex flex-col items-center gap-2 pointer-events-none px-4" aria-live="polite">
        <For each={toasts()}>
          {(t) => (
            <div
              data-testid="moon-toast"
              class="max-w-md text-center rounded-2xl bg-moonlit text-ink px-4 py-1.5 text-sm sm:text-base font-medium shadow-float motion-safe:animate-pop-in transition-all duration-500"
              style={{ opacity: t.leaving ? 0 : 1, transform: t.leaving ? "translateY(-8px) scale(0.9)" : "none" }}
            >
              {t.text}
            </div>
          )}
        </For>
      </div>

      <div class="absolute inset-0 pointer-events-none" style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in` }} />
    </div>
  );
};

export default Moon;
