import { createEffect, createSignal, For, onCleanup, Show, type Component } from "solid-js";
import { A, useSearchParams } from "@solidjs/router";
import type { ArcadeHost, ArcadeMeta, ArcadeMount } from "./types";

const metas = import.meta.glob<ArcadeMeta>("./games/*/meta.ts", { eager: true, import: "default" });
const mounts = import.meta.glob<ArcadeMount>("./games/*/game.ts", { import: "default" });

const games = Object.entries(metas).map(([path, meta]) => ({
  meta,
  load: mounts[path.replace(/meta\.ts$/, "game.ts")],
}));

const bestKey = (id: string) => `arcade:${id}:best`;
const readBest = (id: string) => Number(localStorage.getItem(bestKey(id)) ?? 0);

const Arcade: Component = () => {
  const [params, setParams] = useSearchParams();
  const current = () => games.find((g) => g.meta.id === params.game);
  const [best, setBest] = createSignal(0);
  let stage!: HTMLDivElement;

  createEffect(() => {
    const game = current();
    if (!game) return;
    const id = game.meta.id;
    setBest(readBest(id));
    const host: ArcadeHost = {
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      touch: window.matchMedia("(pointer: coarse)").matches,
      best: () => readBest(id),
      submit: (score) => {
        if (score <= readBest(id)) return;
        localStorage.setItem(bestKey(id), String(score));
        setBest(score);
      },
      exit: () => setParams({ game: undefined }),
    };
    let unmount: (() => void) | undefined;
    let gone = false;
    game.load().then((mount) => {
      if (!gone) unmount = mount(stage, host);
    });
    onCleanup(() => {
      gone = true;
      unmount?.();
    });
  });

  return (
    <div data-testid="arcade" data-game={current()?.meta.id ?? ""} class="sky fixed inset-0 text-starlight font-display">
      <Show
        when={current()}
        fallback={
          <div class="p-8 flex flex-col gap-4">
            <A href="/">Home</A>
            <For each={games}>
              {(g) => (
                <button data-testid={`arcade-pick-${g.meta.id}`} class="text-left" onClick={() => setParams({ game: g.meta.id })}>
                  {g.meta.title}: {g.meta.tagline}
                </button>
              )}
            </For>
          </div>
        }
      >
        <div class="absolute top-0 inset-x-0 h-10 px-4 flex items-center justify-between z-10">
          <button data-testid="arcade-exit" onClick={() => setParams({ game: undefined })}>
            Back
          </button>
          <span>
            Best <span data-testid="arcade-best">{best()}</span>
          </span>
        </div>
        <div ref={stage} data-testid="arcade-stage" class="absolute inset-x-0 top-10 bottom-0" />
      </Show>
    </div>
  );
};

export default Arcade;
