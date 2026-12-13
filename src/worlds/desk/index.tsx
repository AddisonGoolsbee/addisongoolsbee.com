import { useNavigate } from "@solidjs/router";
import { Show, createSignal, onCleanup, onMount } from "solid-js";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { createDesk, type Desk, type DeskStatus } from "./world";

type Hook = { __desk?: Desk["probe"] };

const DeskWorld = () => {
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let desk: Desk | null = null;
  const navigate = useNavigate();
  const arrival = take();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [status, setStatus] = createSignal<DeskStatus>({ phase: "play", held: "", g: 9.8, lamp: true, scroll: 0, button: false, fly: "dead" });
  const [touch, setTouch] = createSignal(window.matchMedia("(pointer: coarse)").matches);
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reduced ? 0 : 1, ms: 0 });

  onMount(() => {
    desk = createDesk({
      root,
      canvas,
      reduced,
      onStatus: (s) => {
        const prev = status();
        if ((Object.keys(s) as (keyof DeskStatus)[]).some((k) => prev[k] !== s[k])) setStatus(s);
      },
      arrival,
      onHandoff: (h) => leave(navigate, "/", h, canvas),
      onRendered: dissolve,
    });
    root.dataset.ready = "1";
    requestAnimationFrame(() => setFade((f) => ({ ...f, opacity: 0, ms: reduced ? 0 : 900 })));
    if (import.meta.env.DEV) (window as unknown as Hook).__desk = desk.probe;
  });

  onCleanup(() => {
    desk?.dispose();
    desk = null;
    if (import.meta.env.DEV) delete (window as unknown as Hook).__desk;
  });

  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="desk"
      data-phase={status().phase}
      data-held={status().held}
      data-g={status().g}
      data-lamp={String(status().lamp)}
      data-scroll={status().scroll}
      data-button={String(status().button)}
      data-fly={status().fly}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-body select-none"
      style={{ "touch-action": "none" }}
      on:pointerdown={(e: PointerEvent) => e.pointerType === "touch" && setTouch(true)}
    >
      <canvas ref={canvas} data-testid="desk-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <div class="absolute top-4 left-4 right-4 flex items-center gap-3 pointer-events-none">
        <span class="pointer-events-auto" on:pointerdown={stop}>
          <HomePill scene={() => root} toward="moon" testid="desk-home" />
        </span>
      </div>
      <Show when={touch() && status().held}>
        <button
          type="button"
          data-testid="desk-letgo"
          class="press absolute right-5 bottom-40 rounded-full bg-night/80 text-starlight px-5 py-3 text-base font-semibold ring-1 ring-starlight/20 motion-safe:animate-pop-in"
          on:pointerdown={(e) => {
            e.stopPropagation();
            desk?.drop();
          }}
        >
          Let go
        </button>
      </Show>
      <div class="absolute inset-0 pointer-events-none" style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in-out` }} />
    </div>
  );
};

export default DeskWorld;
