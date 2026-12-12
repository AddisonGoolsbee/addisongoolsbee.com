import { A, useLocation } from "@solidjs/router";
import { For, onCleanup, onMount, Show, type Component } from "solid-js";
import Starfield from "../components/Starfield";
import { useCanonical } from "../utils/canonical";
import { take } from "../engine/handoff";
import ClaimTag from "../worlds/lost/tag";
import { keys, type Key } from "../secrets/keys";
import { speak } from "../secrets/speak";

type Point = [number, number];

const ring = (count: number, radius: number, turn: number, wobble: number[]): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const a = turn + (i / count) * Math.PI * 2;
    const r = radius * wobble[i % wobble.length];
    return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r];
  });

const outer = ring(10, 46, -0.3, [1, 0.96, 1.02, 0.97, 1, 0.95, 1.01, 0.98, 1, 0.96]);
const inner = ring(5, 25, 0.05, [1, 0.9, 1.08, 0.94, 1.02]);
const center: Point = [47, 46];

const faces: Point[][] = [
  ...inner.map((p, i) => [center, p, inner[(i + 1) % 5]]),
  ...inner.flatMap((p, i) => [
    [p, outer[2 * i], outer[2 * i + 1]],
    [p, outer[2 * i + 1], outer[(2 * i + 2) % 10]],
    [p, outer[(2 * i + 2) % 10], inner[(i + 1) % 5]],
  ]),
];

const LIGHT: Point = [-0.62, -0.78];
const lit = [255, 241, 201];
const shade = [118, 112, 150];
const craters = new Set([3, 9, 14]);

const tone = (face: Point[], i: number) => {
  const cx = face.reduce((s, p) => s + p[0], 0) / 3 - 50;
  const cy = face.reduce((s, p) => s + p[1], 0) / 3 - 50;
  const facing = (cx * LIGHT[0] + cy * LIGHT[1]) / Math.max(1, Math.hypot(cx, cy));
  const k = Math.min(1, Math.max(0, 0.62 + facing * 0.42 - (craters.has(i) ? 0.22 : 0) + ((i * 37) % 7) * 0.012));
  return `rgb(${lit.map((c, j) => Math.round(shade[j] + (c - shade[j]) * k)).join(",")})`;
};

const MoonZero: Component = () => {
  let el!: SVGSVGElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let spin = 0;

  const boop = () => {
    if (calm) return;
    spin += 1;
    el.animate(
      [
        { transform: `rotate(${(spin - 1) * 72}deg) scale(1)` },
        { transform: `rotate(${spin * 72 - 18}deg) scale(0.86, 1.1)`, offset: 0.3 },
        { transform: `rotate(${spin * 72}deg) scale(1)` },
      ],
      { duration: 700, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "forwards" },
    );
  };

  let moonlet!: HTMLSpanElement;
  onMount(() => {
    if (calm) return;
    const orbit = moonlet.animate([{ offsetDistance: "0%" }, { offsetDistance: "100%" }], { duration: 5200, iterations: Infinity });
    onCleanup(() => orbit.cancel());
  });

  return (
    <span class="relative mx-1 sm:mx-3 h-[0.82em] w-[0.82em] shrink-0">
      <svg viewBox="-20 -20 140 140" class="pointer-events-none absolute -inset-[20%] h-[140%] w-[140%] -rotate-12" aria-hidden="true">
        <ellipse cx="50" cy="50" rx="68" ry="22" fill="none" stroke="#e8edff" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="2 5" />
      </svg>
      <button
        type="button"
        aria-label="Boop the moon"
        data-testid="not-found-moon"
        class="relative h-full w-full rounded-full outline-none focus-visible:ring-4 focus-visible:ring-gold/70 [-webkit-tap-highlight-color:transparent]"
        onClick={boop}
      >
        <svg ref={el} viewBox="0 0 100 100" class="h-full w-full drop-shadow-[0_0_28px_rgba(255,241,201,0.35)]" aria-hidden="true">
          <For each={faces}>
            {(face, i) => <polygon points={face.map((p) => p.join(",")).join(" ")} fill={tone(face, i())} stroke={tone(face, i())} stroke-width="0.6" stroke-linejoin="round" />}
          </For>
        </svg>
      </button>
      <span class="pointer-events-none absolute inset-0 -rotate-12" aria-hidden="true">
        <span
          ref={moonlet}
          class="absolute left-0 top-0 h-[0.09em] w-[0.09em] rounded-full bg-gold shadow-[0_0_12px_rgba(255,207,63,0.8)]"
          style={{ "offset-path": "path('M -0.17em 0.41em a 0.58em 0.19em 0 1 0 1.16em 0 a 0.58em 0.19em 0 1 0 -1.16em 0')", "offset-distance": "12%" }}
        />
      </span>
    </span>
  );
};

const Bobbing: Component<{ children: string; delay: number }> = (props) => {
  let el!: HTMLSpanElement;
  onMount(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bob = el.animate([{ transform: "translateY(0) rotate(-2deg)" }, { transform: "translateY(-0.06em) rotate(2deg)" }], {
      duration: 2600,
      delay: props.delay,
      direction: "alternate",
      iterations: Infinity,
      easing: "ease-in-out",
    });
    onCleanup(() => bob.cancel());
  });
  return (
    <span ref={el} class="inline-block">
      {props.children}
    </span>
  );
};

const TRIES: { key?: Key; href: string; label: string }[] = [
  { href: "/projects", label: "projects" },
  { key: "moon", href: "/moon", label: "the moon" },
  { key: "arcade", href: "/arcade", label: "the arcade" },
];

const NotFound: Component = () => {
  useCanonical();
  const location = useLocation();
  const arrival = take();
  const tries = () => TRIES.filter((t) => !t.key || keys().has(t.key));
  onMount(() => {
    try {
      void speak(decodeURIComponent(location.pathname.slice(1)));
    } catch {}
  });
  onMount(() => {
    const title = document.title;
    document.title = "Lost in space · Addison Goolsbee";
    onCleanup(() => (document.title = title));
  });

  return (
    <main data-testid="not-found" class="sky relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden px-6 py-16 text-center text-starlight">
      <Starfield />
      <div class="relative flex flex-col items-center animate-pop-in">
        <p
          aria-label="404"
          class="flex items-center font-display text-[7.5rem] sm:text-[11rem] font-semibold leading-none text-moonlit drop-shadow-[0_6px_24px_rgba(0,0,0,0.5)]"
        >
          <Bobbing delay={0}>4</Bobbing>
          <MoonZero />
          <span class="relative inline-block">
            <Bobbing delay={-1300}>4</Bobbing>
            <ClaimTag returned={arrival?.edge === "claim-tag"} />
          </span>
        </p>
        <h1 class="mt-6 font-display text-3xl sm:text-4xl font-semibold text-moonlit">Lost in space</h1>
        <p class="mt-3 max-w-lg text-base sm:text-lg text-starlight/75">
          There's nothing at{" "}
          <code class="rounded-md bg-white/10 px-1.5 py-0.5 font-sans text-[0.92em] text-seafoam break-all">{location.pathname}</code>. It must have
          drifted out of orbit.
        </p>
        <Show when={localStorage.getItem("met-troll")}>
          {(note) => (
            <p data-testid="troll-graffiti" class="mb-6 -rotate-3 font-display text-xl text-[#ff5a3c]">
              {note()}
            </p>
          )}
        </Show>
        <A href="/" data-testid="not-found-home" class="press press-gold mt-9 rounded-full px-8 pt-2 pb-2.5 font-display text-xl sm:text-2xl font-semibold text-ink">
          Take me home
        </A>
        <Show when={tries().length}>
          <p class="mt-7 text-sm sm:text-base text-starlight/60">
            or try{" "}
            <For each={tries()}>
              {(t, i) => (
                <>
                  {i() === 0 ? "" : i() === tries().length - 1 ? " or " : ", "}
                  <A href={t.href} class="font-semibold text-seafoam underline decoration-2 underline-offset-[3px] decoration-seafoam/40 hover:decoration-seafoam">
                    {t.label}
                  </A>
                </>
              )}
            </For>
          </p>
        </Show>
      </div>
    </main>
  );
};

export default NotFound;
