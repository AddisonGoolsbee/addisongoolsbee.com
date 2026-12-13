import { createEffect, createSignal, on, onCleanup, untrack, type Component } from "solid-js";
import { profileSrc, recursionLevel } from "../../utils/state";
import { copyStep } from "../../utils/recursion";
import { look } from "../../secrets/look";
import { portraitCss } from "../../secrets/render";
import { connectPortrait, portraitBurst, portraitPrepared } from "./bus";
import { createPortraitController, type PortraitMode } from "./controller";

const [portraitMode, setPortraitMode] = createSignal<PortraitMode>("plain");

export const portraitHidesImage = () => portraitMode() === "particles";

const ECHO_SCALE = 0.5;

function drawEcho(echo: HTMLCanvasElement, from: HTMLCanvasElement, face?: HTMLImageElement) {
  const w = Math.round(innerWidth * ECHO_SCALE);
  const h = Math.round(innerHeight * ECHO_SCALE);
  if (echo.width !== w || echo.height !== h) [echo.width, echo.height] = [w, h];
  const g = echo.getContext("2d")!;
  g.clearRect(0, 0, w, h);
  if (portraitMode() !== "particles" || !from.width) return;
  const level = recursionLevel();
  const step = copyStep(level) * ECHO_SCALE;
  for (let i = level; i >= 1; i--) g.drawImage(from, i * step, -i * step, w, h);
  const grid = face?.parentElement;
  if (!face || !grid || !look().filters.includes("quad")) return;
  const r = face.getBoundingClientRect();
  const k = from.width / innerWidth;
  for (const [cx, cy] of [[1, 0], [0, 1], [1, 1]]) {
    const dx = (cx * grid.clientWidth) / 2;
    const dy = (cy * grid.clientHeight) / 2;
    g.drawImage(from, r.x * k, r.y * k, r.width * k, r.height * k, (r.x + dx) * ECHO_SCALE, (r.y + dy) * ECHO_SCALE, r.width * ECHO_SCALE, r.height * ECHO_SCALE);
  }
}

const ParticlePortrait: Component<{ image?: HTMLImageElement }> = (props) => {
  let canvas!: HTMLCanvasElement;
  let echo!: HTMLCanvasElement;
  const [moving, setMoving] = createSignal(false);
  const [pieces, setPieces] = createSignal(0);

  createEffect(() => {
    if (!portraitPrepared()) return;
    const controller = untrack(() =>
      createPortraitController({
        canvas,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        phone: window.innerWidth < 640,
        onMode: (mode, count) => {
          setPortraitMode(mode);
          setPieces(count);
        },
        onMotion: setMoving,
        onDrawn: () => drawEcho(echo, canvas, props.image),
      }),
    );
    let disconnect: (() => void) | undefined;
    if (untrack(portraitBurst)) {
      disconnect = connectPortrait(controller);
      controller.start(untrack(profileSrc));
    } else {
      controller.prepare(untrack(profileSrc));
      createEffect(
        on(
          portraitBurst,
          (at) => {
            if (!at || disconnect) return;
            disconnect = connectPortrait(controller);
            void controller.reveal(at.x, at.y);
          },
          { defer: true },
        ),
      );
    }
    createEffect(on(profileSrc, (src) => controller.sync(src), { defer: true }));
    createEffect(() => controller.attachImage(props.image));
    createEffect(on([recursionLevel, portraitMode], () => (portraitMode() === "particles" ? controller.redraw() : drawEcho(echo, canvas, props.image)), { defer: true }));
    onCleanup(() => {
      disconnect?.();
      controller.destroy();
      setPortraitMode("plain");
      setPieces(0);
      setMoving(false);
      drawEcho(echo, canvas, props.image);
    });
  });

  return (
    <>
      <canvas
        ref={echo}
        data-testid="particle-echo"
        aria-hidden="true"
        class="fixed inset-0 w-full h-full pointer-events-none z-[549] print:hidden"
        style={portraitCss(look().filters)}
      />
      <canvas
        ref={canvas}
        data-testid="particle-portrait"
        data-portrait={portraitMode()}
        data-motion={moving() ? "moving" : "still"}
        data-pieces={pieces()}
        aria-hidden="true"
        class="fixed inset-0 w-full h-full pointer-events-none z-[550]"
        style={portraitCss(look().filters)}
      />
    </>
  );
};

export default ParticlePortrait;
