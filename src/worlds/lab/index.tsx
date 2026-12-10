import { A, useNavigate } from "@solidjs/router";
import { Show, createSignal, onCleanup, onMount } from "solid-js";
import { createLab, type Lab as LabScene, type LabStatus } from "./scene";

const PLACES: Record<string, string> = { room: "Physics lab", pebble: "Pebble", kumquat: "Kumquat", space: "Open space" };

const Lab = () => {
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let lab: LabScene | null = null;
  const navigate = useNavigate();
  const [status, setStatus] = createSignal<LabStatus>({ held: "", field: "room", grounded: false, launches: 0, throws: 0 });
  const [touch, setTouch] = createSignal(false);
  const [hinted, setHinted] = createSignal(false);
  const [muted, setMuted] = createSignal(false);
  const [toast, setToast] = createSignal("");
  let toastTimer = 0;
  const [stick, setStick] = createSignal<{ x: number; y: number; dx: number; dy: number } | null>(null);
  let stickId = -1;

  onMount(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    lab = createLab({
      root,
      canvas,
      reduced,
      onStatus: (s) => {
        const prev = status();
        if (prev.held !== s.held || prev.field !== s.field || prev.grounded !== s.grounded || prev.launches !== s.launches || prev.throws !== s.throws) setStatus(s);
      },
      onHome: () => navigate("/"),
      onToast: (text) => {
        setToast(text);
        clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => setToast(""), 2600);
      },
    });
    root.dataset.ready = "1";
    if (import.meta.env.DEV) (window as unknown as { __lab: LabScene["probe"] }).__lab = lab.probe;
    const timer = setTimeout(() => setHinted(true), 9000);
    onCleanup(() => clearTimeout(timer));
  });

  onCleanup(() => {
    clearTimeout(toastTimer);
    lab?.dispose();
    lab = null;
    if (import.meta.env.DEV) delete (window as unknown as { __lab?: unknown }).__lab;
  });

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    setTouch(true);
    if (stickId >= 0 || e.clientX > window.innerWidth * 0.45 || e.clientY < window.innerHeight * 0.4) return;
    stickId = e.pointerId;
    setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  };
  const onPointerMove = (e: PointerEvent) => {
    const s = stick();
    if (e.pointerId !== stickId || !s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const len = Math.hypot(dx, dy);
    const k = len > 56 ? 56 / len : 1;
    setStick({ ...s, dx: dx * k, dy: dy * k });
    lab?.setStick((dx * k) / 56, (dy * k) / 56);
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = -1;
    setStick(null);
    lab?.setStick(0, 0);
  };
  const stop = (e: Event) => e.stopPropagation();

  return (
    <div
      ref={root}
      data-testid="lab"
      data-held={status().held}
      data-field={status().field}
      data-grounded={String(status().grounded)}
      data-launches={status().launches}
      data-throws={status().throws}
      class="fixed inset-0 overflow-hidden bg-space text-starlight font-body select-none"
      style={{ "touch-action": "none" }}
      on:pointerdown={onPointerDown}
      on:pointermove={onPointerMove}
      on:pointerup={onPointerUp}
      on:pointercancel={onPointerUp}
    >
      <canvas ref={canvas} data-testid="lab-canvas" class="absolute inset-0 w-full h-full block" />

      <div class="absolute top-4 left-4 right-4 flex items-center gap-3 pointer-events-none">
        <A href="/" data-testid="lab-home" class="press pointer-events-auto rounded-full bg-moonlit text-ink px-4 py-2 text-base font-semibold" on:pointerdown={stop}>
          ← Home
        </A>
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

      <div
        class="absolute bottom-5 inset-x-0 flex justify-center pointer-events-none px-4 transition-opacity duration-1000"
        style={{ opacity: hinted() && !touch() ? 0 : 1 }}
      >
        <p data-testid="lab-hint" class="text-center text-xs sm:text-sm text-starlight/80 bg-night/65 rounded-full px-4 py-1.5">
          {touch()
            ? "Left thumb walks, drag to look, tap a thing to pick it up and tap again to throw"
            : "Move the mouse to look, WASD to walk, Space to jump, click a thing to pick it up and click again to throw"}
        </p>
      </div>

      <Show when={touch()}>
        <Show when={stick()} fallback={<div class="absolute left-10 bottom-20 w-28 h-28 rounded-full ring-2 ring-starlight/20 pointer-events-none" />}>
          {(s) => (
            <div class="absolute pointer-events-none" style={{ left: `${s().x}px`, top: `${s().y}px` }}>
              <div class="absolute -left-14 -top-14 w-28 h-28 rounded-full bg-night/40 ring-2 ring-starlight/30" />
              <div class="absolute -left-7 -top-7 w-14 h-14 rounded-full bg-moonlit/90 shadow-float" style={{ transform: `translate(${s().dx}px, ${s().dy}px)` }} />
            </div>
          )}
        </Show>
        <div class="absolute right-5 bottom-16 flex flex-col items-end gap-3" on:pointerdown={stop}>
          <Show when={status().held}>
            <button
              type="button"
              data-testid="lab-drop"
              class="press pointer-events-auto rounded-full bg-night/80 text-starlight px-5 py-3 text-base font-semibold ring-1 ring-starlight/20 motion-safe:animate-pop-in"
              on:pointerdown={() => lab?.drop()}
            >
              Set down
            </button>
          </Show>
          <button
            type="button"
            data-testid="lab-jump"
            aria-label="Jump"
            class="press pointer-events-auto w-20 h-20 rounded-full bg-moonlit text-ink text-lg font-semibold"
            on:pointerdown={() => lab?.setJump(true)}
            on:pointerup={() => lab?.setJump(false)}
            on:pointercancel={() => lab?.setJump(false)}
            on:pointerleave={() => lab?.setJump(false)}
          >
            Jump
          </button>
        </div>
      </Show>
    </div>
  );
};

export default Lab;
