import { createSignal, For, lazy, onCleanup, onMount, Show } from "solid-js";
import { POCKET_NAME, pocketName } from "../name";
import { pocket } from "..";
import { bubble, closeFree, pouchEl, say, setOpened, setUniverse, snapshot } from "../live";
import { sounds } from "./sound";
import { addModel, addView, thumb } from "./stage";

interface Drag {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  live: boolean;
  pointer: number;
}

const Jukebox = lazy(() => import("../../secrets/spots/Jukebox"));

const pad = (n: number) => String(n).padStart(2, "0");

export default function Panel(props: { payoff: string }) {
  const [drag, setDrag] = createSignal<Drag | null>(null);
  const [over, setOver] = createSignal<string | null>(null);
  const [wiping, setWiping] = createSignal(false);
  const [wobble, setWobble] = createSignal<{ ids: string[]; n: number }>({ ids: [], n: 0 });
  const cells = new Map<string, HTMLElement>();
  let panel!: HTMLDivElement;
  let grid!: HTMLDivElement;

  const owned = () => snapshot().items.filter((id) => pocket.item(id) && !pocket.isUnlock(id));
  const tools = () => owned().filter((id) => pocket.usable(id));
  const keeps = () => owned().filter((id) => !pocket.usable(id));
  const [turning, setTurning] = createSignal<{ id: string; n: number }>({ id: "", n: 0 });
  const unlocked = () => snapshot().found.filter((id) => pocket.isUnlock(id));
  const cols = () => Math.min(3, Math.max(tools().length, keeps().length) || 3);

  const shake = (ids: string[]) => setWobble((w) => ({ ids, n: w.n + 1 }));

  function tryCombine(a: string, b: string) {
    const before = new Set(snapshot().found);
    const outcome = pocket.combine(a, b);
    if (outcome.kind === "made") {
      sounds.combine();
      const old = outcome.made.filter((id) => before.has(id));
      if (old.length) say(`Made ${old.map((id) => pocket.item(id)?.name).join(" and ")}.`, 2600);
      return true;
    }
    if (outcome.kind === "hint") sounds.pick();
    else sounds.nope();
    shake([a, b]);
    return false;
  }

  function hold(id: string | null) {
    if (id) thumb(id);
    pocket.hold(id);
  }

  function tap(id: string) {
    const held = snapshot().held;
    if (!pocket.usable(id)) {
      sounds.pick();
      setTurning((t) => ({ id, n: t.n + 1 }));
      return;
    }
    if (held === id) return hold(null);
    if (held && tryCombine(held, id)) return;
    sounds.pick();
    hold(id);
    setOpened(false);
  }

  const targetAt = (x: number, y: number, self: string) => {
    for (const [id, el] of cells) {
      if (id === self) continue;
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return id;
    }
    return null;
  };

  const inside = (x: number, y: number) => {
    const r = panel.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  function down(id: string, e: PointerEvent) {
    if (e.button !== 0) return;
    if (!pocket.usable(id)) return tap(id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id, x: e.clientX, y: e.clientY, dx: 0, dy: 0, live: false, pointer: e.pointerId });
  }

  function move(e: PointerEvent) {
    const d = drag();
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const live = d.live || Math.hypot(dx, dy) > 7;
    setDrag({ ...d, dx, dy, live });
    if (live) setOver(targetAt(e.clientX, e.clientY, d.id));
  }

  function up(id: string, e: PointerEvent) {
    const d = drag();
    if (!d || d.pointer !== e.pointerId) return;
    setDrag(null);
    const target = over();
    setOver(null);
    if (e.type === "pointercancel") return;
    if (!d.live) return tap(id);
    if (target) tryCombine(id, target);
    else if (!inside(e.clientX, e.clientY)) {
      hold(id);
      setOpened(false);
    }
  }

  function keyed(id: string, e: KeyboardEvent) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    tap(id);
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

  const Cell = (p: { id: string; keep?: boolean }) => {
    const def = pocket.item(p.id)!;
    let slot!: HTMLDivElement;
    let el!: HTMLButtonElement;
    onMount(() => {
      cells.set(p.id, el);
      const view = addView(slot, p.id, { clip: () => (el.closest(".pk-grid") as HTMLElement | null) ?? grid });
      onCleanup(() => {
        cells.delete(p.id);
        view.remove();
      });
    });
    const style = () => {
      const d = drag();
      if (!d || d.id !== p.id || !d.live) return undefined;
      return { transform: `translate(${d.dx}px, ${d.dy}px) scale(1.1) rotate(${Math.max(-10, Math.min(10, d.dx / 18))}deg)` };
    };
    return (
      <button
        ref={el}
        type="button"
        class="pk-cell"
        classList={{
          "pk-dragging": drag()?.id === p.id && drag()!.live,
          "pk-over": over() === p.id,
          "pk-in-hand": snapshot().held === p.id,
          "pk-keep": !!p.keep,
        }}
        data-testid={`pocket-item-${p.id}`}
        data-wobble={wobble().ids.includes(p.id) ? wobble().n % 2 : undefined}
        data-turn={turning().id === p.id ? turning().n % 2 : undefined}
        aria-pressed={snapshot().held === p.id}
        aria-label={`${def.name}. ${def.blurb}`}
        style={style()}
        on:pointerdown={(e) => down(p.id, e)}
        on:pointermove={move}
        on:pointerup={(e) => up(p.id, e)}
        on:pointercancel={(e) => up(p.id, e)}
        on:keydown={(e) => keyed(p.id, e)}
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
      <div class="pk-grid" ref={grid} classList={{ "pk-empty": !owned().length }}>
        <For each={tools()} fallback={<Show when={!keeps().length}><Ghost /></Show>}>
          {(id) => <Cell id={id} />}
        </For>
      </div>
      <Show when={keeps().length}>
        <div class="pk-grid pk-shelf" data-testid="pocket-shelf">
          <For each={keeps()}>{(id) => <Cell id={id} keep />}</For>
        </div>
      </Show>
      <Show when={unlocked().length}>
        <div class="pk-unlocks">
          <For each={unlocked()}>
            {(id) => (
              <button
                type="button"
                class="pk-chip"
                classList={{ "pk-chip-go": id === props.payoff }}
                data-testid={`pocket-unlock-${id}`}
                disabled={id !== props.payoff}
                onClick={() => {
                  setOpened(false);
                  setUniverse(true);
                }}
              >
                ✶ {pocket.item(id)?.name}
              </button>
            )}
          </For>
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
