import { For } from "solid-js";
import { palette, ramps } from "../../palette";

const [LIT, MID, DARK] = ramps.leather;
const PALM_X = 86;
const REST_X = 91;
const DROP = 10;
const knuckle = (y: number) => 142 - ((y - 27) * 12) / 70;

type Finger = { y: number; w: number };
const FINGERS: Finger[] = [
  { y: 40, w: 14 },
  { y: 56, w: 15 },
  { y: 72, w: 14 },
  { y: 87, w: 12 },
];

const fingerShape = ({ y, w }: Finger) => {
  const top = y - w / 2;
  const bottom = y + w / 2;
  const end = knuckle(y) + 8;
  return {
    body: `${REST_X},${top + 3} ${REST_X + 4},${top} ${end},${top} ${end},${bottom} ${REST_X + 4},${bottom} ${REST_X},${bottom - 3}`,
    lit: `${REST_X + 4},${top} ${end},${top} ${end},${top + w * 0.4} ${REST_X + 2},${top + w * 0.4} ${REST_X},${top + 3}`,
  };
};

const LEFT_FINGERS: [number, number, number][] = [
  [51, 59, 24],
  [59, 67, 12],
  [67, 75, 14],
  [75, 83, 22],
];
const leftFinger = ([a, b, tip]: [number, number, number]) => ({
  body: `${a},64 ${a},${tip + 4} ${a + 2},${tip} ${b - 2},${tip} ${b},${tip + 4} ${b},64`,
  lit: `${a},64 ${a},${tip + 4} ${a + 2},${tip} ${a + 4},${tip} ${a + 4},64`,
});
const LEFT = "56,152 53,110 51,58 84,54 88,108 80,152";
const LEFT_LIT = "56,152 53,110 51,58 62,57 64,110 64,152";
const LEFT_DARK = "78,56 84,54 88,108 80,152 74,152 80,108";
const LEFT_THUMB = "54,106 38,86 33,72 39,68 48,78 56,90";
const LEFT_THUMB_DARK = "54,106 40,88 44,84 56,96";
const BACK = "142,27 200,30 206,98 130,97";
const BACK_LIT = "142,27 200,30 196,50 138,48";
const BACK_DARK = "130,97 206,98 204,84 132,82";
const THUMB = "178,32 150,14 140,12 138,18 158,34";
const ARM = "198,40 262,44 262,96 204,96";
const ARM_DARK = "204,84 262,86 262,96 204,96";
const SPARK = "0,-10 3,-3 10,0 3,3 0,10 -3,3 -10,0 -3,-3";

const css = (period: number) => `
.qc { --qc: ${period}ms; }
.qc-swing { animation: qc-swing var(--qc) cubic-bezier(.45,0,.3,1) infinite; }
.qc-tap, .qc-spark, .qc-beat { animation: var(--qc) linear infinite; animation-delay: calc(var(--qc) * (0.26 + var(--i) * 0.1)); }
.qc-tap { animation-name: qc-tap; }
.qc-spark { animation-name: qc-spark; transform: scale(0); transform-box: fill-box; transform-origin: center; }
.qc-beat { animation-name: qc-beat; }
@keyframes qc-swing { 0% { transform: translateX(40px); } 25%, 70% { transform: translateX(0); } 100% { transform: translateX(40px); } }
@keyframes qc-tap { 0% { transform: translateX(0); } 4% { transform: translateX(-6px); } 9%, 100% { transform: translateX(0); } }
@keyframes qc-spark { 0%, 3% { transform: scale(0); } 5% { transform: scale(1.15); } 12% { transform: scale(0.9); } 16%, 100% { transform: scale(0); } }
@keyframes qc-beat { 0%, 3% { fill: ${palette["moonlit-hi"]}; } 4%, 14% { fill: ${palette.gold}; } 18%, 100% { fill: ${palette["moonlit-hi"]}; } }
@media (prefers-reduced-motion: reduce) {
  .qc-swing, .qc-tap, .qc-beat { animation: none; }
  .qc-spark { animation: none; transform: scale(1); }
  .qc-beat { fill: ${palette.gold}; }
}
`;

const poly = (points: string, fill: string) => <polygon points={points} fill={fill} stroke={fill} stroke-width="1" stroke-linejoin="round" />;
const edge = (points: string) => <polygon points={points} fill="none" stroke={palette.ink} stroke-width="2.5" stroke-linejoin="round" />;

export default function QuadClap(props: { period?: number; class?: string; beats?: boolean }) {
  return (
    <svg data-testid="quad-clap" class={`qc ${props.class ?? ""}`} viewBox={`0 0 262 ${props.beats === false ? 154 : 176}`} role="img" aria-label="Quad clap: one swing of the right hand, its four fingers land on the left palm one after another">
      <style>{css(props.period ?? 2000)}</style>
      <g class="qc-swing">
        <g transform={`translate(0 ${DROP})`}>
        {poly(ARM, MID)}
        {poly(ARM_DARK, DARK)}
        {edge(ARM)}
        <For each={FINGERS}>
          {(f, i) => {
            const s = fingerShape(f);
            return (
              <g class="qc-tap" style={{ "--i": i() }}>
                {poly(s.body, MID)}
                {poly(s.lit, LIT)}
                {edge(s.body)}
              </g>
            );
          }}
        </For>
        {poly(BACK, MID)}
        {poly(BACK_LIT, LIT)}
        {poly(BACK_DARK, DARK)}
        {edge(BACK)}
        {poly(THUMB, LIT)}
        {edge(THUMB)}
        </g>
      </g>
      <For each={LEFT_FINGERS}>
        {(f) => {
          const s = leftFinger(f);
          return (
            <>
              {poly(s.body, MID)}
              {poly(s.lit, LIT)}
              {edge(s.body)}
            </>
          );
        }}
      </For>
      {poly(LEFT, MID)}
      {poly(LEFT_LIT, LIT)}
      {poly(LEFT_DARK, DARK)}
      {edge(LEFT)}
      {poly(LEFT_THUMB, LIT)}
      {poly(LEFT_THUMB_DARK, MID)}
      {edge(LEFT_THUMB)}
      <For each={FINGERS}>
        {(f, i) => (
          <g transform={`translate(${PALM_X + 3} ${f.y + DROP - 7})`}>
            <polygon class="qc-spark" style={{ "--i": i() }} points={SPARK} fill={palette.gold} stroke={palette.ink} stroke-width="1.6" stroke-linejoin="round" />
          </g>
        )}
      </For>
      {props.beats !== false && (
        <For each={FINGERS}>
          {(_, i) => (
            <g transform={`translate(${128 + i() * 26} 166)`}>
              <circle class="qc-beat" style={{ "--i": i() }} r="8.5" fill={palette["moonlit-hi"]} stroke={palette.ink} stroke-width="2" />
              <text y="3.6" text-anchor="middle" font-size="10.5" font-weight="600" fill={palette.ink} class="font-display">
                {i() + 1}
              </text>
            </g>
          )}
        </For>
      )}
    </svg>
  );
}
