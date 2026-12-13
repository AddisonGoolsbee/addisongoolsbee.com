import { A, useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import { leave, take } from "../../engine/handoff";
import { attachPlace, detachPlace, realmCanvas, realmOn } from "../../engine/realm";
import { REALM_CONFIG } from "../realm";
import type { Hud } from "./game";
import { TITLE } from "./layout";
import { loadMuted, storeMuted } from "./save";
import type { Sound } from "./sound";

const PAGE = "The shoal | Addison Goolsbee";

const Speaker = (props: { muted: boolean }) => (
  <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    <Show when={!props.muted} fallback={<path d="M16 9.5l5 5M21 9.5l-5 5" />}>
      <path d="M16 9a4.5 4.5 0 0 1 0 6M18.6 6.5a8 8 0 0 1 0 11" />
    </Show>
  </svg>
);

const Lamp = () => (
  <svg viewBox="0 0 24 24" class="w-4 h-4" aria-hidden="true">
    <path d="M8 6h8l-1 2v8l1 2H8l1-2V8z" fill="#ffcf3f" stroke="#1a2138" stroke-width="1.4" stroke-linejoin="round" />
    <path d="M7 4h10" stroke="#115e59" stroke-width="2.4" stroke-linecap="round" />
  </svg>
);

const Glint = () => (
  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" aria-hidden="true">
    <path d="M12 3l4 9-4 9-4-9z" fill="#ffcf3f" stroke="#1a2138" stroke-width="1.4" stroke-linejoin="round" />
  </svg>
);

const Galaxy: Component = () => {
  const navigate = useNavigate();
  const handoff = take();
  const walkedIn = realmOn("galaxy");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reducedMotion || handoff || walkedIn ? 0 : 1, ms: 900 });
  const [muted, setMuted] = createSignal(loadMuted());
  const [title, setTitle] = createSignal(false);
  const [lit, setLit] = createSignal(0);
  const [glints, setGlints] = createSignal(0);
  const [pop, setPop] = createSignal(0);
  const [named, setNamed] = createSignal("");
  let root!: HTMLDivElement;
  let sound: Sound | null = null;
  const previous = document.title;
  const timers: number[] = [];

  const toggleMute = () => {
    const next = !muted();
    setMuted(next);
    storeMuted(next);
    sound?.setMuted(next);
  };

  onMount(() => {
    document.title = PAGE;
    const hud: Hud = {
      root,
      connect(s) {
        sound = s;
        s.setMuted(muted());
      },
      handoff: (route, h) => leave(navigate, route, h, realmCanvas()!),
      fade: (color, opacity, ms) => setFade({ color, opacity, ms }),
      title: () => setTitle(true),
      started: () => timers.push(window.setTimeout(() => setTitle(false), 1400)),
      lit: (n, _total, name) => {
        if (n > lit() && name) {
          setPop((p) => p + 1);
          setNamed(name);
          timers.push(window.setTimeout(() => setNamed(""), 2600));
        }
        setLit(n);
      },
      glints: setGlints,
    };
    attachPlace(REALM_CONFIG, "galaxy", navigate, hud, handoff);
    if (!walkedIn) requestAnimationFrame(() => setFade({ color: "#05070f", opacity: 0, ms: reducedMotion ? 0 : 900 }));
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === "KeyM") toggleMute();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      window.removeEventListener("keydown", onKey);
      timers.forEach(clearTimeout);
      detachPlace("galaxy");
      sound = null;
      document.title = previous;
    });
  });

  const stop = (e: Event) => e.stopPropagation();
  const unfocus = (e: MouseEvent) => {
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
  };
  const pill = "press pointer-events-auto rounded-full font-semibold shadow-[0_2px_0_rgba(5,7,15,0.35),0_0_0_2px_rgba(5,7,15,0.35)]";

  return (
    <div ref={root} data-testid="galaxy-world" class="fixed inset-0 overflow-hidden pointer-events-none select-none font-display text-starlight" style={{ "-webkit-user-select": "none" }}>

      <div class="absolute inset-x-0 top-[34%] flex flex-col items-center pointer-events-none transition-opacity duration-700" style={{ opacity: title() ? 1 : 0 }}>
        <h1 class="text-6xl sm:text-8xl font-semibold tracking-tight text-moonlit motion-safe:animate-pop-in drop-shadow-[0_6px_30px_rgba(255,207,63,0.35)]">{TITLE}</h1>
        <p class="mt-2 text-lg sm:text-xl text-starlight/70 motion-safe:animate-fade-in">every lamp went out</p>
      </div>

      <div class="absolute top-0 inset-x-0 p-3 sm:p-5 flex items-start justify-between gap-2 pointer-events-none" on:pointerdown={stop}>
        <A href="/" data-testid="galaxy-home" class={`${pill} bg-moonlit text-ink px-4 py-2 text-base`}>
          ← Home
        </A>
        <div class="flex items-center gap-2 mr-16 sm:mr-20">
          <div data-testid="galaxy-tally" class="rounded-full bg-night/80 ring-1 ring-starlight/25 px-3 py-1.5 flex items-center gap-3 text-sm font-semibold" aria-label={`${lit()} lamps lit, ${glints()} glints`}>
            <span class="flex items-center gap-1">
              <Lamp />
              <Show when={pop()} keyed fallback={<span>{lit()}</span>}>
                <span class="inline-block motion-safe:animate-pop-in">{lit()}</span>
              </Show>
            </span>
            <span class="flex items-center gap-1 text-starlight/80">
              <Glint />
              {glints()}
            </span>
          </div>
          <button
            type="button"
            data-testid="galaxy-mute"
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
      </div>

      <div class="absolute inset-x-0 top-[22%] flex justify-center pointer-events-none">
        <Show when={named()} keyed>
          {(n) => <div data-testid="galaxy-named" class="rounded-2xl bg-moonlit text-ink px-4 py-1.5 text-base font-semibold shadow-float motion-safe:animate-pop-in">{n}</div>}
        </Show>
      </div>

      <div class="absolute inset-0 pointer-events-none" style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in` }} />
    </div>
  );
};

export default Galaxy;
