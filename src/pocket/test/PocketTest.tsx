import { createSignal, For, onCleanup, onMount } from "solid-js";
import { pocket } from "..";
import { FINDS, PLACES } from "../chain";
import { loadChain, snapshot } from "../live";

const WORLDS = ["home", "moon", "vault", "arcade", "projects", "lab", "station"];

const css = `
body { margin: 0; background: #05070f; }
.pt { min-height: 100dvh; padding: 24px; box-sizing: border-box; color: #e8edff; font: 600 14px/1.4 Nunito, sans-serif; }
.pt h1 { margin: 0 0 16px; font: 600 26px Fredoka, sans-serif; }
.pt h2 { margin: 18px 0 8px; font: 600 14px Fredoka, sans-serif; color: #ffcf3f; letter-spacing: .08em; text-transform: uppercase; }
.pt-row { display: flex; flex-wrap: wrap; gap: 6px; }
.pt button { border: 0; border-radius: 999px; padding: 7px 12px; background: #303f6f; color: #e8edff; font: inherit; cursor: pointer; }
.pt button[aria-pressed=true] { background: #ffcf3f; color: #1a2138; }
`;

export default function PocketTest() {
  const [world, setWorld] = createSignal(pocket.world());
  const [here, setHere] = createSignal<string[]>([]);
  const present = new Set<string>();

  onMount(() => {
    void loadChain();
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    const off = pocket.on("world", ({ id }) => {
      setWorld(id);
      present.clear();
      setHere([]);
    });
    onCleanup(() => {
      style.remove();
      off();
      present.forEach((p) => pocket.at(p, false));
    });
  });

  const toggle = (p: string) => {
    if (present.has(p)) present.delete(p);
    else present.add(p);
    pocket.at(p, present.has(p));
    setHere([...present]);
  };

  return (
    <main class="pt" data-testid="pocket-test" data-world={world()} data-places={here().join(" ")} data-count={snapshot().count}>
      <h1>Pocket test bench</h1>
      <h2>World</h2>
      <div class="pt-row">
        <For each={WORLDS}>
          {(w) => (
            <button type="button" data-testid={`pt-world-${w}`} aria-pressed={world() === w} onClick={() => pocket.enter(w)}>
              {w}
            </button>
          )}
        </For>
      </div>
      <h2>Places</h2>
      <div class="pt-row">
        <For each={Object.values(PLACES)}>
          {(p) => (
            <button type="button" data-testid={`pt-place-${p.replace(":", "-")}`} aria-pressed={here().includes(p)} onClick={() => toggle(p)}>
              {p}
            </button>
          )}
        </For>
      </div>
      <h2>Hand</h2>
      <div class="pt-row">
        <button type="button" data-testid="pt-use" onClick={() => pocket.use()}>
          use
        </button>
      </div>
      <h2>Finds</h2>
      <div class="pt-row">
        <For each={FINDS}>
          {(f) => (
            <button
              type="button"
              data-testid={`pt-find-${f.item}`}
              onClick={() => {
                if (f.world !== "any") pocket.enter(f.world);
                pocket.give(f.item);
              }}
            >
              {f.world}: {f.item}
            </button>
          )}
        </For>
      </div>
      <h2>Store</h2>
      <div class="pt-row">
        <button type="button" data-testid="pt-reset" onClick={() => pocket.reset()}>
          reset
        </button>
      </div>
    </main>
  );
}
