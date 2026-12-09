import { A, useNavigate, useSearchParams } from "@solidjs/router";
import { createSignal, For, onCleanup, onMount, Show, type Component } from "solid-js";
import { startMoon } from "./engine";
import type { Input, StickView } from "./input";
import { loadMuted, storeMuted } from "./save";
import { createSound } from "./sound";

interface Toast {
  id: number;
  text: string;
  leaving: boolean;
}

const Moon: Component = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [prompt, setPrompt] = createSignal<string | null>(null);
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reducedMotion ? 0 : 1, ms: 900 });
  const [stick, setStick] = createSignal<StickView | null>(null);
  const [playing, setPlaying] = createSignal(reducedMotion);
  const [hinted, setHinted] = createSignal(false);
  const [touch, setTouch] = createSignal(window.matchMedia("(pointer: coarse)").matches);
  const [muted, setMuted] = createSignal(loadMuted());
  const fromVault = params.from === "vault";
  const [title, setTitle] = createSignal(!fromVault);
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let input: Input | undefined;
  const timers: number[] = [];
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  let toastId = 0;
  const sound = createSound(muted());

  onMount(() => {
    const engine = startMoon({
      root,
      canvas,
      reducedMotion,
      arrival: fromVault ? "vault" : "space",
      sound,
      navigate: (path) => navigate(path),
      hud: {
        prompt: setPrompt,
        toast(text) {
          const id = ++toastId;
          setToasts((list) => [...list.slice(-2), { id, text, leaving: false }]);
          later(() => setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t))), 3800);
          later(() => setToasts((list) => list.filter((t) => t.id !== id)), 4300);
        },
        fade: (color, opacity, ms) => setFade({ color, opacity, ms }),
        stick: setStick,
        started() {
          setPlaying(true);
          later(() => setTitle(false), 1600);
          later(() => setHinted(true), 11000);
        },
      },
    });
    input = engine.input;
    requestAnimationFrame(() => setFade({ color: "#05070f", opacity: 0, ms: reducedMotion ? 0 : 1100 }));
    const onTouch = (e: PointerEvent) => {
      if (e.pointerType === "touch") setTouch(true);
    };
    root.addEventListener("pointerdown", onTouch);
    onCleanup(() => {
      root.removeEventListener("pointerdown", onTouch);
      timers.forEach(clearTimeout);
      engine.dispose();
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

  return (
    <div
      ref={root}
      data-testid="moon-world"
      class="fixed inset-0 overflow-hidden bg-space select-none font-display text-starlight"
      style={{ "touch-action": "none", "-webkit-user-select": "none" }}
    >
      <canvas ref={canvas} data-testid="moon-canvas" class="absolute inset-0 w-full h-full block outline-none" />

      <div
        class="absolute inset-x-0 top-[44%] flex flex-col items-center pointer-events-none transition-opacity duration-1000"
        style={{ opacity: title() ? 1 : 0 }}
      >
        <h1 class="text-6xl sm:text-8xl font-semibold tracking-tight text-moonlit motion-safe:animate-pop-in drop-shadow-[0_6px_30px_rgba(150,170,255,0.45)]">
          the moon
        </h1>
        <p class="mt-2 text-lg sm:text-xl text-starlight/70 motion-safe:animate-fade-in">population: you</p>
      </div>

      <div class="absolute top-0 inset-x-0 p-4 sm:p-6 flex items-start justify-between pointer-events-none" on:pointerdown={stop}>
        <A
          href="/"
          data-testid="moon-home"
          class="press pointer-events-auto rounded-full bg-moonlit text-ink px-4 py-2 text-base font-semibold"
        >
          ← Home
        </A>
        <button
          type="button"
          data-testid="moon-mute"
          aria-pressed={muted()}
          onClick={toggleMute}
          class="press pointer-events-auto rounded-full bg-night/80 text-starlight px-4 py-2 text-base font-semibold ring-1 ring-starlight/20"
        >
          {muted() ? "Sound off" : "Sound on"}
        </button>
      </div>

      <div class="absolute top-20 inset-x-0 flex flex-col items-center gap-2 pointer-events-none" aria-live="polite">
        <For each={toasts()}>
          {(t) => (
            <div
              data-testid="moon-toast"
              class="rounded-full bg-moonlit text-ink px-4 py-1.5 text-sm sm:text-base font-medium shadow-float motion-safe:animate-pop-in transition-all duration-500"
              style={{ opacity: t.leaving ? 0 : 1, transform: t.leaving ? "translateY(-8px) scale(0.9)" : "none" }}
            >
              {t.text}
            </div>
          )}
        </For>
      </div>

      <Show when={playing() && !touch()}>
        <div class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div
            class="w-2 h-2 rounded-full transition-all duration-200 ease-spring"
            style={{
              background: prompt() ? "#ffcf3f" : "rgba(232,237,255,0.7)",
              transform: prompt() ? "scale(1.8)" : "scale(1)",
              "box-shadow": "0 0 0 2px rgba(5,7,15,0.45)",
            }}
          />
        </div>
      </Show>

      <Show when={playing() && !touch() && prompt()}>
        {(text) => (
          <div class="absolute left-1/2 top-[calc(50%+2.25rem)] -translate-x-1/2 pointer-events-none">
            <div data-testid="moon-prompt" class="flex items-center gap-2 rounded-full bg-night/85 px-3 py-1.5 ring-1 ring-gold/40 motion-safe:animate-pop-in">
              <kbd class="rounded-md bg-gold text-ink px-2 text-sm font-semibold">E</kbd>
              <span class="text-sm sm:text-base">{text()}</span>
            </div>
          </div>
        )}
      </Show>

      <Show when={playing()}>
        <div
          class="absolute bottom-5 inset-x-0 flex justify-center pointer-events-none transition-opacity duration-1000 px-4"
          style={{ opacity: hinted() ? 0 : 1 }}
        >
          <p data-testid="moon-hint" class="text-center text-xs sm:text-sm text-starlight/75 bg-night/60 rounded-full px-4 py-1.5">
            {touch()
              ? "Left thumb walks, drag right to look"
              : "WASD to walk, Shift to run, Space to jump, drag or click to look, E to interact"}
          </p>
        </div>
      </Show>

      <Show when={touch() && playing()}>
        <Show
          when={stick()}
          fallback={<div class="absolute left-10 bottom-16 w-28 h-28 rounded-full ring-2 ring-starlight/20 pointer-events-none" />}
        >
          {(s) => (
            <div class="absolute pointer-events-none" style={{ left: `${s().x}px`, top: `${s().y}px` }}>
              <div class="absolute -left-14 -top-14 w-28 h-28 rounded-full bg-night/40 ring-2 ring-starlight/30" />
              <div
                class="absolute -left-7 -top-7 w-14 h-14 rounded-full bg-moonlit/90 shadow-float"
                style={{ transform: `translate(${s().dx}px, ${s().dy}px)` }}
              />
            </div>
          )}
        </Show>
        <div class="absolute right-5 bottom-10 flex flex-col items-end gap-3" on:pointerdown={stop}>
          <Show when={prompt()}>
            {(text) => (
              <button
                type="button"
                data-testid="moon-act"
                class="press pointer-events-auto rounded-full press-gold text-ink px-5 py-3 text-base font-semibold motion-safe:animate-pop-in"
                on:pointerdown={() => input?.touchInteract()}
              >
                {text()}
              </button>
            )}
          </Show>
          <button
            type="button"
            data-testid="moon-jump"
            aria-label="Jump"
            class="press pointer-events-auto w-20 h-20 rounded-full bg-moonlit text-ink text-lg font-semibold"
            on:pointerdown={() => input?.touchJump(true)}
            on:pointerup={() => input?.touchJump(false)}
            on:pointercancel={() => input?.touchJump(false)}
            on:pointerleave={() => input?.touchJump(false)}
          >
            Jump
          </button>
        </div>
      </Show>

      <div
        class="absolute inset-0 pointer-events-none"
        style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in` }}
      />
    </div>
  );
};

export default Moon;
