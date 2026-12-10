import { A, useNavigate, useSearchParams } from "@solidjs/router";
import { createSignal, For, onCleanup, onMount, Show, type Component, type JSX } from "solid-js";
import { startMoon, type Arrival, type CompassMark, type GoalView, type Prompt } from "./engine";
import type { Cursor, Input, StickView } from "./input";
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

const Key = (props: { children: JSX.Element }) => (
  <kbd class="inline-flex min-w-[1.6rem] justify-center rounded-md bg-starlight/15 px-1.5 text-sm font-semibold text-starlight ring-1 ring-starlight/25">{props.children}</kbd>
);

const Moon: Component = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fromVault = params.from === "vault";
  const here = fromVault ? null : loadHere();
  const arrival: Arrival = fromVault ? { kind: "vault" } : here ? { kind: "resume", here } : { kind: "space" };
  const [prompt, setPrompt] = createSignal<Prompt | null>(null);
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reducedMotion ? 0 : 1, ms: 900 });
  const [stick, setStick] = createSignal<StickView | null>(null);
  const [playing, setPlaying] = createSignal(false);
  const [hinted, setHinted] = createSignal(false);
  const [touch, setTouch] = createSignal(window.matchMedia("(pointer: coarse)").matches);
  const [muted, setMuted] = createSignal(loadMuted());
  const [title, setTitle] = createSignal(arrival.kind === "space");
  const [help, setHelp] = createSignal(false);
  const [aim, setAim] = createSignal<Cursor | null>(null);
  const [marks, setMarks] = createSignal<CompassMark[]>([]);
  const [sky, setSky] = createSignal(false);
  const [goals, setGoals] = createSignal<GoalView[]>([]);
  const [logOpen, setLogOpen] = createSignal(!window.matchMedia("(pointer: coarse)").matches);
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let input: Input | undefined;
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

  const openHelp = (open: boolean) => setHelp(open);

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
      blocked: help,
      navigate: (path) => navigate(path),
      hud: {
        prompt: setPrompt,
        toast(text, key = `t${toastId + 1}`) {
          const id = ++toastId;
          setToasts((list) => [...list.filter((t) => t.key !== key).slice(-2), { id, key, text, leaving: false }]);
          later(() => dropToast(id), 4200);
        },
        dismiss(key) {
          toasts()
            .filter((t) => t.key === key)
            .forEach((t) => dropToast(t.id));
        },
        fade: (color, opacity, ms) => setFade({ color, opacity, ms }),
        stick: setStick,
        started() {
          setPlaying(true);
          setTitle(false);
          later(() => setHinted(true), 10000);
          if (!touch()) later(() => setLogOpen(false), 16000);
        },
        aim: setAim,
        compass: setMarks,
        goals: setGoals,
        sky: setSky,
      },
    });
    input = engine.input;
    if (fromVault) navigate("/moon", { replace: true });
    requestAnimationFrame(() => setFade({ color: "#05070f", opacity: 0, ms: reducedMotion ? 0 : arrival.kind === "resume" ? 600 : 1100 }));
    const onTouch = (e: PointerEvent) => {
      if (e.pointerType === "touch") setTouch(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === "KeyM") toggleMute();
      else if (e.code === "KeyH" || e.key === "?") openHelp(!help());
      else if (e.code === "Escape" && help()) openHelp(false);
      else if (e.code === "KeyL") setLogOpen(!logOpen());
    };
    root.addEventListener("pointerdown", onTouch);
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      root.removeEventListener("pointerdown", onTouch);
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
  const doneCount = () => goals().filter((g) => g.done).length;
  const pill = "press pointer-events-auto rounded-full font-semibold shadow-[0_2px_0_rgba(5,7,15,0.35),0_0_0_2px_rgba(5,7,15,0.35)]";

  return (
    <div
      ref={root}
      data-testid="moon-world"
      class="fixed inset-0 overflow-hidden bg-space select-none font-display text-starlight"
      style={{ "touch-action": "none", "-webkit-user-select": "none", cursor: aim() && prompt()?.action ? "pointer" : "default" }}
    >
      <canvas ref={canvas} data-testid="moon-canvas" class="absolute inset-0 w-full h-full block outline-none" />

      <div
        class="absolute inset-x-0 top-[40%] flex flex-col items-center pointer-events-none transition-opacity duration-500"
        style={{ opacity: title() ? 1 : 0 }}
      >
        <h1 class="text-6xl sm:text-8xl font-semibold tracking-tight text-moonlit motion-safe:animate-pop-in drop-shadow-[0_6px_30px_rgba(150,170,255,0.45)]">
          the moon
        </h1>
        <p class="mt-2 text-lg sm:text-xl text-starlight/70 motion-safe:animate-fade-in">population: you</p>
      </div>

      <div class="absolute top-0 inset-x-0 p-3 sm:p-5 flex items-start justify-between gap-2 pointer-events-none" on:pointerdown={stop}>
        <div class="flex flex-col items-start gap-2">
          <A href="/" data-testid="moon-home" class={`${pill} bg-moonlit text-ink px-4 py-2 text-base`}>
            ← Home
          </A>
          <Show when={!touch() && playing()}>
            <GoalList goals={goals()} open={logOpen()} done={doneCount()} onToggle={() => setLogOpen(!logOpen())} unfocus={unfocus} />
          </Show>
        </div>
        <div class="flex flex-col items-end gap-2">
          <div class="flex items-center gap-2">
            <Show when={touch() && playing()}>
              <button
                type="button"
                data-testid="moon-log-toggle"
                aria-expanded={logOpen()}
                onClick={(e) => {
                  unfocus(e);
                  setLogOpen(!logOpen());
                }}
                class={`${pill} bg-night/90 text-starlight px-3 h-10 text-sm ring-1 ring-starlight/30`}
              >
                Log {doneCount()}/{goals().length}
              </button>
            </Show>
            <button
              type="button"
              data-testid="moon-help-toggle"
              aria-label="Controls"
              aria-expanded={help()}
              onClick={(e) => {
                unfocus(e);
                openHelp(!help());
              }}
              class={`${pill} bg-night/90 text-starlight w-10 h-10 text-lg ring-1 ring-starlight/30`}
            >
              ?
            </button>
            <button
              type="button"
              data-testid="moon-mute"
              aria-pressed={muted()}
              aria-label={muted() ? "Unmute sound" : "Mute sound"}
              title={muted() ? "Sound is off (M)" : "Sound is on (M)"}
              onClick={(e) => {
                unfocus(e);
                toggleMute();
              }}
              class={`${pill} bg-night/90 text-starlight w-10 h-10 flex items-center justify-center ring-1 ring-starlight/30`}
            >
              <Speaker muted={muted()} />
            </button>
          </div>
          <Show when={touch() && playing() && logOpen()}>
            <GoalList goals={goals()} open done={doneCount()} unfocus={unfocus} />
          </Show>
        </div>
      </div>

      <Show when={playing()}>
        <Show when={!sky()}>
          <Compass marks={marks()} touch={touch()} />
        </Show>
      </Show>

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

      <Show when={playing() && !help()}>
        <div class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ opacity: aim() ? 0 : 1 }}>
          <div
            data-testid="moon-reticle"
            class="w-2.5 h-2.5 rounded-full transition-all duration-200 ease-spring"
            style={{
              background: prompt()?.action ? "#ffcf3f" : prompt() ? "#e8edff" : "rgba(232,237,255,0.85)",
              transform: prompt()?.action ? "scale(1.7)" : "scale(1)",
              "box-shadow": "0 0 0 2px rgba(5,7,15,0.7), 0 0 0 3.5px rgba(232,237,255,0.25)",
            }}
          />
        </div>
        <Show when={prompt()}>
          {(p) => (
            <div
              class="absolute -translate-x-1/2 pointer-events-none"
              style={aim() ? { left: `${aim()!.x}px`, top: `${aim()!.y + 26}px` } : { left: "50%", top: "calc(50% + 1.75rem)" }}
            >
              <div
                data-testid="moon-prompt"
                data-action={p().action ? "1" : "0"}
                class={`flex flex-col items-center rounded-2xl px-3 py-1.5 motion-safe:animate-pop-in ${p().action ? "bg-night/90 ring-2 ring-gold/70" : "bg-night/70 ring-1 ring-starlight/25"}`}
              >
                <div class="flex items-center gap-2 whitespace-nowrap">
                  <Show when={p().action && !touch()}>
                    <kbd class="rounded-md bg-gold text-ink px-2 text-sm font-semibold">E</kbd>
                  </Show>
                  <span class={p().action ? "text-sm sm:text-base font-semibold" : "text-sm sm:text-base"}>{p().text}</span>
                </div>
                <Show when={p().detail}>{(d) => <span class="text-xs text-starlight/70 whitespace-nowrap">{d()}</span>}</Show>
              </div>
            </div>
          )}
        </Show>
      </Show>

      <Show when={playing() && !touch()}>
        <div class="absolute bottom-4 inset-x-0 flex flex-col items-center gap-2 pointer-events-none px-4">
          <p
            data-testid="moon-hint"
            class="text-center text-xs sm:text-sm text-starlight/80 bg-night/70 rounded-full px-4 py-1.5 transition-opacity duration-1000"
            style={{ opacity: hinted() ? 0 : 1 }}
          >
            Move the mouse to look, WASD to walk, Space to jump, click or E to use, ? for controls
          </p>
        </div>
      </Show>

      <Show when={touch() && playing()}>
        <Show
          when={stick()}
          fallback={
            <div data-testid="moon-stick-idle" class="absolute left-8 bottom-12 w-28 h-28 rounded-full bg-night/55 ring-2 ring-moonlit/70 pointer-events-none flex items-center justify-center">
              <div class="w-12 h-12 rounded-full bg-moonlit/70 ring-2 ring-ink/30" />
            </div>
          }
        >
          {(s) => (
            <div class="absolute pointer-events-none" style={{ left: `${s().x}px`, top: `${s().y}px` }}>
              <div class="absolute -left-14 -top-14 w-28 h-28 rounded-full bg-night/55 ring-2 ring-moonlit/70" />
              <div class="absolute -left-7 -top-7 w-14 h-14 rounded-full bg-moonlit/90 shadow-float" style={{ transform: `translate(${s().dx}px, ${s().dy}px)` }} />
            </div>
          )}
        </Show>
        <p
          class="absolute left-1/2 -translate-x-1/2 bottom-2 whitespace-nowrap rounded-full bg-night/75 px-3 py-1 text-xs text-starlight/90 pointer-events-none transition-opacity duration-1000"
          style={{ opacity: hinted() ? 0 : 1 }}
        >
          Left thumb walks, drag elsewhere to look, ? for help
        </p>
        <div class="absolute right-4 bottom-10 flex flex-col items-end gap-3" on:pointerdown={stop}>
          <button
            type="button"
            data-testid="moon-act"
            disabled={!prompt()?.action}
            class={`${pill} ${sky() ? "hidden" : ""} max-w-[12rem] px-5 py-3 text-base transition-opacity ${prompt()?.action ? "press-gold text-ink" : "bg-night/70 text-starlight/60 ring-1 ring-starlight/25"}`}
            on:pointerdown={() => input?.touchInteract()}
          >
            {prompt()?.action ? prompt()!.text : "Aim at something"}
          </button>
          <button
            type="button"
            data-testid="moon-jump"
            aria-label="Jump"
            class={`${pill} w-20 h-20 bg-moonlit text-ink text-lg`}
            on:pointerdown={() => input?.touchJump(true)}
            on:pointerup={() => input?.touchJump(false)}
            on:pointercancel={() => input?.touchJump(false)}
            on:pointerleave={() => input?.touchJump(false)}
          >
            Jump
          </button>
        </div>
      </Show>

      <Show when={help()}>
        <div class="absolute inset-0 flex items-center justify-center bg-space/60 p-4" on:pointerdown={stop}>
          <div
            data-testid="moon-help"
            data-hud
            role="dialog"
            aria-label="Controls"
            class="w-full max-w-md rounded-3xl bg-night/95 ring-1 ring-starlight/25 p-5 sm:p-6 shadow-float motion-safe:animate-pop-in"
          >
            <h2 class="text-2xl font-semibold text-moonlit">Controls</h2>
            <Show
              when={touch()}
              fallback={
                <ul class="mt-3 space-y-1.5 text-sm sm:text-base text-starlight/90">
                  <li><Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> walk, <Key>Shift</Key> run</li>
                  <li><Key>↑</Key> <Key>↓</Key> walk, <Key>←</Key> <Key>→</Key> turn</li>
                  <li>Move the mouse to look. Near the edge of the window it keeps turning.</li>
                  <li><Key>Space</Key> jump, hold it to go higher</li>
                  <li>Click, or <Key>E</Key>, uses what the cursor is on</li>
                  <li><Key>M</Key> sound, <Key>L</Key> moon log, <Key>?</Key> this list</li>
                </ul>
              }
            >
              <ul class="mt-3 space-y-1.5 text-sm text-starlight/90">
                <li>Left thumb on the lower left walks. Push it all the way to run.</li>
                <li>Drag anywhere else to look around.</li>
                <li>Jump button jumps. Hold it to go higher.</li>
                <li>The gold button uses whatever the dot in the middle is on.</li>
              </ul>
            </Show>
            <p class="mt-3 text-sm text-starlight/70">
              Look at anything to see what it is. The marks along the top point to places, and the moon log lists what's left to find.
            </p>
            <button
              type="button"
              data-testid="moon-help-close"
              onClick={() => openHelp(false)}
              class={`${pill} mt-4 bg-moonlit text-ink px-5 py-2 text-base`}
            >
              Back to the moon
            </button>
          </div>
        </div>
      </Show>

      <div
        class="absolute inset-0 pointer-events-none"
        style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in` }}
      />
    </div>
  );
};

const GoalList = (props: { goals: GoalView[]; open: boolean; done: number; onToggle?: () => void; unfocus: (e: MouseEvent) => void }) => (
  <div data-testid="moon-log" data-hud class="pointer-events-auto rounded-2xl bg-night/80 ring-1 ring-starlight/20 px-3 py-2 text-sm max-w-[15rem]">
    <Show when={props.onToggle}>
      {(toggle) => (
        <button
          type="button"
          data-testid="moon-log-toggle"
          aria-expanded={props.open}
          onClick={(e) => {
            props.unfocus(e);
            toggle()();
          }}
          class="flex w-full items-center justify-between gap-3 font-semibold text-moonlit"
        >
          <span>Moon log</span>
          <span class="text-starlight/70">
            {props.done}/{props.goals.length}
          </span>
        </button>
      )}
    </Show>
    <Show when={props.open}>
      <ul class="mt-1 space-y-0.5">
        <For each={props.goals}>
          {(g) => (
            <li data-testid="moon-goal" data-done={g.done ? "1" : "0"} class={`flex gap-2 ${g.done ? "text-starlight/60" : "text-starlight"}`}>
              <span class={g.done ? "text-go" : "text-gold"}>{g.done ? "✓" : "○"}</span>
              <span class={g.done ? "line-through decoration-starlight/40" : ""}>{g.text}</span>
            </li>
          )}
        </For>
      </ul>
    </Show>
  </div>
);

const Compass = (props: { marks: CompassMark[]; touch: boolean }) => (
  <div
    data-testid="moon-compass"
    class="absolute left-1/2 -translate-x-1/2 top-16 sm:top-5 h-12 pointer-events-none"
    style={{ width: props.touch ? "min(calc(100vw - 180px), 320px)" : "min(42vw, 460px)" }}
  >
    <div class="absolute inset-x-0 top-3 h-px bg-starlight/30" />
    <div class="absolute left-1/2 top-1.5 w-px h-3 bg-starlight/60" />
    <For each={props.marks}>
      {(m) => (
        <div
          data-testid="moon-mark"
          data-id={m.id}
          class="absolute top-0 -translate-x-1/2 flex flex-col items-center whitespace-nowrap"
          style={{ left: `${(m.x + 1) * 50}%` }}
        >
          <span
            class={`rounded-full px-1.5 text-xs font-semibold leading-5 ring-1 ${
              m.label === "?" ? "bg-gold text-ink ring-ink/30" : m.id === "flag" ? "bg-lagoon text-ink ring-ink/30" : "bg-night/85 text-starlight ring-starlight/30"
            }`}
          >
            {m.edge < 0 ? "‹ " : ""}
            {m.label}
            {m.edge > 0 ? " ›" : ""}
          </span>
          <span class="text-[10px] text-starlight/75 drop-shadow-[0_1px_2px_rgba(5,7,15,0.9)]">{m.meters} m</span>
        </div>
      )}
    </For>
  </div>
);

export default Moon;
