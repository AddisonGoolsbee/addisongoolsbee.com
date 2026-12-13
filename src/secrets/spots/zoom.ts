import { pocket } from "../../pocket";
import { apply, currentLooks, setLooks, type Move } from "../look";
import { setPageScale } from "../render";

pocket.register({
  unlocks: [
    { id: "big-man", name: "Big Man", blurb: "Zoomed in until he filled the room.", model: { shape: "orb", color: "#ffcf3f", accent: "#2fc6b3" } },
    { id: "small-man", name: "Small Man", blurb: "Zoomed out until he fit in a pocket.", model: { shape: "orb", color: "#2fc6b3", accent: "#ffcf3f" } },
  ],
});

const BIG: Move[] = [
  { channel: "persona", id: "big-man", data: { name: "Big Man", blurb: "Howdy! I'm Big Man. Somebody zoomed way in and now I'm right up against the glass. Everything is huge. My hands are huge. I can't see the bottom of the page and honestly I don't need to. Big Man doesn't scroll." } },
  { channel: "filter", id: "big" },
];
const SMALL: Move[] = [
  { channel: "persona", id: "small-man", data: { name: "Small Man", blurb: "Howdy! I'm Small Man. The page shrank and I went with it. It's roomy down here, lots of space for activities. I can see the whole site at once, which is kind of a lot. Please don't sneeze." } },
  { channel: "filter", id: "small" },
];

export function zoomOf(outer: { w: number; h: number }, inner: { w: number; h: number }) {
  if (!outer.w || !outer.h || !inner.w || !inner.h) return 1;
  const a = outer.w / inner.w;
  const b = outer.h / inner.h;
  return a >= 1 && b >= 1 ? Math.min(a, b) : a <= 1 && b <= 1 ? Math.max(a, b) : 1;
}

export const sizeFor = (zoom: number) => (zoom >= 1.9 ? "big" : zoom <= 0.6 ? "small" : null);

export function pageZoom() {
  let was: "big" | "small" | null = null;
  const check = () => {
    setPageScale(outerWidth && innerWidth ? Math.min(1, outerWidth / innerWidth) : 1);
    const size = sizeFor(zoomOf({ w: outerWidth, h: outerHeight }, { w: innerWidth, h: innerHeight }));
    if (size === was) return;
    let next = apply(currentLooks(), [...BIG, ...SMALL], false);
    if (size) {
      next = apply(next, size === "big" ? BIG : SMALL, true);
      pocket.unlock(size === "big" ? "big-man" : "small-man");
    }
    was = size;
    setLooks(next);
  };
  addEventListener("resize", check);
  check();
  return () => {
    removeEventListener("resize", check);
    setPageScale(1);
  };
}
