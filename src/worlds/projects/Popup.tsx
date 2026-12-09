import { Show, createEffect, createMemo, type Component, type JSX } from "solid-js";
import type { Box } from "./world";

export interface Tip {
  key: string;
  box: Box;
  body: () => JSX.Element;
  right?: boolean;
}

const MARGIN = 8;
const GAP = 10;

const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), Math.max(a, b));

export function place(box: Box, w: number, h: number, vw: number, vh: number, right = false) {
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2;
  if (right && x1 + GAP + w <= vw - MARGIN) return { x: x1 + GAP, y: clamp((y0 + y1) / 2 - h / 2, MARGIN, vh - MARGIN - h), side: "right" };
  if (y0 - GAP - h >= MARGIN) return { x: clamp(cx - w / 2, MARGIN, vw - MARGIN - w), y: y0 - GAP - h, side: "above" };
  if (y1 + GAP + h <= vh - MARGIN) return { x: clamp(cx - w / 2, MARGIN, vw - MARGIN - w), y: y1 + GAP, side: "below" };
  const y = clamp((y0 + y1) / 2 - h / 2, MARGIN, vh - MARGIN - h);
  if (x1 + GAP + w <= vw - MARGIN) return { x: x1 + GAP, y, side: "right" };
  return { x: Math.max(MARGIN, x0 - GAP - w), y, side: "left" };
}

const Bubble: Component<{ tip: () => Tip }> = (props) => {
  let outer!: HTMLDivElement;
  let inner!: HTMLDivElement;
  createEffect(() => {
    const { box, right } = props.tip();
    const spot = place(box, outer.offsetWidth, outer.offsetHeight, window.innerWidth, window.innerHeight, right);
    outer.style.transform = `translate3d(${Math.round(spot.x)}px, ${Math.round(spot.y)}px, 0)`;
    inner.dataset.side = spot.side;
    outer.style.visibility = "visible";
  });
  return (
    <div ref={outer} data-testid="popup" class="fixed left-0 top-0 z-[70] pointer-events-none" style={{ visibility: "hidden" }} role="tooltip">
      <div ref={inner} class="pj-tip">
        {props.tip().body()}
      </div>
    </div>
  );
};

const Popup: Component<{ tip: Tip | null }> = (props) => {
  const key = createMemo(() => props.tip?.key ?? null);
  return (
    <Show when={key()} keyed>
      {(_key: string) => <Bubble tip={() => props.tip!} />}
    </Show>
  );
};

export default Popup;
