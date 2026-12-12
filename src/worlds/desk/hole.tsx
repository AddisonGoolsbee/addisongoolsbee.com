import { useNavigate } from "@solidjs/router";
import { onCleanup, onMount, type Component } from "solid-js";
import { dissolve, still } from "../../engine/handoff";

export const HOLE = { ms: 720, open: 900, ink: "#05070f" };

const ink = () => {
  const el = document.createElement("div");
  el.dataset.testid = "mouse-hole-iris";
  el.setAttribute("aria-hidden", "true");
  el.className = "bs-own fixed rounded-full pointer-events-none";
  Object.assign(el.style, { zIndex: "2500", boxShadow: `0 0 0 300vmax ${HOLE.ink}`, background: HOLE.ink, left: "0", top: "0", width: "0", height: "0" });
  document.body.append(el);
  return el;
};

let waiting: HTMLDivElement | undefined;

export function coverHole() {
  waiting ??= ink();
  dissolve();
}

export const MouseHole: Component<{ emerge: boolean; reduced: boolean }> = (props) => {
  const navigate = useNavigate();
  let hole!: HTMLButtonElement;
  let iris: HTMLDivElement | undefined;
  let busy = false;
  onCleanup(() => iris?.remove());

  const fit = () => {
    const r = hole.getBoundingClientRect();
    const d = Math.max(4, Math.min(r.width, r.height));
    Object.assign(iris!.style, { left: `${r.left + r.width / 2 - d / 2}px`, top: `${r.bottom - d}px`, width: `${d}px`, height: `${d}px` });
    return Math.hypot(window.innerWidth, window.innerHeight) / d + 2;
  };

  onMount(() => {
    if (!props.emerge) return;
    busy = true;
    iris = waiting ?? ink();
    waiting = undefined;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(async () => {
        const wide = fit();
        dissolve();
        if (!props.reduced) {
          await iris!.animate([{ background: HOLE.ink }, { background: "transparent" }], { duration: 260, fill: "forwards" }).finished;
          await iris!.animate([{ transform: "scale(1)" }, { transform: `scale(${wide})` }], { duration: HOLE.open, easing: "cubic-bezier(.3,0,.2,1)", fill: "forwards" }).finished;
        }
        iris!.remove();
        iris = undefined;
        busy = false;
      });
    });
    onCleanup(() => cancelAnimationFrame(frame));
  });

  const enter = async () => {
    if (busy) return;
    busy = true;
    const go = () => navigate("/desk", { state: { handoff: still("mouse-hole") } });
    if (props.reduced) return go();
    iris = ink();
    const wide = fit();
    await iris.animate([{ transform: `scale(${wide})`, background: "transparent" }, { transform: "scale(1)", background: "transparent", offset: 0.8 }, { transform: "scale(1)", background: HOLE.ink }], {
      duration: HOLE.ms,
      easing: "cubic-bezier(.6,0,.9,.6)",
      fill: "forwards",
    }).finished;
    go();
  };

  return (
    <button
      ref={hole}
      type="button"
      class="bs-control absolute bottom-0 left-[3%] w-[11%] aspect-[1/1.15] outline-none"
      data-testid="backstage-mouse-hole"
      aria-label="Mouse hole"
      style={{ "border-radius": "50% 50% 0 0 / 60% 60% 0 0", background: "radial-gradient(ellipse at 50% 85%, #000 0 55%, #120805 80%)", "box-shadow": "inset 0 3px 0 #2a140d, 0 -1px 0 1px #4a2519" }}
      onClick={enter}
    />
  );
};
