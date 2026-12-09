import { createEffect, onCleanup, onMount, type Component } from "solid-js";
import { moonMesh, moonletMesh } from "./mesh";
import { createMoonRenderer, type Body } from "./renderer";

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
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: ReturnType<typeof createMoonRenderer> = null;
    try {
      renderer = createMoonRenderer(canvas, [moonMesh(), moonletMesh()]);
    } catch (error) {
      console.warn("moon unavailable", error);
    }
    if (!renderer) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let img: HTMLImageElement | undefined;
    let raf = 0;
    let last = 0;
    let t = 0;
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

    const draw = () => {
      const spin = 0.6 + t * 0.07;
      const orbit = 2.2 + t * 0.35;
      const lean = 0.42;
      const ox = Math.cos(orbit) * 1.45 * R;
      const oz = Math.sin(orbit) * 1.45 * R;
      const bodies: Body[] = [
        { rot: rotation(spin + tilt.x * 0.5, 0.25 + tilt.y * 0.35, -0.2), offset: [0, 0, 0], scale: R },
        {
          rot: rotation(orbit * 2.3, orbit * 1.7, 0.4),
          offset: [ox * Math.cos(lean) + tilt.x * 0.06, ox * Math.sin(lean) - tilt.y * 0.04, oz],
          scale: R * 0.17,
        },
      ];
      renderer!.draw(bodies);
    };

    const place = () => {
      if (!img || !img.naturalWidth) return;
      const aspect = img.naturalHeight / img.naturalWidth;
      const w = Math.min(img.offsetWidth, img.offsetHeight / aspect);
      const h = w * aspect;
      const left = img.offsetLeft + (img.offsetWidth - w) / 2;
      const top = img.offsetTop + (img.offsetHeight - h) / 2;
      const radius = w * 0.092;
      const size = radius * CANVAS;
      canvas.style.width = canvas.style.height = `${size}px`;
      canvas.style.left = `${left + w * 0.77 - size / 2}px`;
      canvas.style.top = `${top + h * 0.12 - size / 2}px`;
      renderer!.resize(size, dpr);
      draw();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      t += dt;
      const k = 1 - Math.exp(-dt * 3);
      tilt.x += (tilt.tx - tilt.x) * k;
      tilt.y += (tilt.ty - tilt.y) * k;
      draw();
    };

    const onPointer = (e: PointerEvent) => {
      tilt.tx = (e.clientX / window.innerWidth) * 2 - 1;
      tilt.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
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

    if (!calm) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      document.addEventListener("visibilitychange", onVisibility);
      onVisibility();
    }

    onCleanup(() => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      img?.removeEventListener("load", place);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      renderer!.destroy();
    });
  });

  return (
    <canvas
      ref={canvas}
      data-testid="moon"
      aria-hidden="true"
      class="absolute pointer-events-none z-[-20] animate-pop-in motion-reduce:animate-none"
    />
  );
};

export default Moon;
