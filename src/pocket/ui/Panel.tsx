import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { pocket } from "..";
import { anchor, bubble, pouchEl, say, setOpened, setUniverse, snapshot } from "../live";
import { isMuted, setMuted, sounds } from "./sound";
import { addView, thumb } from "./stage";

interface Drag {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  live: boolean;
  pointer: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

export default function Panel(props: { payoff: string }) {
  const [picked, setPicked] = createSignal<string | null>(null);
  const [drag, setDrag] = createSignal<Drag | null>(null);
  const [over, setOver] = createSignal<string | null>(null);
  const [wobble, setWobble] = createSignal<{ ids: string[]; n: number }>({ ids: [], n: 0 });
  const [muted, setMute] = createSignal(isMuted());
  const cells = new Map<string, HTMLElement>();
  let panel!: HTMLDivElement;
  let grid!: HTMLDivElement;

  const owned = () => snapshot().items.filter((id) => pocket.item(id) && !pocket.isUnlock(id));
  const unlocked = () => snapshot().found.filter((id) => pocket.isUnlock(id));

  const shake = (ids: string[]) => setWobble((w) => ({ ids, n: w.n + 1 }));

  function tryCombine(a: string, b: string) {
    setPicked(null);
    const before = new Set(snapshot().found);
    const outcome = pocket.combine(a, b);
    if (outcome.kind === "made") {
      sounds.combine();
      const old = outcome.made.filter((id) => before.has(id));
      if (old.length) say(`Made ${old.map((id) => pocket.item(id)?.name).join(" and ")}.`, 2600);
    } else if (outcome.kind === "hint") {
      sounds.pick();
      shake([a, b]);
    } else {
      sounds.nope();
      shake([a, b]);
      say("Nothing happens.", 1800);
    }
  }

  function hold(id: string) {
    thumb(id);
    pocket.hold(snapshot().held === id ? null : id);
    setPicked(null);
    if (snapshot().held) setOpened(false);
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
    if (!d.live) {
      const p = picked();
      if (p && p !== id) tryCombine(p, id);
      else {
        sounds.pick();
        setPicked(p === id ? null : id);
      }
      return;
    }
    if (target) tryCombine(id, target);
    else if (!inside(e.clientX, e.clientY)) hold(id);
  }

  function keyed(id: string, e: KeyboardEvent) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    const p = picked();
    if (p && p !== id) tryCombine(p, id);
    else setPicked(p === id ? null : id);
  }

  onMount(() => {
    sounds.open();
    const outside = (e: PointerEvent) => {
      const path = e.composedPath();
      if (!path.includes(panel) && !path.includes(pouchEl()!)) setOpened(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (picked()) setPicked(null);
      else setOpened(false);
    };
    window.addEventListener("pointerdown", outside, true);
    panel.addEventListener("keydown", esc);
    onCleanup(() => window.removeEventListener("pointerdown", outside, true));
    requestAnimationFrame(() => panel.focus({ preventScroll: true }));
  });

  const Cell = (p: { id: string }) => {
    const def = pocket.item(p.id)!;
    let slot!: HTMLDivElement;
    let el!: HTMLButtonElement;
    onMount(() => {
      cells.set(p.id, el);
      const view = addView(slot, p.id, { clip: () => grid });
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
          "pk-picked": picked() === p.id,
          "pk-dragging": drag()?.id === p.id && drag()!.live,
          "pk-over": over() === p.id,
          "pk-in-hand": snapshot().held === p.id,
        }}
        data-testid={`pocket-item-${p.id}`}
        data-wobble={wobble().ids.includes(p.id) ? wobble().n % 2 : undefined}
        aria-pressed={picked() === p.id}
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

  const toggleMute = () => {
    setMuted(!muted());
    setMute(!muted());
  };

  return (
    <div
      ref={panel}
      class="pk-panel"
      classList={{ "pk-panel-tr": anchor() === "tr", "pk-panel-bl": anchor() === "bl" }}
      data-testid="pocket-panel"
      role="dialog"
      aria-label="Your pocket"
      tabindex="-1"
    >
      <header class="pk-head">
        <h2>Pocket</h2>
        <div class="pk-tally" data-testid="pocket-tally" aria-label={`${snapshot().count} found so far`}>
          <b>{pad(snapshot().count)}</b>
          <span>found</span>
          <i aria-hidden="true">of ??</i>
        </div>
        <button type="button" class="pk-icon" aria-label={muted() ? "Sound on" : "Sound off"} aria-pressed={muted()} onClick={toggleMute}>
          {muted() ? "♪̸" : "♪"}
        </button>
        <button type="button" class="pk-icon" data-testid="pocket-close" aria-label="Close" onClick={() => setOpened(false)}>
          ×
        </button>
      </header>
      <div class="pk-grid" ref={grid} classList={{ "pk-empty": !owned().length }}>
        <For each={owned()} fallback={<p class="pk-nothing">Nothing in here. Yet.</p>}>
          {(id) => <Cell id={id} />}
        </For>
      </div>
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
      <footer class="pk-foot" aria-live="polite">
        <Show
          when={picked()}
          fallback={
            <p class="pk-tip" data-testid="pocket-tip">
              {bubble()?.text ?? (owned().length > 1 ? "Drag one onto another, or out to hold it." : owned().length ? "Tap it to take it out." : "")}
            </p>
          }
        >
          {(id) => (
            <>
              <p class="pk-tip">
                <b>{pocket.item(id())?.name}</b> {owned().length > 1 ? "Tap another to combine." : ""}
              </p>
              <button type="button" class="pk-hold" data-testid="pocket-hold" onClick={() => hold(id())}>
                {snapshot().held === id() ? "Put back" : "Hold it"}
              </button>
            </>
          )}
        </Show>
      </footer>
    </div>
  );
}
