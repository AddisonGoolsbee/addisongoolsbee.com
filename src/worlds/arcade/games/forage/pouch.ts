import { pouchCorner } from "../../../../pocket/live";

const BAR = { height: 44, wide: 12, narrow: 8, gap: 8 };

export function clearPouch(container: HTMLElement, narrow: boolean) {
  const rect = container.getBoundingClientRect();
  const inset = narrow ? BAR.narrow : BAR.wide;
  const top = rect.top + inset;
  const right = rect.right - inset;
  const corner = pouchCorner();
  const meets = !!corner && top < corner.bottom && top + BAR.height > corner.top && right > corner.left;
  container.style.setProperty("--fg-pouch", meets ? `${right - corner!.left + BAR.gap}px` : "0px");
}
