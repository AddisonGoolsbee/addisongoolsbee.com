import { useNavigate } from "@solidjs/router";
import { createEffect, createSignal, For, on, onCleanup, onMount, Show, type Component } from "solid-js";
import { Portal } from "solid-js/web";
import { changelogVisible } from "../../utils/state";
import { freeFor, holdTakeover } from "../../utils/takeover";
import { bodies, departure, DESTINATIONS, forgetTaps, hovered, setDeparture, setTapped, tapped, type Destination, type DestinationId } from "./destinations";

const worlds = import.meta.glob("../../worlds/*/index.tsx");
const prefetch = (d: Destination) => void worlds[`../../worlds${d.href}/index.tsx`]();

const INTRO_AT = 2200;
const INTRO_STEP = 260;
const INTRO_HOLD = 2600;
const INTRO_SOLO = 1500;
const EDGE = 8;
const GAP = 12;
const CONTROLS = ".navbarButton, img[alt=logo]";
const CARD = "[data-testid=blurb]";

type Side = "above" | "below" | "left" | "right";
const SIDES: Side[] = ["above", "below", "left", "right"];
type Rect = { x: number; y: number; w: number; h: number };
type Obstacle = Rect & { weight: number };
type Spot = { anchor: HTMLAnchorElement; chip: HTMLSpanElement; tail: HTMLSpanElement; side?: Side };

let introduced = false;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

function chipAt(side: Side, cx: number, cy: number, r: number, w: number, h: number): Rect {
  const x = side === "left" ? cx - r - GAP - w : side === "right" ? cx + r + GAP : clamp(cx - w / 2, EDGE, window.innerWidth - EDGE - w);
  const y = side === "above" ? cy - r - GAP - h : side === "below" ? cy + r + GAP : clamp(cy - h / 2, EDGE, window.innerHeight - EDGE - h);
  return { x, y, w, h };
}

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const rects = (selector: string, weight: number): Obstacle[] =>
  Array.from(document.querySelectorAll(selector), (el) => {
    const b = el.getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height, weight };
  });

function cost(chip: Rect, blocked: Obstacle[]) {
  const inside = overlap(chip, { x: EDGE, y: EDGE, w: window.innerWidth - 2 * EDGE, h: window.innerHeight - 2 * EDGE });
  return (chip.w * chip.h - inside) * 8 + blocked.reduce((sum, b) => sum + overlap(chip, b) * b.weight, 0);
}

const Destinations: Component = () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const navigate = useNavigate();
  const [focused, setFocused] = createSignal<DestinationId | null>(null);
  const [intro, setIntro] = createSignal<DestinationId[]>([]);
  const [travelling, setTravelling] = createSignal<DestinationId | null>(null);
  const spots: Partial<Record<DestinationId, Spot>> = {};
  let veil!: HTMLDivElement;
  let dusk!: HTMLDivElement;

  holdTakeover("travel", () => travelling() !== null);
  const open = () => !changelogVisible() && freeFor("travel");
  const shown = (id: DestinationId) =>
    travelling() === id || (open() && (hovered() === id || focused() === id || tapped() === id || intro().includes(id)));
  const anyShown = () => DESTINATIONS.some((d) => shown(d.id));

  const place = () => {
    const discs = DESTINATIONS.flatMap((d) => {
      const body = bodies()[d.id];
      const spot = spots[d.id];
      if (!body || !spot) return [];
      const box = body.el.getBoundingClientRect();
      const r = Math.max(18, body.el.offsetWidth * body.reach);
      return [{ d, spot, r, cx: box.left + box.width / 2, cy: box.top + box.height / 2 }];
    });
    const blocked = [...rects(CONTROLS, 6), ...rects(CARD, 1)];
    for (const { d, spot, r, cx, cy } of discs) {
      Object.assign(spot.anchor.style, { left: `${cx - r}px`, top: `${cy - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
      const w = spot.chip.offsetWidth;
      const h = spot.chip.offsetHeight;
      const at = (side: Side) => chipAt(side, cx, cy, r, w, h);
      const others = [...blocked, ...discs.filter((o) => o.d !== d).map((o) => ({ x: o.cx - o.r, y: o.cy - o.r, w: 2 * o.r, h: 2 * o.r, weight: 3 }))];
      if (!spot.side || !shown(d.id)) spot.side = SIDES.reduce((best, side) => (cost(at(side), others) < cost(at(best), others) ? side : best));
      const chip = at(spot.side);
      if (shown(d.id)) blocked.push({ ...chip, weight: 3 });
      const vertical = spot.side === "above" || spot.side === "below";
      const tx = vertical ? clamp(cx - chip.x, 16, w - 16) : spot.side === "left" ? w : 0;
      const ty = vertical ? (spot.side === "above" ? h : 0) : clamp(cy - chip.y, 14, h - 14);
      Object.assign(spot.chip.style, { left: `${chip.x - (cx - r)}px`, top: `${chip.y - (cy - r)}px`, transformOrigin: `${tx}px ${ty}px` });
      Object.assign(spot.tail.style, { left: `${tx - 6}px`, top: `${ty - 6}px` });
    }
  };

  const replace = () => {
    for (const spot of Object.values(spots)) spot.side = undefined;
    place();
  };

  let raf = 0;
  const loop = () => {
    place();
    raf = requestAnimationFrame(loop);
  };
  createEffect(() => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (anyShown() && !document.hidden) loop();
  });
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (anyShown() && !document.hidden) loop();
  };

  createEffect(
    on(tapped, (id) => {
      if (!id) return;
      prefetch(DESTINATIONS.find((d) => d.id === id)!);
      const t = setTimeout(() => setTapped(null), 1600);
      onCleanup(() => clearTimeout(t));
    }),
  );

  const fly = async (d: Destination) => {
    const body = bodies()[d.id];
    if (!body || travelling() || !open()) return;
    prefetch(d);
    setTravelling(d.id);
    place();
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
    navigate(d.href);
  };

  createEffect(
    on(departure, (id) => {
      if (!id) return;
      setDeparture(null);
      void fly(DESTINATIONS.find((d) => d.id === id)!);
    }),
  );

  onMount(() => {
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", replace);
    const solo = window.matchMedia("(pointer: coarse)").matches;
    const timers = introduced ? [] : DESTINATIONS.map((d, i) =>
      setTimeout(() => setIntro((all) => (solo ? [d.id] : [...all, d.id])), INTRO_AT + i * (solo ? INTRO_SOLO : INTRO_STEP)),
    );
    if (!introduced) timers.push(setTimeout(() => setIntro([]), INTRO_AT + (solo ? DESTINATIONS.length * INTRO_SOLO : INTRO_HOLD + DESTINATIONS.length * INTRO_STEP)));
    introduced = true;
    onCleanup(() => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", replace);
      forgetTaps();
    });
  });

  return (
    <Portal mount={document.body}>
      <div data-testid="destinations" class="pointer-events-none fixed inset-0 z-[2700] print:hidden">
        <For each={DESTINATIONS}>
          {(d) => (
            <Show when={bodies()[d.id]}>
              <a
                ref={(anchor) => (spots[d.id] = { ...(spots[d.id] as Spot), anchor })}
                href={d.href}
                data-testid={`destination-${d.id}`}
                data-shown={String(shown(d.id))}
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
                  void fly(d);
                }}
                onClick={(e) => {
                  e.preventDefault();
                  void fly(d);
                }}
              >
                <span
                  ref={(chip) => (spots[d.id] = { ...(spots[d.id] as Spot), chip })}
                  class="absolute block w-max max-w-[15rem] rounded-2xl bg-moonlit px-3.5 pt-1.5 pb-2 text-left shadow-float"
                  classList={{
                    "transition-[transform,opacity] duration-[450ms] ease-spring": !calm,
                    "transition-opacity duration-200": calm,
                    "opacity-100 scale-100": shown(d.id),
                    "opacity-0 scale-75": !shown(d.id) && !calm,
                    "opacity-0": !shown(d.id) && calm,
                  }}
                >
                  <span
                    ref={(tail) => (spots[d.id] = { ...(spots[d.id] as Spot), tail })}
                    class="absolute h-3 w-3 rotate-45 rounded-[3px] bg-moonlit"
                  />
                  <span class="relative flex items-center gap-1.5 font-display text-[15px] font-semibold leading-tight text-ink">
                    <span class="h-2 w-2 shrink-0 rounded-full" style={{ background: d.core, "box-shadow": `0 0 8px ${d.glow}` }} />
                    {d.title}
                    <span class="text-turquoise" aria-hidden="true">
                      →
                    </span>
                  </span>
                  <span class="relative mt-0.5 block font-sans text-xs leading-snug text-muted">{d.line}</span>
                </span>
              </a>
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
