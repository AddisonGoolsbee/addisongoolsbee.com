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
const BRIM: Pt[] = [[2, 44], [22, 62], [56, 72], [100, 76], [144, 72], [178, 62], [198, 44], [192, 56], [168, 76], [132, 86], [100, 89], [68, 86], [32, 76], [8, 56]];
const CROWN: Pt[] = [[36, 74], [42, 40], [54, 16], [76, 8], [100, 16], [124, 8], [146, 16], [158, 40], [164, 74]];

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
    view: [200, 100],
    draw: () => (
      <>
        {facet([[36, 74], [42, 40], [54, 16], [76, 8], [84, 30], [80, 77]], L[1])}
        {facet([[80, 77], [84, 30], [76, 8], [100, 16], [124, 8], [116, 30], [120, 77], [100, 78]], L[2])}
        {facet([[120, 77], [116, 30], [124, 8], [146, 16], [158, 40], [164, 74]], L[3])}
        {facet([[92, 13], [100, 16], [108, 13], [100, 34]], L[4])}
        {facet([[37, 62], [163, 62], [164, 74], [100, 78], [36, 74]], L[5])}
        {outline(CROWN)}
        {facet([[2, 44], [22, 62], [56, 72], [68, 86], [32, 76], [8, 56]], L[1])}
        {facet([[56, 72], [100, 76], [144, 72], [132, 86], [100, 89], [68, 86]], L[2])}
        {facet([[144, 72], [178, 62], [198, 44], [192, 56], [168, 76], [132, 86]], L[3])}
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
  hat: { left: 0.235, top: -0.03, width: 0.52 },
  cap: { left: 0.265, top: -0.06, width: 0.46 },
  cloud: { left: 0.28, top: -0.28, width: 0.44 },
  brows: { left: 0.355, top: 0.275, width: 0.26 },
  shades: { left: 0.336, top: 0.314, width: 0.29 },
  sparkles: { left: 0.05, top: 0.02, width: 0.9 },
};

const RIDER_CSS = new Set(["scale", "transform-origin", "filter"]);

type Box = { left: number; top: number; width: number; height: number };

const inside = (b: Box, aspect: number) => {
  if (!aspect) return { left: 0, top: 0, width: b.width, height: b.height };
  const width = Math.min(b.width, b.height * aspect);
  const height = width / aspect;
  return { left: (b.width - width) / 2, top: (b.height - height) / 2, width, height };
};

export function PortraitProps(props: { box: Box; aspect: number; front: boolean; delay: string }) {
  const face = () => inside(props.box, props.aspect);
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
      <div class="absolute" style={{ left: `${face().left}px`, top: `${face().top}px`, width: `${face().width}px`, height: `${face().height}px` }}>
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
    </div>
  );
}

export function FrontProps(props: { image?: HTMLImageElement }) {
  const [box, setBox] = createSignal<Box | null>(null);
  const [aspect, setAspect] = createSignal(0);
  createEffect(() => {
    const img = props.image;
    if (!img) return;
    const measure = () => {
      setBox({ left: img.offsetLeft, top: img.offsetTop, width: img.offsetWidth, height: img.offsetHeight });
      setAspect(img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(img);
    img.addEventListener("load", measure);
    measure();
    onCleanup(() => {
      ro.disconnect();
      img.removeEventListener("load", measure);
    });
  });
  const [twins, setTwins] = createSignal<Box[]>([]);
  createEffect(() => {
    box();
    if (!look().filters.includes("quad")) return setTwins([]);
    const frame = requestAnimationFrame(() =>
      setTwins([...(props.image?.parentElement?.querySelectorAll<HTMLImageElement>(":scope > img[data-twin]") ?? [])].map((t) => ({ left: t.offsetLeft, top: t.offsetTop, width: t.offsetWidth, height: t.offsetHeight }))),
    );
    onCleanup(() => cancelAnimationFrame(frame));
  });
  const cells = () => {
    const b = box();
    return b ? [b, ...twins()] : [];
  };
  return (
    <Show when={look().props.length}>
      <For each={cells()}>{(b, i) => <PortraitProps box={b} aspect={aspect()} front={i() === 0} delay="" />}</For>
    </Show>
  );
}
