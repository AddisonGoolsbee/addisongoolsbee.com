import { useNavigate } from "@solidjs/router";
import { Show, createSignal, onCleanup, onMount } from "solid-js";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { createLab, type Lab as LabScene, type LabStatus } from "./scene";
import { PLACE } from "../impossible/place";

const PLACES: Record<string, string> = { room: "Physics lab", pebble: "Pebble", kumquat: "Kumquat", space: "Open space", fold: PLACE };

const Lab = () => {
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let lab: LabScene | null = null;
  const navigate = useNavigate();
  const arrival = take();
  const [status, setStatus] = createSignal<LabStatus>({ held: "", field: "room", grounded: false, launches: 0, throws: 0, door: 0 });
  const [touch, setTouch] = createSignal(false);
  const [muted, setMuted] = createSignal(false);
  const [toast, setToast] = createSignal("");
  let toastTimer = 0;

  onMount(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    lab = createLab({
      root,
      canvas,
      reduced,
      onStatus: (s) => {
        const prev = status();
        if ((Object.keys(s) as (keyof LabStatus)[]).some((k) => prev[k] !== s[k])) setStatus(s);
      },
      arrival,
      leave: (route, handoff) => leave(navigate, route, handoff, canvas),
      shown: dissolve,
      onToast: (text) => {
        setToast(text);
        clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => setToast(""), 2600);
      },
    });
    root.dataset.ready = "1";
    if (import.meta.env.DEV) (window as unknown as { __lab: LabScene["probe"] }).__lab = lab.probe;
  });

  onCleanup(() => {
    clearTimeout(toastTimer);
    lab?.dispose();
    lab = null;
    if (import.meta.env.DEV) delete (window as unknown as { __lab?: unknown }).__lab;
  });

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") setTouch(true);
  };
  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="lab"
      data-held={status().held}
      data-door={status().door}
      data-field={status().field}
      data-grounded={String(status().grounded)}
      data-launches={status().launches}
      data-throws={status().throws}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-body select-none"
      style={{ "touch-action": "none" }}
      on:pointerdown={onPointerDown}
    >
      <canvas ref={canvas} data-testid="lab-canvas" class="absolute inset-0 w-full h-full block" />

      <div class="absolute top-4 left-4 right-4 flex items-center gap-3 pointer-events-none">
        <HomePill scene={() => root} toward="moon" testid="lab-home" class="press pointer-events-auto rounded-full bg-moonlit text-ink px-4 py-2 text-base font-semibold 2xl:px-6 2xl:py-3 2xl:text-xl">
          ← Home
        </HomePill>
        <div data-testid="lab-place" class="rounded-full bg-night/70 px-3 py-1.5 font-display text-sm sm:text-base text-starlight/90 ring-1 ring-starlight/10">
          {PLACES[status().field]}
        </div>
        <button
          type="button"
          data-testid="lab-mute"
          aria-pressed={muted()}
          aria-label={muted() ? "Sound on" : "Sound off"}
          class="press pointer-events-auto ml-auto rounded-full bg-night/70 text-starlight px-3 py-2 text-sm ring-1 ring-starlight/10"
          on:pointerdown={stop}
          onClick={() => {
            setMuted(!muted());
            lab?.setMuted(muted());
          }}
        >
          {muted() ? "Sound off" : "Sound on"}
        </button>
      </div>

      <Show when={toast()}>
        <div class="absolute top-20 inset-x-0 flex justify-center pointer-events-none px-4">
          <p data-testid="lab-toast" role="status" class="rounded-full bg-moonlit text-ink font-display px-4 py-1.5 text-sm sm:text-base shadow-float motion-safe:animate-pop-in">
            {toast()}
          </p>
        </div>
      </Show>

      <Show when={touch() && status().held}>
        <button
          type="button"
          data-testid="lab-drop"
          class="press absolute right-5 bottom-40 rounded-full bg-night/80 text-starlight px-5 py-3 text-base font-semibold ring-1 ring-starlight/20 motion-safe:animate-pop-in"
          on:pointerdown={(e) => {
            e.stopPropagation();
            lab?.drop();
          }}
        >
          Set down
        </button>
      </Show>
    </div>
  );
};

export default Lab;
