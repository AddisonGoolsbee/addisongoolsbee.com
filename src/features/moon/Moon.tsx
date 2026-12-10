import { createEffect, onCleanup, onMount, type Component } from "solid-js";
import { moonMesh, moonletMesh } from "./mesh";
import { createMoonRenderer, type Body } from "./renderer";
import { animateToy } from "../space/toy";

const CANVAS = 3.4;
const R = 1.6 / CANVAS;

function rotation(yaw: number, pitch: number, roll: number) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return new Float32Array([
    cr * cy + sr * sp * sy, sr * cp, -cr * sy + sr * sp * cy,
    -sr * cy + cr * sp * sy, cr * cp, sr * sy + cr * sp * cy,
    cp * sy, -sp, cp * cy,
  ]);
}

const Moon: Component<{ image?: HTMLImageElement }> = (props) => {
  let wrapper!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    let renderer: ReturnType<typeof createMoonRenderer> = null;
    try {
      renderer = createMoonRenderer(canvas, [moonMesh(), moonletMesh()]);
    } catch (error) {
      console.warn("moon unavailable", error);
    }
    if (!renderer) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let img: HTMLImageElement | undefined;

    const toy = animateToy({
      wrapper,
      canvas,
      renderer,
      reach: (R / 2) * 1.1,
      destination: "moon",
      layer: "moon",
      pose: ({ t, toy, tilt }): Body[] => {
        const spin = 0.6 + t * 0.07 + toy.angle;
        const orbit = 2.2 + t * 0.35 + toy.angle * 0.4;
        const lean = 0.42;
        const ox = Math.cos(orbit) * 1.45 * R;
        const oz = Math.sin(orbit) * 1.45 * R;
        return [
          { rot: rotation(spin + tilt.x * 0.5, 0.25 + tilt.y * 0.35 + toy.wobY, -0.2 + toy.wobX), offset: [0, 0, 0], scale: R },
          {
            rot: rotation(orbit * 2.3, orbit * 1.7, 0.4),
            offset: [ox * Math.cos(lean) + tilt.x * 0.06, ox * Math.sin(lean) - tilt.y * 0.04, oz],
            scale: R * 0.17,
          },
        ];
      },
    });

    const place = () => {
      if (!img || !img.naturalWidth) return;
      const aspect = img.naturalHeight / img.naturalWidth;
      const w = Math.min(img.offsetWidth, img.offsetHeight / aspect);
      const h = w * aspect;
      const left = img.offsetLeft + (img.offsetWidth - w) / 2;
      const top = img.offsetTop + (img.offsetHeight - h) / 2;
      const radius = w * 0.092;
      const size = radius * CANVAS;
      wrapper.style.width = wrapper.style.height = `${size}px`;
      wrapper.style.left = `${left + w * 0.77 - size / 2}px`;
      wrapper.style.top = `${top + h * 0.12 - size / 2}px`;
      renderer!.resize(size, dpr);
      toy.draw();
    };

    const ro = new ResizeObserver(place);
    createEffect(() => {
      if (img) {
        ro.unobserve(img);
        img.removeEventListener("load", place);
      }
      img = props.image;
      if (!img) return;
      ro.observe(img);
      img.addEventListener("load", place);
      place();
    });

    onCleanup(() => {
      toy.destroy();
      ro.disconnect();
      img?.removeEventListener("load", place);
      renderer!.destroy();
    });
  });

  return (
    <div ref={wrapper} aria-hidden="true" class="absolute pointer-events-none z-[-20]">
      <canvas ref={canvas} data-testid="moon" data-state="home" class="block w-full h-full animate-pop-in" />
    </div>
  );
};

export default Moon;
