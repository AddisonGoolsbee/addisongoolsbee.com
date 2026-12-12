import { onCleanup, onMount } from "solid-js";

const DOTS = 14;
const COLORS = ["#ffcf3f", "#2fc6b3", "#ff4d6d", "#b9c2ff"];

export default function Trail() {
  let host!: HTMLDivElement;
  onMount(() => {
    const dots = Array.from({ length: DOTS }, (_, i) => {
      const d = document.createElement("span");
      d.className = "absolute rounded-full";
      Object.assign(d.style, { width: "8px", height: "8px", background: COLORS[i % COLORS.length], opacity: "0", transition: "opacity 0.5s, transform 0.5s" });
      host.append(d);
      return d;
    });
    let i = 0;
    let last = 0;
    const move = (e: PointerEvent) => {
      const now = performance.now();
      if (now - last < 24) return;
      last = now;
      const d = dots[i++ % DOTS];
      d.style.transition = "none";
      d.style.left = `${e.clientX - 4}px`;
      d.style.top = `${e.clientY - 4}px`;
      d.style.opacity = "0.9";
      d.style.transform = "scale(1)";
      void d.offsetWidth;
      d.style.transition = "opacity 0.6s, transform 0.6s";
      d.style.opacity = "0";
      d.style.transform = `scale(0.2) translateY(${8 + Math.random() * 10}px)`;
    };
    window.addEventListener("pointermove", move, { passive: true });
    onCleanup(() => window.removeEventListener("pointermove", move));
  });
  return <div ref={host} data-testid="cursor-trail" aria-hidden="true" class="fixed inset-0 z-[9000] pointer-events-none overflow-hidden" />;
}
