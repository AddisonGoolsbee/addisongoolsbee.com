import { createSignal, For, lazy, onCleanup, onMount, Show } from "solid-js";
import { POCKET_NAME, pocketName } from "../name";
import { pocket } from "..";
import { bubble, closeFree, pouchEl, setOpened, setUniverse, snapshot } from "../live";
import { sounds } from "./sound";
import { addModel, addView, thumb } from "./stage";

const Jukebox = lazy(() => import("../../secrets/spots/Jukebox"));

const pad = (n: number) => String(n).padStart(2, "0");

export default function Panel(props: { payoff: string }) {
  const [wiping, setWiping] = createSignal(false);
  let panel!: HTMLDivElement;
  let grid!: HTMLDivElement;

  const owned = () => snapshot().items.filter((id) => pocket.item(id) && !pocket.isUnlock(id));
  const tools = () => owned().filter((id) => pocket.usable(id));
  const payoff = () => snapshot().found.includes(props.payoff);
  const cols = () => Math.min(3, tools().length || 3);

  function tap(id: string) {
    if (snapshot().held === id) return pocket.hold(null);
    sounds.pick();
    thumb(id);
    pocket.hold(id);
    setOpened(false);
  }

  onMount(() => {
    sounds.open();
    const outside = (e: PointerEvent) => {
      const path = e.composedPath();
      if (path.includes(panel) || path.includes(pouchEl()!)) return;
      if (path[0] instanceof Element && path[0].closest("a[href], button")) closeFree();
      else setOpened(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpened(false);
    };
    window.addEventListener("pointerdown", outside, true);
    panel.addEventListener("keydown", esc);
    onCleanup(() => window.removeEventListener("pointerdown", outside, true));
    requestAnimationFrame(() => panel.focus({ preventScroll: true }));
  });

  const Cell = (p: { id: string }) => {
    const def = pocket.item(p.id)!;
    let slot!: HTMLDivElement;
    onMount(() => {
      const view = addView(slot, p.id, { clip: () => grid });
      onCleanup(() => view.remove());
    });
    return (
      <button
        type="button"
        class="pk-cell"
        classList={{ "pk-in-hand": snapshot().held === p.id }}
        data-testid={`pocket-item-${p.id}`}
        aria-pressed={snapshot().held === p.id}
        aria-label={`${def.name}. ${def.blurb}`}
        onClick={() => tap(p.id)}
      >
        <div class="pk-slot" ref={slot} />
        <span class="pk-name">{def.name}</span>
        <span class="pk-blurb">{def.blurb}</span>
      </button>
    );
  };

  const Ghost = () => {
    let slot!: HTMLDivElement;
    onMount(() => {
      const view = addModel(slot, "lint", { ghost: true, spin: 0.25, clip: () => grid });
      onCleanup(() => view.remove());
    });
    return <div class="pk-ghost" ref={slot} data-testid="pocket-ghost" aria-hidden="true" />;
  };

  return (
    <div
      ref={panel}
      class="pk-panel pk-panel-bl"
      data-testid="pocket-panel"
      style={{ "--pk-cols": cols(), "--pk-w": `${Math.max(300, cols() * 110 + (cols() - 1) * 8 + 24)}px` }}
      role="dialog"
      aria-label={`Your ${pocketName}`}
      tabindex="-1"
    >
      <header class="pk-head">
        <h2>{POCKET_NAME}</h2>
        <div class="pk-tally" data-testid="pocket-tally" aria-label={`${snapshot().count} found so far`}>
          <b>{pad(snapshot().count)}</b>
          <span>found</span>
        </div>
        <button type="button" class="pk-icon" data-testid="pocket-close" aria-label="Close" onClick={() => setOpened(false)}>
          ×
        </button>
      </header>
      <div class="pk-grid" ref={grid} classList={{ "pk-empty": !tools().length }}>
        <For each={tools()} fallback={<Ghost />}>
          {(id) => <Cell id={id} />}
        </For>
      </div>
      <Show when={payoff()}>
        <div class="pk-unlocks">
          <button
            type="button"
            class="pk-chip pk-chip-go"
            data-testid={`pocket-unlock-${props.payoff}`}
            onClick={() => {
              setOpened(false);
              setUniverse(true);
            }}
          >
            ✶ {pocket.item(props.payoff)?.name}
          </button>
        </div>
      </Show>
      <Show when={snapshot().found.includes("jukebox")}>
        <Jukebox />
      </Show>
      <div class="pk-wipe" data-testid="pocket-wipe">
        <Show
          when={wiping()}
          fallback={
            <button type="button" class="pk-wipe-ask" onClick={() => setWiping(true)}>
              Reset entire website
            </button>
          }
        >
          <div class="pk-wipe-card" role="alertdialog" aria-label="Reset entire website">
            <p>Are you sure? This will lose all your progress.</p>
            <div class="pk-wipe-row">
              <button type="button" class="pk-wipe-no" onClick={() => setWiping(false)}>
                No
              </button>
              <button type="button" class="pk-wipe-yes" onClick={() => void import("../../secrets/forget").then((m) => (m.wipeEverything(), location.reload()))}>
                Yes, reset
              </button>
            </div>
          </div>
        </Show>
      </div>
      <footer class="pk-foot" classList={{ "pk-foot-idle": !bubble() }} aria-live="polite">
        <p class="pk-tip" data-testid="pocket-tip">
          {bubble()?.text ?? ""}
        </p>
      </footer>
    </div>
  );
}
