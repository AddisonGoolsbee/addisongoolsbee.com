import { createEffect, onCleanup, onMount, untrack, type Component } from "solid-js";
import { takeover } from "../../utils/takeover";
import type { Mesh } from "../moon/mesh";
import { createMoonRenderer, type Body } from "../moon/renderer";
import type { Home } from "./layout";
import { animateToy, type Pose } from "./toy";
import type { DestinationId } from "./destinations";

const Planet: Component<{
  name: string;
  destination: DestinationId;
  meshes: () => Mesh[];
  frame: number;
  reach: number;
  delay: number;
  home: Home;
  pose: (p: Pose, scale: number) => Body[];
}> = (props) => {
  let wrapper!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    let renderer: ReturnType<typeof createMoonRenderer> = null;
    try {
      renderer = createMoonRenderer(canvas, props.meshes());
    } catch (error) {
      console.warn(`planet ${props.name} unavailable`, error);
    }
    if (!renderer) return;
    const scale = 2 / props.frame;
    const toy = animateToy({ wrapper, canvas, renderer, reach: props.reach / props.frame, destination: props.destination, layer: "planet", pose: (p) => props.pose(p, scale) });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let last: Home | undefined;
    createEffect(() => {
      const { x, y, r } = props.home;
      if (last && untrack(takeover) !== "backstage") toy.shift(last.x - x, last.y - y);
      last = props.home;
      const size = r * props.frame;
      wrapper.style.width = wrapper.style.height = `${size}px`;
      wrapper.style.left = `${x - size / 2}px`;
      wrapper.style.top = `${y - size / 2}px`;
      renderer!.resize(size, dpr);
      toy.draw();
    });

    onCleanup(() => {
      toy.destroy();
      renderer!.destroy();
    });
  });

  return (
    <div ref={wrapper} aria-hidden="true" class="fixed pointer-events-none z-[100] print:hidden">
      <canvas
        ref={canvas}
        data-testid={`planet-${props.name}`}
        data-state="home"
        class="block w-full h-full animate-pop-in"
        style={{ "animation-delay": `${props.delay}s` }}
      />
    </div>
  );
};

export default Planet;
