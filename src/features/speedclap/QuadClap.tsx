import { For } from "solid-js";
import { palette, ramps } from "../../palette";

const MID_X = 131;
const WRIST_Y = 144;
const SIZE = 1.25;
const SLIDE = 26;
const FRAME = 160;
const OPEN = 12;
const TILT = 7;
const HIT = [0.1, 0.35, 0.6, 0.85];
const LABELS = ["palm", "fingers", "palm", "fingers"];

const PALM = "0,0 0,-40 21,-43 27,-20 24,0";
const PALM_LIT = "0,0 0,-40 10,-41 11,0";
const PALM_DARK = "24,0 27,-20 18,-21 16,0";
const FINGERS = "0,-40 0,-80 4,-86 12,-86 15,-80 20,-43";
const FINGERS_LIT = "0,-40 0,-80 4,-86 7,-86 7,-40";
const KNUCKLE = "0,-40 20,-43 19,-48 0,-45";
const JOINT = "0,-61 17,-63 16,-66 0,-64";
const THUMB = "4,-3 16,-12 15,-31 7,-41 2,-39";
const THUMB_DARK = "16,-12 15,-31 11,-36 10,-10";
const ARM = "0,0 24,0 58,70 30,78";
const ARM_DARK = "15,0 24,0 58,70 46,73";
const SPARK = "0,-9 3,-3 9,0 3,3 0,9 -3,3 -9,0 -3,-3";

const SPARK_AT = [0, -SLIDE, 0, -SLIDE].map((dy) => WRIST_Y - 20 * SIZE + dy);

const pose = (name: string, side: 1 | -1, ys: number[]) => {
  const at = (x: number, y: number) => `transform: translate(${x * side}px, ${y}px);`;
  const [c1, c2, c3, c4] = ys;
  return `@keyframes ${name} {
  0%, 100% { ${at(OPEN, (c4 + c1) / 2)} animation-timing-function: cubic-bezier(.6,0,1,.7); }
  10% { ${at(0, c1)} animation-timing-function: cubic-bezier(0,.4,.4,1); }
  22% { ${at(OPEN, (c1 + c2) / 2)} animation-timing-function: cubic-bezier(.6,0,1,.7); }
  35% { ${at(0, c2)} animation-timing-function: cubic-bezier(0,.4,.4,1); }
  47% { ${at(OPEN, (c2 + c3) / 2)} animation-timing-function: cubic-bezier(.6,0,1,.7); }
  60% { ${at(0, c3)} animation-timing-function: cubic-bezier(0,.4,.4,1); }
  72% { ${at(OPEN, (c3 + c4) / 2)} animation-timing-function: cubic-bezier(.6,0,1,.7); }
  85% { ${at(0, c4)} animation-timing-function: cubic-bezier(0,.4,.4,1); }
}`;
};

const css = (period: number) => `
.qc { --qc: ${period}ms; }
.qc-rock { transform-box: view-box; transform-origin: ${MID_X}px ${FRAME}px; animation: qc-rock var(--qc) ease-in-out infinite; }
.qc-left { animation: qc-left var(--qc) linear infinite; }
.qc-right { animation: qc-right var(--qc) linear infinite; }
.qc-spark, .qc-beat { animation: var(--qc) linear infinite; animation-delay: calc(var(--qc) * var(--at) - var(--qc) * 0.05); }
.qc-spark { animation-name: qc-spark; transform: scale(0); transform-box: fill-box; transform-origin: center; }
.qc-beat { animation-name: qc-beat; }
@keyframes qc-rock { 0%, 100% { transform: rotate(0deg); } 10%, 35% { transform: rotate(${-TILT}deg); } 47% { transform: rotate(0deg); } 60%, 85% { transform: rotate(${TILT}deg); } }
${pose("qc-left", -1, [0, SLIDE, 0, -SLIDE])}
${pose("qc-right", 1, [0, -SLIDE, 0, SLIDE])}
@keyframes qc-spark { 0%, 4% { transform: scale(0); } 5% { transform: scale(1.15); } 11% { transform: scale(0.9); } 16%, 100% { transform: scale(0); } }
@keyframes qc-beat { 0%, 4% { fill: ${palette["moonlit-hi"]}; } 5%, 17% { fill: ${palette.gold}; } 21%, 100% { fill: ${palette["moonlit-hi"]}; } }
@media (prefers-reduced-motion: reduce) {
  .qc-rock, .qc-left, .qc-right, .qc-spark, .qc-beat { animation: none; }
}
`;

const poly = (points: string, fill: string) => <polygon points={points} fill={fill} stroke={fill} stroke-width="1" stroke-linejoin="round" />;
const edge = (points: string) => <polygon points={points} fill="none" stroke={palette.ink} stroke-width="2.5" stroke-linejoin="round" />;

const Hand = (props: { side: 1 | -1; tones: readonly [string, string, string, string] }) => {
  const [lit, mid, dark, deep] = props.tones;
  return (
    <g class={props.side === 1 ? "qc-right" : "qc-left"}>
      <g transform={`translate(${MID_X} ${WRIST_Y}) scale(${props.side * SIZE} ${SIZE})`}>
        {poly(ARM, mid)}
        {poly(ARM_DARK, deep)}
        {edge(ARM)}
        {poly(FINGERS, mid)}
        {poly(FINGERS_LIT, lit)}
        {poly(JOINT, dark)}
        {edge(FINGERS)}
        {poly(PALM, mid)}
        {poly(PALM_LIT, lit)}
        {poly(PALM_DARK, dark)}
        {poly(KNUCKLE, dark)}
        {edge(PALM)}
        {poly(THUMB, lit)}
        {poly(THUMB_DARK, dark)}
        {edge(THUMB)}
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
      aria-label="Quad clap: palm to palm, left fingers to right palm, palm to palm, right fingers to left palm"
    >
      <style>{css(props.period ?? 2000)}</style>
      <defs>
        <clipPath id="qc-frame">
          <rect width="262" height={FRAME} />
        </clipPath>
      </defs>
      <g clip-path="url(#qc-frame)">
        <g class="qc-rock">
          <Hand side={-1} tones={[ramps.leather[1], ramps.leather[2], ramps.leather[3], ramps.leather[4]]} />
          <Hand side={1} tones={[ramps.leather[0], ramps.leather[1], ramps.leather[2], ramps.leather[3]]} />
          <For each={SPARK_AT}>
            {(y, i) => (
              <g transform={`translate(${MID_X} ${y})`}>
                <polygon class="qc-spark" style={{ "--at": HIT[i()] }} points={SPARK} fill={palette.gold} stroke={palette.ink} stroke-width="1.6" stroke-linejoin="round" />
              </g>
            )}
          </For>
        </g>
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
