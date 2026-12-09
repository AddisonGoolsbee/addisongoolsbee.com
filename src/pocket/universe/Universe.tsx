import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { pocket } from "..";
import { DEEPER, PAYOFF } from "../chain";
import { reducedMotion, setUniverse } from "../live";
import { sounds } from "../ui/sound";
import { createUniverse } from "./scene";
import css from "./universe.css?inline";

export default function Universe() {
  const [ready, setReady] = createSignal(false);
  const [level, setLevel] = createSignal(0);
  const [titled, setTitled] = createSignal(true);
  const [label, setLabel] = createSignal<{ name: string; x: number; y: number; n: number } | null>(null);
  const [leaving, setLeaving] = createSignal(false);
  let canvas!: HTMLCanvasElement;
  let root!: HTMLDivElement;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
  let labelN = 0;
  let u: ReturnType<typeof createUniverse> | undefined;

  const ids = pocket.discovered().filter((id) => id !== PAYOFF && id !== DEEPER && pocket.item(id));

  const exit = () => {
    if (leaving()) return;
    setLeaving(true);
    later(() => setUniverse(false), reducedMotion() ? 0 : 450);
  };

  onMount(() => {
    u = createUniverse(canvas, ids.map((id) => ({ id, model: pocket.item(id)!.model })), reducedMotion(), {
      ready: () => setReady(true),
      pick(id, x, y) {
        sounds.pick();
        const n = ++labelN;
        setLabel({ name: pocket.item(id)?.name ?? id, x, y, n });
        later(() => setLabel((l) => (l?.n === n ? null : l)), 2400);
      },
      dive(next) {
        setLevel(next);
        sounds.reveal();
        setTitled(true);
        later(() => setTitled(false), 3800);
        pocket.unlock(DEEPER);
      },
    });
    sounds.reveal();
    later(() => setTitled(false), 5200);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") exit();
    };
    window.addEventListener("keydown", key, true);
    root.focus({ preventScroll: true });
    onCleanup(() => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", key, true);
      u?.dispose();
    });
  });

  return (
    <div
      ref={root}
      class="pu"
      classList={{ "pu-out": leaving() }}
      data-testid="pocket-universe"
      data-ready={ready() ? "1" : "0"}
      data-level={level()}
      data-bodies={ids.length + 1}
      role="dialog"
      aria-label="A pocket universe"
      tabindex="-1"
    >
      <style>{css}</style>
      <canvas ref={canvas} class="pu-canvas" data-testid="pocket-universe-canvas" />
      <button type="button" class="pu-back" data-testid="pocket-universe-exit" onClick={exit}>
        ← Back out
      </button>
      <div class="pu-title" classList={{ "pu-title-on": titled() }} aria-live="polite">
        <Show when={level() === 0} fallback={<h2>Deeper</h2>}>
          <h2>A Pocket Universe</h2>
        </Show>
        <p>{level() === 0 ? "It was bigger on the inside the whole time." : `${level() + 1} pockets down, and still going.`}</p>
      </div>
      <Show when={label()} keyed>
        {(l) => (
          <p class="pu-label" style={{ left: `${l.x}px`, top: `${l.y}px` }}>
            {l.name}
          </p>
        )}
      </Show>
      <p class="pu-hint">Drag to look around. Grab a planet and throw it.</p>
      <button type="button" class="pu-dive" data-testid="pocket-universe-dive" onClick={() => u?.dive()}>
        Climb into the little pouch
      </button>
    </div>
  );
}
