import { createSignal, For, onCleanup, onMount, type Component } from "solid-js";
import { palette } from "../palette";
import { particleMode } from "../utils/state";
import HandSky from "./HandSky";

type Star = {
  x: number;
  y: number;
  size: number;
  box: number;
  background: string;
  opacity: number;
  twinkle?: { duration: number; delay: number };
  swell: { peak: number; duration: number; delay: number };
};

const PIXELS_PER_STAR = 2400;
const MAX_STARS = 1100;

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const stars: Star[] = (() => {
  const random = mulberry32(0x5eed5);
  const swell = mulberry32(0x5e11);
  const colors = [palette.starlight, palette.starlight, palette.starlight, "#fff0d4", "#c4d4ff"];
  return Array.from({ length: MAX_STARS }, () => {
    let x = random();
    let y = random();
    if (random() < 0.35) {
      const along = random();
      const across = (random() + random() + random() - 1.5) * 0.16;
      x = along + across * 0.6;
      y = 0.9 - along * 0.8 + across;
    }
    const r = random();
    const size = 0.9 + r ** 6 * 2.6;
    const color = colors[Math.floor(random() * colors.length)];
    const glow = size > 2.4;
    const box = size * (glow ? 7 : 2);
    const core = (size / box) * 100;
    return {
      x: ((x % 1) + 1) % 1,
      y: ((y % 1) + 1) % 1,
      size,
      box,
      background: glow
        ? `radial-gradient(circle closest-side, ${color} ${core}%, ${color}33 ${core * 2}%, transparent)`
        : `radial-gradient(circle closest-side, ${color} ${core}%, transparent)`,
      opacity: Math.min(1, 0.15 + random() * 0.5 + r ** 3 * 0.5),
      twinkle: random() < 0.14 ? { duration: 2.5 + random() * 4.5, delay: -random() * 7 } : undefined,
      swell: { peak: 1.2 + 3.2 * swell() ** 4, duration: 4 + swell() * 5, delay: -swell() * 9 },
    };
  });
})();

const Starfield: Component = () => {
  const area = () => window.innerWidth * window.innerHeight;
  const [count, setCount] = createSignal(Math.min(MAX_STARS, Math.round(area() / PIXELS_PER_STAR)));
  const onResize = () => setCount(Math.min(MAX_STARS, Math.round(area() / PIXELS_PER_STAR)));
  onMount(() => window.addEventListener("resize", onResize));
  onCleanup(() => window.removeEventListener("resize", onResize));
  const sprite = () => {
    const m = particleMode();
    return m.kind === "emoji" ? { emoji: m.emoji } : m.kind === "image" ? { src: m.src } : null;
  };
  const spriteBox = (star: Star) => 5 + star.size * 3;

  return (
    <div aria-hidden="true" data-testid="starfield" class="starfield fixed inset-0 pointer-events-none overflow-hidden">
      <For each={stars.slice(0, count())}>
        {(star) => (
          <span
            class={star.twinkle ? "star star-twinkle" : "star"}
            data-sprite={sprite() ? "" : undefined}
            style={(() => {
              const sp = sprite();
              const box = sp ? spriteBox(star) : star.box;
              return {
                left: `${star.x * 100}%`,
                top: `${star.y * 100}%`,
                width: `${box}px`,
                height: `${box}px`,
                margin: `${-box / 2}px 0 0 ${-box / 2}px`,
                background: sp ? (sp.src ? `url("${sp.src}") center / contain no-repeat` : "none") : star.background,
                "font-size": sp?.emoji ? `${box * 0.85}px` : undefined,
                "--o": star.opacity,
                "--peak": sp ? star.swell.peak : undefined,
                opacity: star.opacity,
                "animation-duration": sp ? `${star.swell.duration}s` : star.twinkle && `${star.twinkle.duration}s`,
                "animation-delay": sp ? `${star.swell.delay}s` : star.twinkle && `${star.twinkle.delay}s`,
              };
            })()}
          >
            {sprite()?.emoji}
          </span>
        )}
      </For>
      <HandSky />
    </div>
  );
};

export default Starfield;
