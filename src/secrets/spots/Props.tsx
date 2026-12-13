import { createEffect, createSignal, For, onCleanup, Show, type JSX } from "solid-js";
import { palette, ramps } from "../../palette";
import { look, type PropId } from "../look";
import { portraitCss } from "../render";

type Pt = [number, number];
const pts = (p: Pt[]) => p.map(([x, y]) => `${x},${y}`).join(" ");
const facet = (p: Pt[], fill: string) => <polygon points={pts(p)} fill={fill} stroke={fill} stroke-width="0.6" stroke-linejoin="round" />;
const outline = (p: Pt[]) => (
  <polygon points={pts(p)} fill="none" stroke={palette.ink} stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
);

const L = ramps.leather;
const BRIM: Pt[] = [[4, 54], [28, 72], [62, 82], [100, 86], [138, 82], [172, 72], [196, 54], [188, 74], [160, 94], [100, 104], [40, 94], [12, 74]];
const CROWN: Pt[] = [[56, 90], [58, 48], [66, 28], [84, 18], [100, 26], [116, 18], [134, 28], [142, 48], [144, 90]];

const SKULL: Pt[] = [[40, 46], [160, 46], [158, 84], [100, 96], [42, 84]];
const BOARD: Pt[] = [[4, 34], [100, 8], [196, 34], [196, 39], [100, 65], [4, 39]];
const TASSEL: Pt[] = [[164, 86], [176, 86], [181, 112], [159, 112]];

const PIXEL_SHADES = [
  "11111111111111111111111111111111",
  "00111111111111111111111111111100",
  "00112211111111000011221111111100",
  "00011122111110000001112211111000",
  "00001111111000000000011111110000",
];

const ART: Record<PropId, { view: [number, number]; draw: () => JSX.Element }> = {
  hat: {
    view: [200, 110],
    draw: () => (
      <>
        {facet([[56, 90], [58, 48], [66, 28], [84, 18], [92, 32], [90, 91]], L[1])}
        {facet([[90, 91], [92, 32], [84, 18], [100, 26], [116, 18], [108, 32], [110, 91], [100, 92]], L[2])}
        {facet([[110, 91], [108, 32], [116, 18], [134, 28], [142, 48], [144, 90]], L[3])}
        {facet([[92, 32], [100, 26], [108, 32], [100, 46]], L[4])}
        {facet([[57, 72], [143, 72], [144, 86], [100, 90], [56, 86]], L[5])}
        {outline(CROWN)}
        {facet([[4, 54], [28, 72], [62, 82], [40, 94], [12, 74]], L[1])}
        {facet([[62, 82], [100, 86], [138, 82], [160, 94], [100, 104], [40, 94]], L[2])}
        {facet([[138, 82], [172, 72], [196, 54], [188, 74], [160, 94]], L[3])}
        {outline(BRIM)}
      </>
    ),
  },
  cap: {
    view: [200, 120],
    draw: () => (
      <>
        {facet([[40, 46], [100, 52], [100, 96], [42, 84]], palette.night)}
        {facet([[100, 52], [160, 46], [158, 84], [100, 96]], palette.abyss)}
        {outline(SKULL)}
        {facet(BOARD, palette.abyss)}
        {facet([[4, 34], [100, 8], [100, 60]], palette.dusk)}
        {facet([[100, 8], [196, 34], [100, 60]], palette.night)}
        {outline(BOARD)}
        {facet([[100, 30], [106, 34], [100, 38], [94, 34]], palette.gold)}
        <polyline points="100,34 168,41 171,46 171,88" fill="none" stroke={palette["gold-lo"]} stroke-width="2.6" stroke-linejoin="round" />
        {facet([[164, 86], [171, 86], [170, 112], [159, 112]], palette["gold-hi"])}
        {facet([[171, 86], [176, 86], [181, 112], [170, 112]], palette["gold-lo"])}
        {outline(TASSEL)}
      </>
    ),
  },
  shades: {
    view: [32, 5],
    draw: () => (
      <g shape-rendering="crispEdges">
        {PIXEL_SHADES.flatMap((row, y) =>
          [...row].map((c, x) => (c === "0" ? null : <rect x={x} y={y} width="1.02" height="1.02" fill={c === "2" ? palette.starlight : palette.ink} />)),
        )}
      </g>
    ),
  },
  brows: {
    view: [100, 20],
    draw: () => <path d="M4 4 L40 16 L38 19 L2 8 Z M96 4 L60 16 L62 19 L98 8 Z" fill="#3b2a1d" />,
  },
  sparkles: {
    view: [100, 100],
    draw: () => (
      <>
        {[
          [8, 20, 7],
          [90, 14, 6],
          [96, 60, 8],
          [4, 70, 5],
          [50, 2, 5],
        ].map(([x, y, r]) => (
          <path d={`M${x} ${y - r} L${x + r / 3} ${y - r / 3} L${x + r} ${y} L${x + r / 3} ${y + r / 3} L${x} ${y + r} L${x - r / 3} ${y + r / 3} L${x - r} ${y} L${x - r / 3} ${y - r / 3} Z`} fill={palette.gold} />
        ))}
      </>
    ),
  },
  cloud: {
    view: [120, 80],
    draw: () => (
      <>
        <path d="M24 44 Q8 44 8 32 Q8 20 24 20 Q28 4 48 6 Q62 -4 76 8 Q98 4 102 24 Q116 26 114 38 Q112 46 100 46 Z" fill="#8a93ad" />
        {[30, 50, 70, 90].map((x, i) => (
          <path d={`M${x} ${54 + (i % 2) * 6} l-3 10`} stroke="#6fa8ff" stroke-width="3" stroke-linecap="round" />
        ))}
      </>
    ),
  },
};

const PLACE: Record<PropId, { left: number; top: number; width: number }> = {
  hat: { left: 0.17, top: -0.17, width: 0.66 },
  cap: { left: 0.16, top: -0.16, width: 0.67 },
  cloud: { left: 0.26, top: -0.3, width: 0.48 },
  brows: { left: 0.37, top: 0.27, width: 0.24 },
  shades: { left: 0.315, top: 0.31, width: 0.32 },
  sparkles: { left: 0.05, top: 0.02, width: 0.9 },
};

const RIDER_CSS = new Set(["scale", "transform-origin", "filter"]);

type Box = { left: number; top: number; width: number; height: number };

export function PortraitProps(props: { box: Box; front: boolean; delay: string }) {
  const css = () =>
    Object.entries(portraitCss(look().filters))
      .filter(([k]) => RIDER_CSS.has(k))
      .map(([k, v]) => `${k}: ${v};`)
      .join(" ");
  return (
    <div
      data-rides=""
      aria-hidden="true"
      class="absolute pointer-events-none print:hidden"
      style={`left: ${props.box.left}px; top: ${props.box.top}px; width: ${props.box.width}px; height: ${props.box.height}px; ${props.delay} ${css()}`}
    >
      <For each={look().props}>
        {(id) => (
          <svg
            data-testid={props.front ? `prop-${id}` : undefined}
            viewBox={`0 0 ${ART[id].view[0]} ${ART[id].view[1]}`}
            class="absolute overflow-visible"
            style={{ left: `${PLACE[id].left * 100}%`, top: `${PLACE[id].top * 100}%`, width: `${PLACE[id].width * 100}%`, "aspect-ratio": `${ART[id].view[0]} / ${ART[id].view[1]}` }}
          >
            {ART[id].draw()}
          </svg>
        )}
      </For>
    </div>
  );
}

export function FrontProps(props: { image?: HTMLImageElement }) {
  const [box, setBox] = createSignal<Box | null>(null);
  createEffect(() => {
    const img = props.image;
    if (!img) return;
    const measure = () => setBox({ left: img.offsetLeft, top: img.offsetTop, width: img.offsetWidth, height: img.offsetHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(img);
    img.addEventListener("load", measure);
    measure();
    onCleanup(() => {
      ro.disconnect();
      img.removeEventListener("load", measure);
    });
  });
  const cells = () => {
    const b = box();
    const grid = props.image?.parentElement;
    if (!b || !grid || !look().filters.includes("quad")) return b ? [b] : [];
    const [w, h] = [grid.clientWidth / 2, grid.clientHeight / 2];
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => ({ ...b, left: b.left + x * w, top: b.top + y * h }));
  };
  return (
    <Show when={look().props.length}>
      <For each={cells()}>{(b, i) => <PortraitProps box={b} front={i() === 0} delay="" />}</For>
    </Show>
  );
}
