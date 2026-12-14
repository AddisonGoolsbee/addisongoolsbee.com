import { createEffect, createSignal, on, onCleanup, untrack, type Component } from "solid-js";
import { profileSrc, recursionLevel } from "../../utils/state";
import { copyOffset, stackFrame } from "../../utils/recursion";
import { look } from "../../secrets/look";
import { portraitCss } from "../../secrets/render";
import { connectPortrait, portraitBurst, portraitPrepared } from "./bus";
import { createPortraitController, type PortraitMode } from "./controller";

const [portraitMode, setPortraitMode] = createSignal<PortraitMode>("plain");

export const portraitHidesImage = () => portraitMode() === "particles";
const [moving, setMoving] = createSignal(false);
export const portraitMoving = moving;

const ECHO_SCALE = 0.5;

let face: HTMLImageElement | undefined;

function drawQuad(g: CanvasRenderingContext2D, from: HTMLCanvasElement) {
  const twins = face?.parentElement?.querySelectorAll<HTMLImageElement>(":scope > img[data-twin]");
  if (!face || !twins?.length || portraitMode() !== "particles" || !from.width) return;
  const r = face.getBoundingClientRect();
  const k = from.width / innerWidth;
  for (const twin of twins) {
    const t = twin.getBoundingClientRect();
    g.drawImage(from, r.x * k, r.y * k, r.width * k, r.height * k, t.x * ECHO_SCALE, t.y * ECHO_SCALE, t.width * ECHO_SCALE, t.height * ECHO_SCALE);
  }
}

function drawEcho(echo: HTMLCanvasElement, from: HTMLCanvasElement) {
  const w = Math.round(innerWidth * ECHO_SCALE);
  const h = Math.round(innerHeight * ECHO_SCALE);
  if (echo.width !== w || echo.height !== h) [echo.width, echo.height] = [w, h];
  const g = echo.getContext("2d")!;
  g.clearRect(0, 0, w, h);
  drawQuad(g, from);
  const level = recursionLevel();
  const frame = stackFrame();
  if (portraitMode() !== "particles" || !level || !frame || !from.width) return;
  for (let i = level; i >= 1; i--) {
    const at = copyOffset(i, frame);
    g.drawImage(from, at.x * ECHO_SCALE, at.y * ECHO_SCALE, w, h);
  }
}

const ParticlePortrait: Component<{ image?: HTMLImageElement }> = (props) => {
  let canvas!: HTMLCanvasElement;
  let echo!: HTMLCanvasElement;
  const [pieces, setPieces] = createSignal(0);
  createEffect(() => (face = props.image));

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
        onDrawn: () => drawEcho(echo, canvas),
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
            void controller.reveal().then(controller.explode);
          },
          { defer: true },
        ),
      );
    }
    createEffect(on(profileSrc, (src) => controller.sync(src), { defer: true }));
    createEffect(() => controller.attachImage(props.image));
    createEffect(on([recursionLevel, portraitMode, stackFrame], () => (portraitMode() === "particles" ? controller.redraw() : drawEcho(echo, canvas)), { defer: true }));
    onCleanup(() => {
      disconnect?.();
      controller.destroy();
      setPortraitMode("plain");
      setPieces(0);
      setMoving(false);
      drawEcho(echo, canvas);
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
