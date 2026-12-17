import { For } from "solid-js";
import { palette, ramps } from "../../palette";
import { ARM, FINGER_LIT, FINGER_SHADE, FINGERS, GAP, HIT, MID_X, NAILS, PALM, PALM_LIT, PALM_SHADE, SIZE, THUMB, THUMB_LIT, THUMB_NAIL, TILT, WRIST, WRIST_Y, angles, elbow, touch, type Piece, type Shape, type Side } from "./hands";

const FRAME = 160;
const STEPS = 80;
const LABELS = ["palm", "fingers", "palm", "fingers"];
const SPARK = "0,-9 3,-3 9,0 3,3 0,9 -3,3 -9,0 -3,-3";
const SPARK_AT = HIT.map((t) => touch(t).at);

const swing = (name: string, side: Side) => {
  const frames = Array.from({ length: STEPS + 1 }, (_, i) => {
    const deg = angles(i / STEPS)[side === 1 ? "right" : "left"];
    return `${((100 * i) / STEPS).toFixed(2)}% { transform: rotate(${deg.toFixed(3)}deg); }`;
  });
  return `@keyframes ${name} { ${frames.join(" ")} }`;
};

const origin = (side: Side) => {
  const [x, y] = elbow(side);
  return `transform-box: view-box; transform-origin: ${x.toFixed(2)}px ${y.toFixed(2)}px;`;
};

const css = (period: number) => `
.qc { --qc: ${period}ms; }
.qc-left { ${origin(-1)} animation: qc-left var(--qc) linear infinite; }
.qc-right { ${origin(1)} animation: qc-right var(--qc) linear infinite; }
.qc-spark, .qc-beat { animation: var(--qc) linear infinite; animation-delay: calc(var(--qc) * var(--at) - var(--qc) * 0.05); }
.qc-spark { animation-name: qc-spark; transform: scale(0); transform-box: fill-box; transform-origin: center; }
.qc-beat { animation-name: qc-beat; }
${swing("qc-left", -1)}
${swing("qc-right", 1)}
@keyframes qc-spark { 0%, 4% { transform: scale(0); } 5% { transform: scale(1.15); } 11% { transform: scale(0.9); } 16%, 100% { transform: scale(0); } }
@keyframes qc-beat { 0%, 4% { fill: ${palette["moonlit-hi"]}; } 5%, 17% { fill: ${palette.gold}; } 21%, 100% { fill: ${palette["moonlit-hi"]}; } }
@media (prefers-reduced-motion: reduce) {
  .qc-left, .qc-right, .qc-spark, .qc-beat { animation: none; }
}
`;

const pts = (shape: Shape) => shape.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
const fill = (shape: Shape, tone: string) => <polygon points={pts(shape)} fill={tone} stroke={tone} stroke-width="0.6" stroke-linejoin="round" />;
const skin = (piece: Piece, tone: string, width: number, ...marks: [Shape, string][]) => (
  <>
    {fill(piece.fill, tone)}
    <For each={marks}>{([shape, mark]) => fill(shape, mark)}</For>
    <For each={piece.lines}>{(line) => <polyline points={pts(line)} fill="none" stroke={palette.ink} stroke-width={width} stroke-linejoin="round" stroke-linecap="round" />}</For>
  </>
);

const Hand = (props: { side: Side; tones: readonly [string, string, string, string] }) => {
  const [lit, mid, shade, nail] = props.tones;
  return (
    <g class={props.side === 1 ? "qc-right" : "qc-left"}>
      <g transform={`translate(${MID_X + props.side * GAP} ${WRIST_Y}) scale(${props.side * SIZE} ${SIZE}) rotate(${TILT} ${WRIST[0]} ${WRIST[1]})`}>
        {skin(ARM, mid, 2)}
        {skin(PALM, mid, 2, [PALM_LIT, lit], [PALM_SHADE, shade])}
        <For each={FINGERS}>{(finger, i) => skin(finger, mid, i() === FINGERS.length - 1 ? 2 : 1.5, [FINGER_SHADE[i()], shade], [FINGER_LIT[i()], lit], [NAILS[i()], nail])}</For>
        {skin(THUMB, mid, 2, [THUMB_LIT, lit], [THUMB_NAIL, nail])}
      </g>
    </g>
  );
};

export default function QuadClap(props: { period?: number; class?: string; beats?: boolean }) {
  return (
    <svg
      data-testid="quad-clap"
      class={`qc ${props.class ?? ""}`}
      viewBox={`0 0 262 ${props.beats === false ? FRAME : FRAME + 26}`}
      role="img"
      aria-label="Quad clap: both forearms swing from the elbows, and each swing claps twice, palm to palm, then fingers to palm, left fingers on one side and right fingers on the other"
    >
      <style>{css(props.period ?? 2000)}</style>
      <defs>
        <clipPath id="qc-frame">
          <rect width="262" height={FRAME} />
        </clipPath>
      </defs>
      <g clip-path="url(#qc-frame)">
        <Hand side={-1} tones={[ramps.clay[0], ramps.clay[1], ramps.clay[2], ramps.moon[2]]} />
        <Hand side={1} tones={[ramps.clay[0], ramps.clay[1], ramps.clay[2], ramps.moon[2]]} />
        <For each={SPARK_AT}>
          {(at, i) => (
            <g transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`}>
              <polygon class="qc-spark" style={{ "--at": HIT[i()] }} points={SPARK} fill={palette.gold} stroke={palette.ink} stroke-width="1.6" stroke-linejoin="round" />
            </g>
          )}
        </For>
      </g>
      {props.beats !== false && (
        <For each={LABELS}>
          {(label, i) => (
            <g transform={`translate(${33 + i() * 65.3} ${FRAME + 14})`}>
              <rect class="qc-beat" style={{ "--at": HIT[i()] }} x="-29" y="-9" width="58" height="18" rx="9" fill={palette["moonlit-hi"]} stroke={palette.ink} stroke-width="2" />
              <text y="3.5" text-anchor="middle" font-size="10" font-weight="600" fill={palette.ink} class="font-display">
                {`${i() + 1} ${label}`}
              </text>
            </g>
          )}
        </For>
      )}
    </svg>
  );
}
