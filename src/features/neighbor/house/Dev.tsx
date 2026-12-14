import { onCleanup, onMount } from "solid-js";
import { Group, PerspectiveCamera } from "three";
import HomePill from "../../../components/HomePill";
import Stylesheet from "../../../components/Stylesheet";
import liveCss from "../../../index.css?inline";
import { createInteract } from "../../../engine/interact";
import { Controls, Look, bindLook, createTouchControls } from "../../../engine/look";
import type { Place as PlaceId } from "../../../engine/portals";
import type { Place, PlaceContext } from "../../../engine/realm";
import { createRenderer, disposeShared, fit } from "../../../engine/style";
import { buildHouse } from ".";

export default function HouseDev() {
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = createRenderer(canvas);
    const camera = new PerspectiveCamera(70, 1, 0.05, 2400);
    const overlay = new Group();
    camera.add(overlay);
    const look = new Look();
    const controls = new Controls();
    const touch = createTouchControls(root, controls);
    const binding = bindLook(canvas, look, { controls, claim: touch.claim });
    let place: Place | null = null;
    const interact = createInteract({ root, surface: canvas, camera, look, intercept: (s) => !!place?.intercept?.(s) });
    const offs: (() => void)[] = [];
    const ctx: PlaceContext = {
      id: "neighbor" as string as PlaceId,
      renderer,
      camera,
      overlay,
      look,
      controls,
      touch,
      interact,
      reduced,
      register: (t) => interact.register(t),
      own: (fn) => void offs.push(fn),
      current: () => true,
      ready: () => false,
      windowed: () => false,
      cross: () => false,
      listen: (type, fn) => {
        window.addEventListener(type, fn);
        offs.push(() => window.removeEventListener(type, fn));
      },
      suspend: (on) => binding.suspend(on),
    };
    const build = buildHouse(ctx, { handoff: null });
    let step = build.next();
    while (!step.done) step = build.next();
    const built = step.value;
    place = built;
    built.attach?.({ root });
    built.enter({ kind: "cold" });

    let raf = 0;
    let last = 0;
    let frame = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      built.frame(dt);
      interact.update();
      renderer.render(built.scene, camera);
      root.dataset.frame = String(++frame);
    };
    const observer = new ResizeObserver(() => fit(renderer, camera, root));
    observer.observe(root);
    fit(renderer, camera, root);
    raf = requestAnimationFrame(tick);
    root.dataset.ready = "1";

    onCleanup(() => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      built.leave();
      built.dispose();
      offs.splice(0).forEach((fn) => fn());
      binding.dispose();
      touch.dispose();
      interact.dispose();
      disposeShared();
      renderer.dispose();
      renderer.forceContextLoss();
    });
  });

  return (
    <>
      <Stylesheet css={liveCss} />
      <div ref={root} data-testid="neighbor-house" class="fixed inset-0 overflow-hidden bg-space select-none" style={{ "touch-action": "none" }}>
        <canvas ref={canvas} data-testid="neighbor-house-canvas" class="absolute inset-0 w-full h-full block outline-none" />
        <div class="absolute top-4 left-4 pointer-events-none">
          <HomePill scene={() => root} testid="neighbor-house-home" />
        </div>
      </div>
    </>
  );
}
