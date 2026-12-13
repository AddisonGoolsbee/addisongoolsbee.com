import { useNavigate } from "@solidjs/router";
import { createSignal, For, onCleanup, onMount, type Component } from "solid-js";
import HomePill from "../../components/HomePill";
import { leave, take } from "../../engine/handoff";
import { attachPlace, detachPlace, realmCanvas, realmHost, realmOn } from "../../engine/realm";
import { REALM_CONFIG } from "../realm";
import type { Hud } from "./engine";
import { loadHere } from "./save";

interface Toast {
  id: number;
  key: string;
  text: string;
  leaving: boolean;
}

const TITLE = "The moon | Addison Goolsbee";

const Moon: Component = () => {
  const navigate = useNavigate();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const handoff = take();
  const walkedIn = realmOn("moon");
  const resumed = !handoff && !walkedIn && !!loadHere();
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reducedMotion || handoff || walkedIn ? 0 : 1, ms: 900 });
  const [title, setTitle] = createSignal(!handoff && !walkedIn && !resumed);
  let root!: HTMLDivElement;
  const timers: number[] = [];
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  let toastId = 0;
  const previousTitle = document.title;

  const dropToast = (id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    later(() => setToasts((list) => list.filter((t) => t.id !== id)), 450);
  };

  onMount(() => {
    document.title = TITLE;
    const hud: Hud = {
      root,
      // Home has no canvas to dissolve a snapshot into, and the beacon leaves through a cyan fade.
      handoff: (route, h) => (route === "/" || h.edge === "beacon" ? navigate(route, { state: { handoff: h } }) : leave(navigate, route, h, realmCanvas()!)),
      toast(text, key = `t${toastId + 1}`) {
        const id = ++toastId;
        setToasts((list) => [...list.filter((t) => t.key !== key).slice(-2), { id, key, text, leaving: false }]);
        later(() => dropToast(id), 4200);
      },
      fade: (color, opacity, ms) => setFade({ color, opacity, ms }),
      started: () => setTitle(false),
    };
    attachPlace(REALM_CONFIG, "moon", navigate, hud, handoff);
    if (!handoff && !walkedIn) requestAnimationFrame(() => setFade({ color: "#05070f", opacity: 0, ms: reducedMotion ? 0 : resumed ? 600 : 1100 }));
    onCleanup(() => {
      timers.forEach(clearTimeout);
      detachPlace("moon");
      document.title = previousTitle;
    });
  });

  const stop = (e: Event) => e.stopPropagation();
  const pill = "press pointer-events-auto rounded-full font-semibold shadow-[0_2px_0_rgba(5,7,15,0.35),0_0_0_2px_rgba(5,7,15,0.35)]";

  return (
    <div ref={root} data-testid="moon-world" class="fixed inset-0 overflow-hidden pointer-events-none select-none font-display text-starlight" style={{ "-webkit-user-select": "none" }}>

      <div class="absolute inset-x-0 top-[40%] flex flex-col items-center pointer-events-none transition-opacity duration-500" style={{ opacity: title() ? 1 : 0 }}>
        <h1 class="text-6xl sm:text-8xl font-semibold tracking-tight text-moonlit motion-safe:animate-pop-in drop-shadow-[0_6px_30px_rgba(150,170,255,0.45)]">the moon</h1>
        <p class="mt-2 text-lg sm:text-xl text-starlight/70 motion-safe:animate-fade-in">population: you</p>
      </div>

      <div class="absolute top-0 inset-x-0 p-3 sm:p-5 flex items-start justify-between gap-2 pointer-events-none" on:pointerdown={stop}>
        <HomePill scene={() => realmHost()!} toward="moon" testid="moon-home" />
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
