import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { acquireAudio, sharedAudio } from "../../engine/audio";
import { unseal } from "../places";

const NOTE = (n: number) => 440 * 2 ** (n / 12);
const MOON = [0, 4, 7, 12, 7, 4, 2, 5, 9, 14, 9, 5, 0, 7, 12, 19];

export const ROWS = 14;
export const COL_S = 0.07;

export function glyphs(text: string, rows = ROWS): boolean[][] {
  const c = new OffscreenCanvas(text.length * rows, rows);
  const g = c.getContext("2d")!;
  g.font = `bold ${rows}px monospace`;
  g.textBaseline = "top";
  g.fillStyle = "#fff";
  g.fillText(text.toUpperCase(), 0, 0);
  const width = Math.ceil(g.measureText(text.toUpperCase()).width);
  const px = g.getImageData(0, 0, Math.max(width, 1), rows).data;
  return Array.from({ length: width }, (_, x) => Array.from({ length: rows }, (_, y) => px[(y * width + x) * 4 + 3] > 100));
}

function playMoon(ctx: AudioContext) {
  const t0 = ctx.currentTime + 0.05;
  MOON.forEach((n, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = NOTE(n - 9);
    const t = t0 + i * 0.22;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.22);
  });
  return MOON.length * 0.22;
}

function playSpectrum(ctx: AudioContext, cols: boolean[][]) {
  const t0 = ctx.currentTime + 0.05;
  for (let r = 0; r < ROWS; r++) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 1800 + (ROWS - r) * 220;
    g.gain.setValueAtTime(0, t0);
    cols.forEach((col, c) => g.gain.setValueAtTime(col[r] ? 0.012 : 0, t0 + c * COL_S));
    g.gain.setValueAtTime(0, t0 + cols.length * COL_S);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + cols.length * COL_S + 0.05);
  }
  return cols.length * COL_S;
}

export default function Jukebox() {
  const [playing, setPlaying] = createSignal<string | null>(null);
  const [cols, setCols] = createSignal<boolean[][]>([]);
  let release = () => {};
  let done: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    release = acquireAudio({ activation: true });
    void unseal("spectrum").then((w) => setCols(glyphs(w)));
  });
  onCleanup(() => {
    clearTimeout(done);
    release();
  });
  const TRACKS = [
    { id: "moon", title: "Moon Tune", play: (ctx: AudioContext) => playMoon(ctx) },
    { id: "spectrum", title: "Look Closer", play: (ctx: AudioContext) => playSpectrum(ctx, cols()) },
  ];
  const play = (t: (typeof TRACKS)[number]) => {
    const ctx = sharedAudio();
    if (!ctx || playing()) return;
    setPlaying(t.id);
    done = setTimeout(() => setPlaying(null), t.play(ctx) * 1000 + 100);
  };
  return (
    <div data-testid="jukebox" class="fixed bottom-3 right-3 z-[650] paper rounded-2xl shadow-float px-3 py-2 text-ink text-sm print:hidden">
      <p class="font-display font-semibold">Jukebox</p>
      <For each={TRACKS}>
        {(t) => (
          <button data-track={t.id} class="block w-full text-left hover:text-turquoise" onClick={() => play(t)}>
            {playing() === t.id ? "▶ " : "♪ "}
            {t.title}
          </button>
        )}
      </For>
      <Show when={playing()}>
        <span data-testid="jukebox-playing" class="sr-only">
          {playing()}
        </span>
      </Show>
    </div>
  );
}
