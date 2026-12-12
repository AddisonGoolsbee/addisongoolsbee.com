import { cardReady } from "../../utils/cardReady";

const ZOOM = 2.8;

export async function settleCard(sky: HTMLElement) {
  sky.dataset.arrival = "card";
  sky.style.opacity = "0";
  await cardReady(sky);
  sky.style.removeProperty("opacity");
  const done = () => {
    delete sky.dataset.arrival;
    sky.style.removeProperty("transform-origin");
  };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    void sky.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" }).finished.then(done);
    return;
  }
  sky.style.transformOrigin = window.innerWidth >= 640 ? "70% 50%" : "50% 36%";
  void sky
    .animate(
      [
        { transform: `scale(${ZOOM})`, opacity: 0.35 },
        { transform: "scale(0.985)", opacity: 1, offset: 0.78 },
        { transform: "scale(1)", opacity: 1 },
      ],
      { duration: 760, easing: "cubic-bezier(.2,.7,.4,1)" },
    )
    .finished.then(done);
}
