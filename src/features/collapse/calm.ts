import type { Box } from "./layout";
import { frame, hide, overlay, scanPage, transformAt } from "./pieces";
import type { Collapse } from "./types";

const at = (target: Box, own: Box, dy = 0, deg = 0, scale = 1) =>
  transformAt(target.left + target.width / 2, target.top + target.height / 2 + dy, own.width / 2, own.height / 2, (deg * Math.PI) / 180, scale);

export function createCollapse(): Collapse {
  const scan = scanPage()!;
  const { root, layer } = overlay();
  const pieces = scan.found.map((found) => {
    const wrap = frame(found);
    const card = found.kind === "card";
    const sag = at(found.box, found.box, card ? 10 : 8 + Math.random() * 22, card ? 0.8 : (Math.random() - 0.5) * 7);
    wrap.style.transform = at(found.box, found.box);
    return { found, wrap, sag };
  });
  const card = pieces.find((p) => p.found.kind === "card")!;
  layer.append(card.wrap, ...pieces.filter((p) => p !== card).map((p) => p.wrap));
  root.dataset.pieces = String(pieces.length);
  const restore = hide(scan.originals);
  let alive = true;

  const teardown = () => {
    if (!alive) return;
    alive = false;
    restore();
    root.remove();
  };

  const settle = pieces.map((p, i) =>
    p.wrap.animate([{ transform: at(p.found.box, p.found.box) }, { transform: p.sag }], {
      duration: 520,
      delay: (i % 7) * 18,
      easing: "cubic-bezier(.2,.7,.3,1)",
      fill: "forwards",
    }),
  );

  return {
    fall: () => Promise.all(settle.map((a) => a.finished)).then(() => undefined),
    async rise() {
      const homes = new Map(scanPage()!.found.map((f) => [f.key, f.box]));
      await Promise.all(
        pieces.map((p) => {
          const home = homes.get(p.found.key);
          const frames = home
            ? [{ transform: at(home, p.found.box, 0, 0, home.width / p.found.box.width) }]
            : [{ opacity: 0 }];
          return p.wrap.animate(frames, { duration: 240, easing: "ease-out", fill: "forwards" }).finished;
        }),
      );
      teardown();
    },
    destroy: teardown,
  };
}
