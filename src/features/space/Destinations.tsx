import { useNavigate } from "@solidjs/router";
import { still } from "../../engine/handoff";
import { carryLock } from "../../engine/look/carry";
import { createEffect, createSignal, For, on, onCleanup, onMount, Show, type Component } from "solid-js";
import { Portal } from "solid-js/web";
import { changelogVisible } from "../../utils/state";
import { freeFor, holdTakeover } from "../../utils/takeover";
import { keys } from "../../secrets/keys";
import { bodies, departure, DESTINATION_KEY, DESTINATIONS, OPEN_TO_ALL, forgetTaps, knocked, knocks, setDeparture, setKnocked, setKnocks, setTapped, tapped, type Destination, type DestinationId } from "./destinations";

const worlds = import.meta.glob("../../worlds/*/index.tsx");
const prefetch = (d: Destination) => void worlds[`../../worlds${d.href}/index.tsx`]();

export const HEAL_AFTER = 8000;
export const HEAL_STEP = 1200;

const Destinations: Component = () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const navigate = useNavigate();
  const [focused, setFocused] = createSignal<DestinationId | null>(null);
  const [travelling, setTravelling] = createSignal<DestinationId | null>(null);
  const anchors: Partial<Record<DestinationId, HTMLAnchorElement>> = {};
  let veil!: HTMLDivElement;
  let dusk!: HTMLDivElement;

  holdTakeover("travel", () => travelling() !== null);
  const open = () => !changelogVisible() && freeFor("travel");
  const allowed = (id: DestinationId) => OPEN_TO_ALL.has(id) || keys().has(DESTINATION_KEY[id]);

  const place = () => {
    for (const d of DESTINATIONS) {
      const body = bodies()[d.id];
      const anchor = anchors[d.id];
      if (!body || !anchor) continue;
      const box = body.el.getBoundingClientRect();
      const r = Math.max(18, body.el.offsetWidth * body.reach);
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      Object.assign(anchor.style, { left: `${cx - r}px`, top: `${cy - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
    }
  };

  let raf = 0;
  const loop = () => {
    place();
    raf = requestAnimationFrame(loop);
  };
  const follow = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (focused() && !document.hidden) loop();
  };
  createEffect(on(focused, follow));

  createEffect(
    on(tapped, (id) => {
      if (!id) return;
      prefetch(DESTINATIONS.find((d) => d.id === id)!);
      const t = setTimeout(() => setTapped(null), 1600);
      onCleanup(() => clearTimeout(t));
    }),
  );

  let calmDown = 0;
  const heal = (id: DestinationId) => {
    const n = (knocks()[id] ?? 0) - 1;
    setKnocks(n > 0 ? { [id]: n } : {});
    if (n > 0) calmDown = window.setTimeout(() => heal(id), HEAL_STEP);
  };
  const knock = (d: Destination) => {
    if (travelling() || !open() || !allowed(d.id)) return;
    const n = (knocks()[d.id] ?? 0) + 1;
    setKnocks({ [d.id]: n });
    clearTimeout(calmDown);
    if (n >= d.knocks!) return void fly(d);
    calmDown = window.setTimeout(() => heal(d.id), HEAL_AFTER);
  };
  const press = (d: Destination) => (d.knocks ? knock(d) : void fly(d));

  const fly = async (d: Destination) => {
    const body = bodies()[d.id];
    if (!body || travelling() || !open() || !allowed(d.id)) return;
    prefetch(d);
    if (d.lock) carryLock(d.href);
    setTravelling(d.id);
    const box = body.el.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const r = body.el.offsetWidth * body.reach;
    const far = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy)) + 40;
    veil.style.background = `radial-gradient(circle at ${cx}px ${cy}px, ${d.glow} 0, ${d.core} ${far * 0.3}px, #05070f ${far * 0.85}px)`;
    veil.style.display = "block";
    const sky = document.querySelector<HTMLElement>(".sky")!;
    if (calm) {
      await veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out", fill: "forwards" }).finished;
    } else {
      sky.style.transformOrigin = `${cx}px ${cy}px`;
      sky.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(0.96)", offset: 0.2 },
          { transform: "scale(2.8)", opacity: 0.35 },
        ],
        { duration: 760, easing: "cubic-bezier(.55,0,.7,.25)", fill: "forwards" },
      );
      dusk.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 760, easing: "ease-in", fill: "forwards" });
      await veil.animate(
        [
          { clipPath: `circle(${r}px at ${cx}px ${cy}px)`, opacity: 0 },
          { clipPath: `circle(${r * 0.85}px at ${cx}px ${cy}px)`, opacity: 1, offset: 0.22 },
          { clipPath: `circle(${far}px at ${cx}px ${cy}px)`, opacity: 1 },
        ],
        { duration: 760, easing: "cubic-bezier(.6,0,.35,1)", fill: "forwards" },
      ).finished;
    }
    navigate(d.href, { state: { handoff: still(`home-${d.id}`) } });
  };

  createEffect(
    on(knocked, (id) => {
      if (!id) return;
      setKnocked(null);
      knock(DESTINATIONS.find((d) => d.id === id)!);
    }),
  );

  createEffect(
    on(departure, (id) => {
      if (!id) return;
      setDeparture(null);
      void fly(DESTINATIONS.find((d) => d.id === id)!);
    }),
  );

  onMount(() => {
    document.addEventListener("visibilitychange", follow);
    onCleanup(() => {
      cancelAnimationFrame(raf);
      clearTimeout(calmDown);
      document.removeEventListener("visibilitychange", follow);
      forgetTaps();
    });
  });

  return (
    <Portal mount={document.body}>
      <div data-testid="destinations" class="pointer-events-none fixed inset-0 z-[2700] print:hidden">
        <For each={DESTINATIONS}>
          {(d) => (
            <Show when={bodies()[d.id] && allowed(d.id)}>
              <a
                ref={(anchor) => (anchors[d.id] = anchor)}
                href={d.href}
                data-testid={`destination-${d.id}`}
                aria-label={d.title}
                tabIndex={open() ? 0 : -1}
                aria-hidden={!open()}
                class="absolute left-0 top-0 rounded-full outline-none transition-shadow duration-200 focus-visible:shadow-[0_0_0_3px_#05070f,0_0_0_6px_#ffcf3f,0_0_28px_6px_rgba(255,207,63,0.45)]"
                onFocus={() => {
                  place();
                  setFocused(d.id);
                  prefetch(d);
                }}
                onBlur={() => setFocused(null)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  press(d);
                }}
                onClick={(e) => {
                  e.preventDefault();
                  press(d);
                }}
              />
            </Show>
          )}
        </For>
        <div ref={veil} data-testid="destination-veil" class="pointer-events-auto fixed inset-0 hidden">
          <div ref={dusk} class="absolute inset-0 bg-[#05070f] opacity-0" />
        </div>
      </div>
    </Portal>
  );
};

export default Destinations;
