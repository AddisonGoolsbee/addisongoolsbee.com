import { createEffect, For, on, Show, type Component } from "solid-js";
import { palette } from "../palette";
import { snapshot } from "../pocket/live";
import { highFivePress, myHighFives, stepId } from "../secrets/spots/highfives";

const EVERY = 10_000;

const STARS: [number, number][] = [
  [42, 118],
  [62, 118],
  [35, 96],
  [69, 96],
  [33, 84],
  [17, 66],
  [7, 48],
  [40, 56],
  [36, 20],
  [52, 52],
  [52, 8],
  [63, 55],
  [68, 17],
  [74, 62],
  [86, 36],
];
const LINES: [number, number][] = [
  [0, 2],
  [1, 3],
  [0, 1],
  [2, 4],
  [4, 5],
  [5, 6],
  [2, 7],
  [7, 8],
  [9, 10],
  [11, 12],
  [13, 14],
  [7, 9],
  [9, 11],
  [11, 13],
  [13, 3],
];
const PHI = 0.618034;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function shoot(sky: HTMLElement) {
  const w = sky.clientWidth;
  const h = sky.clientHeight;
  const el = document.createElement("span");
  el.className = "shooting-star";
  el.dataset.testid = "shooting-star";
  const len = 60 + Math.random() * 60;
  const angle = 18 + Math.random() * 22;
  Object.assign(el.style, { left: `${Math.random() * w * 0.7}px`, top: `${Math.random() * h * 0.45}px`, width: `${len}px`, rotate: `${angle}deg` });
  sky.append(el);
  const run = Math.min(w, 260 + Math.random() * 220);
  const rad = (angle * Math.PI) / 180;
  el.animate(
    [
      { translate: "0 0", opacity: 0 },
      { opacity: 1, offset: 0.2 },
      { translate: `${Math.cos(rad) * run}px ${Math.sin(rad) * run}px`, opacity: 0 },
    ],
    { duration: 650, easing: "cubic-bezier(.3,.6,.4,1)" },
  ).onfinish = () => el.remove();
}

const HandSky: Component = () => {
  let svg: SVGSVGElement | undefined;
  let sky: HTMLDivElement | undefined;
  const has = (n: number) => snapshot().found.includes(stepId(n));
  const golden = () => has(10_000);
  const extra = () => (golden() ? Math.max(0, Math.floor(myHighFives() / EVERY) - 1) : 0);
  const extraStar = (k: number): [number, number] => {
    const [a, b] = LINES[k % LINES.length];
    const t = 0.2 + 0.6 * (((k + 1) * PHI) % 1);
    return [STARS[a][0] + (STARS[b][0] - STARS[a][0]) * t, STARS[a][1] + (STARS[b][1] - STARS[a][1]) * t];
  };
  const ink = () => (golden() ? palette.gold : palette.starlight);

  createEffect(
    on(
      highFivePress,
      () => {
        if (calm()) return;
        if (has(2000) && sky) shoot(sky);
        if (golden() && svg) svg.animate([{ scale: 1 }, { scale: 1.08, offset: 0.3 }, { scale: 1 }], { duration: 420, easing: "ease-out" });
      },
      { defer: true },
    ),
  );

  return (
    <div ref={sky} class="absolute inset-0">
      <Show when={has(500)}>
        <svg ref={svg} data-testid="hand-constellation" data-gold={golden() ? "" : undefined} class="hand-constellation" viewBox="-2 0 98 126" aria-hidden="true">
          <For each={LINES}>{([a, b]) => <line x1={STARS[a][0]} y1={STARS[a][1]} x2={STARS[b][0]} y2={STARS[b][1]} stroke={ink()} stroke-opacity={golden() ? 0.55 : 0.3} stroke-width="1.1" stroke-linecap="round" />}</For>
          <For each={STARS}>{([x, y]) => <circle cx={x} cy={y} r="2.6" fill={ink()} />}</For>
          <For each={Array.from({ length: extra() }, (_, k) => extraStar(k))}>{([x, y]) => <circle data-gold-star cx={x} cy={y} r="1.7" fill={palette.gold} />}</For>
        </svg>
      </Show>
    </div>
  );
};

export default HandSky;
