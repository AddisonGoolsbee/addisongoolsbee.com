import { createEffect, on, onCleanup, onMount, untrack, type Component } from "solid-js";
import { takeover } from "../../utils/takeover";
import type { Mesh } from "../moon/mesh";
import { createMoonRenderer, type Body, type MoonRenderer } from "../moon/renderer";
import type { Home } from "./layout";
import { animateToy, type Band, type Pose } from "./toy";
import { knocks, unlocked, type DestinationId } from "./destinationState";

const SWELL = 0.16;
const GLOW = 0.1;

export interface PlanetPose extends Pose {
  scale: number;
  glow: number;
}

export function planetCanvases() {
  const kept = new Map<string, { canvas: HTMLCanvasElement; renderer: MoonRenderer | null }>();
  return {
    get(testid: string, meshes: () => Mesh[]) {
      let k = kept.get(testid);
      if (!k) {
        const canvas = document.createElement("canvas");
        canvas.dataset.testid = testid;
        canvas.className = "block w-full h-full animate-pop-in";
        let renderer: MoonRenderer | null = null;
        try {
          renderer = createMoonRenderer(canvas, meshes());
        } catch (error) {
          console.warn(`${testid} unavailable`, error);
        }
        kept.set(testid, (k = { canvas, renderer }));
      }
      k.canvas.dataset.state = "home";
      return k;
    },
    dispose() {
      for (const k of kept.values()) k.renderer?.destroy();
      kept.clear();
    },
  };
}

const Planet: Component<{
  canvases: ReturnType<typeof planetCanvases>;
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
  const { canvas, renderer } = props.canvases.get(props.testid, props.meshes);
  canvas.style.animationDelay = `${props.delay}s`;

  onMount(() => {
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

    onCleanup(toy.destroy);
  });

  return (
    <div ref={wrapper} aria-hidden="true" data-planet class="fixed pointer-events-none z-[560] print:hidden">
      {canvas}
    </div>
  );
};

export default Planet;
