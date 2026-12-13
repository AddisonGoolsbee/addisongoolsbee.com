import { For, Show, type Component } from "solid-js";
import { formatRecord } from "./scores";

export interface BoardRow {
  id: string;
  title: string;
  accent: string;
  unit?: string;
  best: number | null;
  date: string | null;
}

export const Board: Component<{ rows: BoardRow[]; close: () => void }> = (props) => (
  <div data-testid="arcade-board" class="absolute inset-0 z-30 bg-space/50" onPointerDown={(e) => e.target === e.currentTarget && props.close()}>
    <div class="sheet absolute inset-3 flex flex-col rounded-3xl p-5 animate-pop-in sm:inset-6 sm:p-6">
      <div class="flex items-center justify-between gap-4">
        <h2 class="font-display text-3xl font-semibold text-moonlit">High scores</h2>
        <button data-testid="arcade-board-close" type="button" aria-label="Close" onClick={props.close} class="pill press grid h-9 w-9 place-items-center text-lg font-bold">
          ×
        </button>
      </div>
      <ol class="mt-6 grid flex-1 auto-rows-min gap-3 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
        <For each={props.rows}>
          {(row) => (
            <li class="paper flex items-center gap-3 rounded-2xl px-4 py-3">
              <span class="h-4 w-4 shrink-0 rounded-full border-2 border-ink" style={{ background: row.accent }} />
              <span class="min-w-0 flex-1 truncate font-display text-xl font-semibold">{row.title}</span>
              <Show when={row.best !== null} fallback={<span class="text-sm text-muted">Not played</span>}>
                <span class="text-right">
                  <span data-testid="arcade-board-best" class="block font-display text-xl font-semibold text-turquoise">
                    {formatRecord(row.best!, row.unit)}
                  </span>
                  <span class="block text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{row.date ?? ""}</span>
                </span>
              </Show>
            </li>
          )}
        </For>
      </ol>
    </div>
  </div>
);
