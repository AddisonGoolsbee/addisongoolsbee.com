import { dissolve } from "../../engine/handoff";

export const HOLE = { ms: 720, open: 900, ink: "#05070f" };

export const ink = () => {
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

export function takeCover() {
  const el = waiting ?? ink();
  waiting = undefined;
  return el;
}
