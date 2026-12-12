import { createEffect, createSignal, on, onCleanup, untrack, type Component } from "solid-js";
import { profileSrc } from "../../utils/state";
import { look } from "../../secrets/look";
import { portraitCss } from "../../secrets/render";
import { connectPortrait, portraitBurst, portraitPrepared } from "./bus";
import { createPortraitController, type PortraitMode } from "./controller";

const [portraitMode, setPortraitMode] = createSignal<PortraitMode>("plain");

export const portraitHidesImage = () => portraitMode() === "particles";

const ParticlePortrait: Component<{ image?: HTMLImageElement }> = (props) => {
  let canvas!: HTMLCanvasElement;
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
    onCleanup(() => {
      disconnect?.();
      controller.destroy();
      setPortraitMode("plain");
    });
  });

  return (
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
  );
};

export default ParticlePortrait;
