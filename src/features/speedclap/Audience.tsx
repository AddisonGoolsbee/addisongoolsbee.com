import { createEffect, createMemo, createSignal, For, onCleanup, onMount } from "solid-js";
import { palette, ramps } from "../../palette";
import { CHEER_BEAT_MS, cheerBeat, warmCheer } from "./cheer";

const SHIRTS: [string, string, string][] = [
  [ramps.teal[1], ramps.teal[3], ramps.teal[5]],
  [ramps.teal[5], ramps.teal[7], ramps.teal[9]],
  [ramps.gold[1], ramps.gold[2], ramps.gold[4]],
  [ramps.moon[0], ramps.moon[1], ramps.moon[2]],
  [ramps.teal[3], ramps.teal[5], ramps.teal[7]],
  [palette.seafoam, palette.lagoon, palette["lagoon-deep"]],
];
const HAIR: [string, string][] = [
  [ramps.leather[3], ramps.leather[2]],
  [ramps.leather[4], ramps.leather[3]],
  [ramps.leather[5], ramps.leather[4]],
  [palette.ink, palette.dusk],
  [palette.dusk, palette.muted],
];
const [SKIN_LIT, SKIN, SKIN_DARK] = ramps.leather;

const BODY = "4,104 8,74 18,64 42,64 52,74 56,104";
const BODY_LIT = "4,104 8,74 18,64 30,64 26,104";
const BODY_DARK = "40,104 46,72 52,74 56,104";
const HEAD = "30,36 38,40 41,49 38,58 30,61 22,58 19,49 22,40";
const HEAD_LIT = "30,36 22,40 19,49 25,47 30,40";
const ARM = "14,68 6,44 21,17 28,20 15,44 21,66";
const HAND = "22,12 28,10 32,15 30,22 24,23 20,18";

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

type Fan = { shirt: [string, string, string]; hair: [string, string]; scale: number; lift: number; delay: number; beat: number; phase: number };

function crowd(width: number): Fan[] {
  const r = rng(1600);
  const n = Math.max(7, Math.min(32, Math.round(width / 54)));
  return Array.from({ length: n }, (_, i) => ({
    shirt: SHIRTS[Math.floor(r() * SHIRTS.length)],
    hair: HAIR[Math.floor(r() * HAIR.length)],
    scale: 0.82 + r() * 0.3,
    lift: Math.round(r() * 14),
    delay: Math.round(Math.abs(i - n / 2) * 28 + r() * 60),
    beat: 230 + Math.round(r() * 90),
    phase: -Math.round(r() * 400),
  }));
}

const css = `
.fan { transition: transform 420ms cubic-bezier(.5,0,.75,0); transform: translateY(115%); }
[data-cheering] .fan { transition: transform 720ms var(--spring); transform: translateY(0); }
.fan-bob { animation: fan-bob var(--beat) ease-in-out var(--phase) infinite alternate paused; }
.fan-arm { transform-box: view-box; transform-origin: 17px 67px; animation: fan-clap var(--beat) ease-in-out var(--phase) infinite alternate paused; }
[data-cheering] .fan-bob, [data-cheering] .fan-arm { animation-play-state: running; }
.fan-arm-r { transform: scaleX(-1); transform-origin: 30px 0; transform-box: view-box; }
@keyframes fan-bob { from { transform: translateY(0); } to { transform: translateY(-5%); } }
@keyframes fan-clap { from { transform: rotate(-15deg); } to { transform: rotate(1deg); } }
@media (prefers-reduced-motion: reduce) {
  .fan, [data-cheering] .fan { transition: opacity 300ms; transform: none; opacity: 0; }
  [data-cheering] .fan { opacity: 1; }
  .fan-bob, .fan-arm { animation: none; }
}
`;

const poly = (points: string, fill: string) => <polygon points={points} fill={fill} stroke={fill} stroke-width="1" stroke-linejoin="round" />;
const edge = (points: string) => <polygon points={points} fill="none" stroke={palette.ink} stroke-width="2.5" stroke-linejoin="round" />;

const Arm = () => (
  <g class="fan-arm">
    {poly(ARM, SKIN)}
    {poly("14,68 6,44 21,17 24,18 11,44", SKIN_LIT)}
    {edge(ARM)}
    {poly(HAND, SKIN_LIT)}
    {poly("30,22 24,23 26,17 32,15", SKIN_DARK)}
    {edge(HAND)}
  </g>
);

const Figure = (props: { fan: Fan }) => (
  <svg viewBox="0 0 60 106" class="fan-bob block w-full" style={{ "--beat": `${props.fan.beat}ms`, "--phase": `${props.fan.phase}ms` }} aria-hidden="true">
    <Arm />
    <g class="fan-arm-r">
      <Arm />
    </g>
    {poly(BODY, props.fan.shirt[1])}
    {poly(BODY_LIT, props.fan.shirt[0])}
    {poly(BODY_DARK, props.fan.shirt[2])}
    {edge(BODY)}
    {poly(HEAD, props.fan.hair[0])}
    {poly(HEAD_LIT, props.fan.hair[1])}
    {edge(HEAD)}
  </svg>
);

export default function Audience(props: { cheering: () => boolean }) {
  const [width, setWidth] = createSignal(window.innerWidth);
  const fans = createMemo(() => crowd(width()));
  onMount(() => {
    warmCheer();
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    onCleanup(() => window.removeEventListener("resize", resize));
  });

  createEffect(() => {
    if (!props.cheering()) return;
    cheerBeat();
    const id = setInterval(() => !document.hidden && cheerBeat(), CHEER_BEAT_MS);
    onCleanup(() => clearInterval(id));
  });

  return (
    <div
      data-testid="audience"
      data-cheering={props.cheering() ? "" : undefined}
      aria-hidden="true"
      class="fixed inset-x-0 bottom-0 z-[590] pointer-events-none flex items-end justify-center overflow-x-clip"
    >
      <style>{css}</style>
      <For each={fans()}>
        {(fan) => (
          <div class="fan -mx-[0.6%] shrink-0" style={{ width: `${(140 / fans().length) * fan.scale}%`, "margin-bottom": `-${fan.lift}px`, "transition-delay": `${fan.delay}ms` }}>
            <Figure fan={fan} />
          </div>
        )}
      </For>
    </div>
  );
}
