import { createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import { changelogVisible } from "../../utils/state";
import { freeFor, holdTakeover } from "../../utils/takeover";
import { cardReady } from "../../utils/cardReady";
import { coverHole } from "./holeCover";
import type { Start, StageState } from "./Stage";

type StageModule = typeof import("./Stage");
let loading: Promise<StageModule> | undefined;
const load = () => (loading ??= import("./Stage"));

const SPRING = "cubic-bezier(.34,1.56,.64,1)";

const BackstageCorner: Component<{ arrive?: "stage-door" | "mouse-hole" }> = (props) => {
  let button!: HTMLButtonElement;
  let curl!: HTMLSpanElement;
  let glint!: HTMLSpanElement;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rest = coarse ? 34 : 30;
  const [Stage, setStage] = createSignal<StageModule["default"]>();
  const [start, setStart] = createSignal<Start>();
  const [state, setState] = createSignal<"front" | StageState>("front");
  const [hover, setHover] = createSignal(false);
  const available = () => !changelogVisible() && state() === "front" && freeFor("backstage");
  holdTakeover("backstage", () => state() !== "front");
  const size = () => (!available() ? (state() === "turning" ? 40 : 0) : hover() ? 52 : rest);

  const prefetch = () => void load().then((m) => setStage(() => m.default));

  const begin = (s: Start) => {
    if (!available()) return;
    prefetch();
    setStart(s);
    setState("turning");
  };

  const ours = (e: PointerEvent) => {
    const s = start();
    return s?.kind === "pointer" && s.id === e.pointerId ? s : null;
  };

  const bend = (sizes: number[], duration: number) =>
    curl.animate(
      sizes.map((n) => ({ width: `${n}px`, height: `${n}px` })),
      { duration, easing: "ease-out" },
    );

  const wobble = () => {
    if (!calm) bend([rest, 62, 46, 55, 51, 52], 750);
  };

  onMount(() => {
    const by = props.arrive;
    if (by === "mouse-hole") coverHole();
    if (by) void cardReady(button.closest(".sky") as HTMLElement).then(() => begin({ kind: "arrive", by }));
    if (calm) return;
    if (!by) {
      const hello = setTimeout(() => {
        if (!available() || hover()) return;
        bend([rest, 78, 50, 66, 58, rest], 1800);
        glint.animate([{ backgroundPosition: "100% 0", opacity: 1 }, { backgroundPosition: "0% 0", opacity: 1 }, { backgroundPosition: "0% 0", opacity: 0 }], { duration: 1400, delay: 350, easing: "ease-in-out" });
      }, 900);
      onCleanup(() => clearTimeout(hello));
    }
    const flutter = setInterval(() => {
      if (!hover() && available() && !document.hidden) bend([rest, rest + 10, rest - 3, rest + 4, rest - 1, rest], 1300);
    }, 9000);
    onCleanup(() => clearInterval(flutter));
  });

  return (
    <>
      <button
        ref={button}
        type="button"
        data-testid="backstage-corner"
        data-state={state()}
        aria-label="Turn the page around"
        aria-hidden={!available()}
        tabIndex={available() ? 0 : -1}
        class="bs-own bs-corner fixed right-0 bottom-0 z-[1900] w-16 h-16 rounded-tl-[28px] cursor-grab outline-offset-[-4px] [-webkit-tap-highlight-color:transparent]"
        style={{ "touch-action": "none", "pointer-events": available() ? "auto" : "none" }}
        onPointerEnter={(e) => {
          prefetch();
          if (e.pointerType !== "mouse") return;
          setHover(true);
          wobble();
        }}
        onPointerLeave={() => setHover(false)}
        onFocus={prefetch}
        onPointerDown={(e) => {
          if (e.button > 0) return;
          e.preventDefault();
          button.setPointerCapture(e.pointerId);
          begin({ kind: "pointer", id: e.pointerId, startX: e.clientX, x: e.clientX, released: false });
        }}
        onPointerMove={(e) => {
          const s = ours(e);
          if (s) s.x = e.clientX;
        }}
        onPointerUp={(e) => {
          const s = ours(e);
          if (s) s.released = true;
        }}
        onPointerCancel={(e) => {
          const s = ours(e);
          if (s) s.released = true;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") begin({ kind: "key" });
        }}
        onClick={(e) => {
          if (e.detail === 0) begin({ kind: "key" });
        }}
      >
        <span
          ref={curl}
          aria-hidden="true"
          class="absolute right-0 bottom-0 origin-bottom-right pointer-events-none"
          style={{
            width: `${size()}px`,
            height: `${size()}px`,
            transition: calm ? "none" : `width .55s ${SPRING}, height .55s ${SPRING}`,
          }}
        >
          <span
            class="absolute inset-0"
            style={{
              "clip-path": "polygon(100% 0, 100% 100%, 0 100%)",
              background: "radial-gradient(circle at 100% 100%, rgba(255,184,96,.55), rgba(255,140,40,.12) 45%, transparent 75%), #0c0805",
            }}
          />
          <span class="absolute inset-0" style={{ filter: "drop-shadow(-2px -2px 3px rgba(0,0,0,.6))" }}>
            <span
              class="absolute inset-0"
              style={{
                "clip-path": "polygon(0 0, 100% 0, 0 100%)",
                background:
                  "repeating-linear-gradient(118deg, rgba(120,80,40,.0) 0 3px, rgba(120,80,40,.16) 3px 4px), linear-gradient(to top left, #fff1cf 50%, #e2c18c 62%, #b88e58 100%)",
                "border-top-left-radius": "30%",
              }}
            />
            <span
              ref={glint}
              data-testid="backstage-glint"
              class="absolute inset-0 opacity-0"
              style={{
                "clip-path": "polygon(0 0, 100% 0, 0 100%)",
                background: "linear-gradient(115deg, transparent 38%, rgba(255,255,255,.9) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat",
              }}
            />
          </span>
        </span>
      </button>
      <Show when={Stage() && start()} keyed>
        {(s) => {
          const Active = Stage()!;
          return (
            <Active
              sky={button.closest(".sky") as HTMLElement}
              corner={button}
              start={s}
              onState={setState}
              onClose={() => {
                setStart(undefined);
                setState("front");
              }}
            />
          );
        }}
      </Show>
    </>
  );
};

export default BackstageCorner;
