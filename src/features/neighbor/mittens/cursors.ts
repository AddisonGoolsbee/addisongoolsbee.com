import { palette } from "../../../palette";

export type CursorKind = "default" | "pointer" | "text" | "grab" | "grabbing";

export const ATTR = "data-mitten-cursor";

const HALO = palette.cream;
const EDGE = palette.ink;
const KNIT = palette["lagoon-deep"];
const STRIPE = palette.lagoon;
const CUFF = palette.seafoam;

export const HAND = "M10.6 24 L9.8 11.5 Q9.8 3.2 17 3.2 Q24.2 3.2 24.2 11.5 L23.6 24 Z";
export const THUMB_UP = "M10.2 19.5 Q4.2 18.6 4.4 13 Q4.8 9.8 7.6 10.8 L10 14 Z";
const THUMB_OUT = "M10.3 20.5 Q3.4 21.6 2.6 16.4 Q2.4 13.4 5.4 13.6 L10 16 Z";
const FIST = "M10.4 24 L9.6 15.5 Q9.6 8.6 17 8.6 Q24.4 8.6 24.4 15.5 L23.8 24 Z";
const THUMB_TUCK = "M10 21.5 Q6.4 21 6.6 17.4 Q7 15.4 9.4 16 L12.6 19 Q12.4 21.8 10 21.5 Z";
export const CUFF_PATH = "M9.6 23.4 L24.6 23.4 L24.4 29.6 L9.8 29.6 Z";
export const STRIPES = (top: number) => [top, top + 4.2].map((y) => `M10.4 ${y} L23.8 ${y}`).join(" ");

const layer = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="${EDGE}" stroke-width="1.6" stroke-linejoin="round"/>`;

function mitten(hand: string, thumb: string, stripeTop: number) {
  const halo = [hand, thumb, CUFF_PATH].map((d) => `<path d="${d}" fill="${HALO}" stroke="${HALO}" stroke-width="4.4" stroke-linejoin="round"/>`).join("");
  return `${halo}${layer(thumb, KNIT)}${layer(hand, KNIT)}<path d="${STRIPES(stripeTop)}" stroke="${STRIPE}" stroke-width="1.8" stroke-linecap="round"/>${layer(CUFF_PATH, CUFF)}<path d="M12.6 26.4 L21.6 26.4" stroke="${STRIPE}" stroke-width="1.2" stroke-linecap="round"/>`;
}

const BEAM = "M14.6 6 L17.4 6 L17.4 26 L14.6 26 Z";
const CAP = (y: number) => `M11 ${y} L21 ${y} L20.4 ${y + 3.6} L11.6 ${y + 3.6} Z`;

const ART: Record<CursorKind, { body: string; x: number; y: number }> = {
  default: { body: `<g transform="translate(5 4) scale(0.86) rotate(-28) scale(-1 1) translate(-17 -3.2)">${mitten(HAND, THUMB_UP, 14.4)}</g>`, x: 5, y: 4 },
  pointer: { body: mitten(HAND, THUMB_UP, 14.4), x: 17, y: 3 },
  grab: { body: mitten(HAND, THUMB_OUT, 14.4), x: 16, y: 15 },
  grabbing: { body: mitten(FIST, THUMB_TUCK, 17.2), x: 16, y: 17 },
  text: {
    body: [BEAM, CAP(3.2), CAP(25.2)].map((d) => `<path d="${d}" fill="${HALO}" stroke="${HALO}" stroke-width="4" stroke-linejoin="round"/>`).join("") + layer(BEAM, KNIT) + layer(CAP(3.2), CUFF) + layer(CAP(25.2), CUFF) + `<path d="M16 9.5 L16 22.5" stroke="${STRIPE}" stroke-width="1.2" stroke-dasharray="1.6 1.6"/>`,
    x: 16,
    y: 16,
  },
};

export const cursorSvg = (kind: CursorKind) => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${ART[kind].body}</svg>`;

const url = (kind: CursorKind) => `url("data:image/svg+xml,${encodeURIComponent(cursorSvg(kind))}") ${ART[kind].x} ${ART[kind].y}, ${kind}`;

export const css = () => (Object.keys(ART) as CursorKind[]).map((k) => `[${ATTR}="${k}"]{cursor:${url(k)} !important}`).join("\n");

const editable = (el: Element) => (el instanceof HTMLElement && el.isContentEditable) || el.matches("textarea, input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=reset], [type=color], [type=file], [type=image])");

export function kindOf(cursor: string, el: Element): CursorKind | null {
  switch (cursor) {
    case "pointer":
      return "pointer";
    case "grab":
    case "move":
      return "grab";
    case "grabbing":
      return "grabbing";
    case "text":
    case "vertical-text":
      return "text";
    case "default":
      return "default";
    case "auto":
      return editable(el) ? "text" : "default";
    default:
      return null;
  }
}

export function startMittenCursors() {
  const style = document.createElement("style");
  style.dataset.mittenCursors = "";
  style.textContent = css();
  document.head.append(style);
  let marked: Element | null = null;
  const watch = new MutationObserver(() => marked && mark(marked));

  const unmark = () => {
    watch.disconnect();
    marked?.removeAttribute(ATTR);
    marked = null;
  };

  function mark(el: Element) {
    unmark();
    const kind = kindOf(getComputedStyle(el).cursor, el);
    if (!kind) return;
    el.setAttribute(ATTR, kind);
    marked = el;
    watch.observe(el, { attributes: true, attributeFilter: ["class", "style"] });
  }

  const onOver = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const el = e.composedPath()[0];
    if (el instanceof Element && el !== marked) mark(el);
  };
  const again = () => marked && mark(marked);
  const root = new MutationObserver(again);
  root.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  const opts = { capture: true, passive: true };
  window.addEventListener("pointerover", onOver, opts);
  window.addEventListener("pointerdown", again, opts);
  window.addEventListener("pointerup", again, opts);
  const hovered = [...document.querySelectorAll(":hover")].at(-1);
  if (hovered) mark(hovered);

  return () => {
    window.removeEventListener("pointerover", onOver, opts);
    window.removeEventListener("pointerdown", again, opts);
    window.removeEventListener("pointerup", again, opts);
    root.disconnect();
    unmark();
    style.remove();
  };
}
