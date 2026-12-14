import { createEffect, createSignal, on, onCleanup, untrack, type Component } from "solid-js";
import { profileSrc } from "../../utils/state";
import { hatLayer, wornHat } from "../../secrets/spots/Props";
import { connectPortrait, portraitBurst, portraitMode, portraitMoving, portraitPrepared, setPortraitMode, setPortraitMoving } from "./bus";
import { portraitParticlesAllowed } from "./allowed";
import { createPortraitController } from "./controller";

const ParticlePortrait: Component<{ image?: HTMLImageElement }> = (props) => {
  let canvas!: HTMLCanvasElement;
  const [pieces, setPieces] = createSignal(0);

  createEffect(() => {
    if (!portraitPrepared() || !portraitParticlesAllowed()) return;
    const hat = wornHat();
    const src = untrack(profileSrc);
    const controller = untrack(() =>
      createPortraitController({
        canvas,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        phone: window.innerWidth < 640,
        onMode: (mode, count) => {
          setPortraitMode(mode);
          setPieces(count);
        },
        onMotion: setPortraitMoving,
        dress: hat ? (w, h) => hatLayer(hat, src, w, h) : undefined,
      }),
    );
    const disconnect = connectPortrait(controller);
    if (untrack(portraitBurst)) controller.start(src);
    else {
      controller.prepare(src);
      createEffect(on(portraitBurst, (at) => at && void controller.reveal().then(controller.explode), { defer: true }));
    }
    createEffect(() => controller.attachImage(props.image));
    onCleanup(() => {
      disconnect();
      controller.destroy();
      setPortraitMode("plain");
      setPieces(0);
      setPortraitMoving(false);
    });
  });

  return (
    <canvas
      ref={canvas}
      data-testid="particle-portrait"
      data-portrait={portraitMode()}
      data-motion={portraitMoving() ? "moving" : "still"}
      data-pieces={pieces()}
      aria-hidden="true"
      class="fixed inset-0 w-full h-full pointer-events-none z-[550]"
    />
  );
};

export default ParticlePortrait;
