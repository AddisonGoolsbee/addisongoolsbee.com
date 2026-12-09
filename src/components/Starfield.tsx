import { createSignal, For, onCleanup, onMount, type Component } from "solid-js";
import { palette } from "../palette";

type Star = {
  x: number;
  y: number;
  box: number;
  background: string;
  opacity: number;
  twinkle?: { duration: number; delay: number };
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
      box,
      background: glow
        ? `radial-gradient(circle closest-side, ${color} ${core}%, ${color}33 ${core * 2}%, transparent)`
        : `radial-gradient(circle closest-side, ${color} ${core}%, transparent)`,
      opacity: Math.min(1, 0.15 + random() * 0.5 + r ** 3 * 0.5),
      twinkle: random() < 0.14 ? { duration: 2.5 + random() * 4.5, delay: -random() * 7 } : undefined,
    };
  });
})();

const Starfield: Component = () => {
  const area = () => window.innerWidth * window.innerHeight;
  const [count, setCount] = createSignal(Math.min(MAX_STARS, Math.round(area() / PIXELS_PER_STAR)));
  const onResize = () => setCount(Math.min(MAX_STARS, Math.round(area() / PIXELS_PER_STAR)));
  onMount(() => window.addEventListener("resize", onResize));
  onCleanup(() => window.removeEventListener("resize", onResize));

  return (
    <div aria-hidden="true" data-testid="starfield" class="starfield fixed inset-0 pointer-events-none overflow-hidden">
      <For each={stars.slice(0, count())}>
        {(star) => (
          <span
            class={star.twinkle ? "star star-twinkle" : "star"}
            style={{
              left: `${star.x * 100}%`,
              top: `${star.y * 100}%`,
              width: `${star.box}px`,
              height: `${star.box}px`,
              margin: `${-star.box / 2}px 0 0 ${-star.box / 2}px`,
              background: star.background,
              "--o": star.opacity,
              opacity: star.opacity,
              "animation-duration": star.twinkle && `${star.twinkle.duration}s`,
              "animation-delay": star.twinkle && `${star.twinkle.delay}s`,
            }}
          />
        )}
      </For>
    </div>
  );
};

export default Starfield;
