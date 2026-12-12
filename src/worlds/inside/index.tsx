import { useNavigate } from "@solidjs/router";
import { Show, createSignal, onCleanup, onMount } from "solid-js";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { createInside, type Inside, type InsideStatus } from "./world";

type Hook = { __inside?: Inside["probe"] };

const InsideWorld = () => {
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let inside: Inside | null = null;
  const navigate = useNavigate();
  const arrival = take();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [status, setStatus] = createSignal<InsideStatus>({ phase: "play", held: "", under: false, cap: 0, seal: true, open: false, grounded: false });
  const [touch, setTouch] = createSignal(window.matchMedia("(pointer: coarse)").matches);
  const [muted, setMuted] = createSignal(false);
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: reduced || arrival ? 0 : 1, ms: 0 });

  onMount(() => {
    inside = createInside({
      root,
      canvas,
      reduced,
      onStatus: (s) => {
        const prev = status();
        if ((Object.keys(s) as (keyof InsideStatus)[]).some((k) => prev[k] !== s[k])) setStatus(s);
      },
      arrival,
      onHandoff: (h) => leave(navigate, "/station", h, canvas),
      onRendered: dissolve,
    });
    root.dataset.ready = "1";
    requestAnimationFrame(() => setFade((f) => ({ ...f, opacity: 0, ms: reduced ? 0 : 1200 })));
    if (import.meta.env.DEV) (window as unknown as Hook).__inside = inside.probe;
  });

  onCleanup(() => {
    inside?.dispose();
    inside = null;
    if (import.meta.env.DEV) delete (window as unknown as Hook).__inside;
  });

  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="inside"
      data-phase={status().phase}
      data-held={status().held}
      data-under={String(status().under)}
      data-cap={status().cap}
      data-seal={String(status().seal)}
      data-open={String(status().open)}
      data-grounded={String(status().grounded)}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-body select-none"
      style={{ "touch-action": "none" }}
      on:pointerdown={(e: PointerEvent) => e.pointerType === "touch" && setTouch(true)}
    >
      <canvas ref={canvas} data-testid="inside-canvas" class="absolute inset-0 w-full h-full block outline-none" />
      <div
        class="absolute inset-0 pointer-events-none transition-opacity duration-500"
        style={{ background: "radial-gradient(ellipse at 50% 40%, rgba(47,198,179,0.05), rgba(10,60,90,0.55))", opacity: status().under ? 1 : 0 }}
      />
      <div class="absolute top-4 left-4 right-4 flex items-center gap-3 pointer-events-none">
        <span class="pointer-events-auto" on:pointerdown={stop}>
          <HomePill scene={() => root} toward="moon" testid="inside-home" class="press inline-block rounded-full bg-moonlit-hi text-ink px-4 py-2 text-base font-semibold">
            ← Home
          </HomePill>
        </span>
        <button
          type="button"
          data-testid="inside-mute"
          aria-pressed={muted()}
          class="press pointer-events-auto ml-auto mr-20 rounded-full bg-night/70 text-starlight px-3 py-2 text-sm ring-1 ring-starlight/10"
          on:pointerdown={stop}
          onClick={() => {
            setMuted(!muted());
            inside?.setMuted(muted());
          }}
        >
          {muted() ? "Sound off" : "Sound on"}
        </button>
      </div>
      <Show when={touch() && status().held}>
        <button
          type="button"
          data-testid="inside-letgo"
          class="press absolute right-5 bottom-40 rounded-full bg-night/80 text-starlight px-5 py-3 text-base font-semibold ring-1 ring-starlight/20 motion-safe:animate-pop-in"
          on:pointerdown={(e) => {
            e.stopPropagation();
            inside?.drop();
          }}
        >
          Let go
        </button>
      </Show>
      <div class="absolute inset-0 pointer-events-none" style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in-out` }} />
    </div>
  );
};

export default InsideWorld;
