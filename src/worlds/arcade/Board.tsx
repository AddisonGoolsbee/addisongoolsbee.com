import { createEffect, For, onCleanup, onMount, Show, type Component } from "solid-js";
import { BOARD_SIZE, paintBoard } from "./room/paint";
import { formatRecord } from "./scores";

export interface BoardRow {
  id: string;
  title: string;
  accent: string;
  unit?: string;
  best: number | null;
  date: string | null;
}

const FRAME = 0.06;

export const Board: Component<{ rows: BoardRow[]; close: () => void }> = (props) => {
  let canvas!: HTMLCanvasElement;
  let panel!: HTMLDivElement;
  const paint = () => {
    const [w, h] = BOARD_SIZE;
    const fit = Math.min((window.innerWidth * 0.94) / w, (window.innerHeight * 0.9) / h) / (1 + FRAME * 2);
    const k = fit * window.devicePixelRatio;
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    canvas.style.width = `${w * fit}px`;
    canvas.style.height = `${h * fit}px`;
    panel.style.padding = `${w * fit * FRAME}px`;
    paintBoard(canvas.getContext("2d")!, props.rows.map((r) => ({ ...r, unit: r.unit })), k);
  };
  onMount(() => {
    void document.fonts.ready.then(paint);
    window.addEventListener("resize", paint);
    onCleanup(() => window.removeEventListener("resize", paint));
  });
  createEffect(paint);
  return (
    <div data-testid="arcade-board" class="absolute inset-0 z-30 grid place-items-center bg-[#04060d]/80" onPointerDown={(e) => e.target === e.currentTarget && props.close()}>
      <div ref={panel} data-testid="arcade-board-panel" class="relative rounded-md bg-[#1e2650] animate-pop-in">
        <canvas ref={canvas} data-testid="arcade-board-face" aria-hidden="true" class="block" />
        <button
          data-testid="arcade-board-close"
          type="button"
          aria-label="Close"
          onClick={props.close}
          class="pill press absolute -right-3 -top-3 grid h-9 w-9 place-items-center text-lg font-bold"
        >
          ×
        </button>
      </div>
      <ol class="sr-only">
        <For each={props.rows}>
          {(row) => (
            <li>
              {row.title}{" "}
              <Show when={row.best !== null} fallback="Not played">
                <span data-testid="arcade-board-best">{formatRecord(row.best!, row.unit)}</span> {row.date ?? ""}
              </Show>
            </li>
          )}
        </For>
      </ol>
    </div>
  );
};
