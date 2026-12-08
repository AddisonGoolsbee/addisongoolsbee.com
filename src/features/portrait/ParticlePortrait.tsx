import { createEffect, createSignal, on, onCleanup, onMount, type Component } from "solid-js";
import { isBlurry, profileSrc } from "../../utils/state";
import { connectPortrait } from "./bus";
import { createPortraitController, type PortraitMode } from "./controller";

const [portraitMode, setPortraitMode] = createSignal<PortraitMode>("loading");

export const portraitHidesImage = () => portraitMode() !== "plain";

const ParticlePortrait: Component<{ image?: HTMLImageElement }> = (props) => {
  let canvas!: HTMLCanvasElement;
  const [moving, setMoving] = createSignal(false);
  const [pieces, setPieces] = createSignal(0);

  onMount(() => {
    const controller = createPortraitController({
      canvas,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      phone: window.innerWidth < 640,
      onMode: (mode, count) => {
        setPortraitMode(mode);
        setPieces(count);
      },
      onMotion: setMoving,
    });
    const disconnect = connectPortrait(controller);
    controller.start(profileSrc());
    createEffect(on(profileSrc, (src) => controller.sync(src), { defer: true }));
    createEffect(() => controller.attachImage(props.image));
    onCleanup(() => {
      disconnect();
      controller.destroy();
      setPortraitMode("loading");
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
      style={{ filter: isBlurry() ? "blur(8px)" : "none" }}
    />
  );
};

export default ParticlePortrait;
