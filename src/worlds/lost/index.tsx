import { useNavigate } from "@solidjs/router";
import { Show, createSignal, onCleanup, onMount } from "solid-js";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { SENDER, UNCLAIMED } from "./tag";
import { createLost, type Lost, type LostStatus } from "./world";

type Hook = { __lost?: Lost["probe"] };

const LostWorld = () => {
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let lost: Lost | null = null;
  const navigate = useNavigate();
  const arrival = take();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [status, setStatus] = createSignal<LostStatus>({ phase: "play", held: "", table: 0, tilt: 0, open: false, returned: 0, edge: false });
  const [touch, setTouch] = createSignal(window.matchMedia("(pointer: coarse)").matches);
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reduced ? 0 : 1, ms: 0 });

  onMount(() => {
    lost = createLost({
      root,
      canvas,
      reduced,
      onStatus: (s) => {
        const prev = status();
        if ((Object.keys(s) as (keyof LostStatus)[]).some((k) => prev[k] !== s[k])) setStatus(s);
      },
      arrival,
      onHandoff: (h) => leave(navigate, sessionStorage.getItem(SENDER) ?? UNCLAIMED, h, canvas),
      onRendered: dissolve,
    });
    root.dataset.ready = "1";
    requestAnimationFrame(() => setFade((f) => ({ ...f, opacity: 0, ms: reduced ? 0 : 900 })));
    if (import.meta.env.DEV) (window as unknown as Hook).__lost = lost.probe;
  });

  onCleanup(() => {
    lost?.dispose();
    lost = null;
    if (import.meta.env.DEV) delete (window as unknown as Hook).__lost;
  });

  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="lost"
      data-phase={status().phase}
      data-held={status().held}
      data-table={status().table}
      data-tilt={status().tilt}
      data-open={String(status().open)}
      data-returned={status().returned}
      data-edge={String(status().edge)}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-body select-none"
      style={{ "touch-action": "none" }}
      on:pointerdown={(e: PointerEvent) => e.pointerType === "touch" && setTouch(true)}
    >
      <canvas ref={canvas} data-testid="lost-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <div class="absolute top-4 left-4 right-4 flex items-center gap-3 pointer-events-none">
        <span class="pointer-events-auto" on:pointerdown={stop}>
          <HomePill scene={() => root} toward="moon" testid="lost-home" />
        </span>
      </div>
      <Show when={touch() && status().held}>
        <button
          type="button"
          data-testid="lost-letgo"
          class="press absolute right-5 bottom-40 rounded-full bg-night/80 text-starlight px-5 py-3 text-base font-semibold ring-1 ring-starlight/20 motion-safe:animate-pop-in"
          on:pointerdown={(e) => {
            e.stopPropagation();
            lost?.drop();
          }}
        >
          Let go
        </button>
      </Show>
      <div class="absolute inset-0 pointer-events-none" style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in-out` }} />
    </div>
  );
};

export default LostWorld;
