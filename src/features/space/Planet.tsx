import { createEffect, on, onCleanup, onMount, untrack, type Component } from "solid-js";
import { takeover } from "../../utils/takeover";
import type { Mesh } from "../moon/mesh";
import { createMoonRenderer, type Body } from "../moon/renderer";
import type { Home } from "./layout";
import { animateToy, type Band, type Pose } from "./toy";
import { knocks, unlocked, type DestinationId } from "./destinations";

const SWELL = 0.16;
const GLOW = 0.1;

export interface PlanetPose extends Pose {
  scale: number;
  glow: number;
}

const Planet: Component<{
  testid: string;
  destination: DestinationId;
  layer: "planet" | "moon";
  meshes: () => Mesh[];
  frame: number;
  reach: number;
  delay: number;
  home: Home;
  band?: Band;
  pose: (p: PlanetPose) => Body[];
}> = (props) => {
  let wrapper!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    let renderer: ReturnType<typeof createMoonRenderer> = null;
    try {
      renderer = createMoonRenderer(canvas, props.meshes());
    } catch (error) {
      console.warn(`${props.testid} unavailable`, error);
    }
    if (!renderer) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scale = 2 / props.frame;
    const near = () => knocks()[props.destination] ?? 0;
    let glow = 0;
    let last = 0;
    const toy = animateToy({
      wrapper,
      canvas,
      renderer,
      reach: props.reach / props.frame,
      destination: props.destination,
      layer: props.layer,
      band: props.band,
      pose: (p) => {
        glow = calm ? near() * GLOW : glow + (near() * GLOW - glow) * (1 - Math.exp(-(p.t - last) * 4));
        last = p.t;
        return props.pose({ ...p, scale, glow });
      },
    });

    createEffect(() => {
      const { x, y, r } = props.home;
      toy.place(x, y, r * props.frame, untrack(takeover) !== "backstage");
    });
    createEffect(() => {
      canvas.dataset.near = String(near());
      toy.swell(near() * SWELL);
    });
    createEffect(on(() => unlocked(props.destination), (yes) => yes && toy.shake(1), { defer: true }));

    onCleanup(() => {
      toy.destroy();
      renderer!.destroy();
    });
  });

  return (
    <div ref={wrapper} aria-hidden="true" data-planet class="fixed pointer-events-none z-[560] print:hidden">
      <canvas
        ref={canvas}
        data-testid={props.testid}
        data-state="home"
        class="block w-full h-full animate-pop-in"
        style={{ "animation-delay": `${props.delay}s` }}
      />
    </div>
  );
};

export default Planet;
