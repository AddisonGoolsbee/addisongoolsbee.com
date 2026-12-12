const POUCH = { size: 60, wide: 80, tight: 68, query: "(max-width: 640px)" };
const BAR = { height: 44, wide: 12, narrow: 8 };

export function clearPouch(container: HTMLElement, narrow: boolean) {
  const rect = container.getBoundingClientRect();
  const inset = narrow ? BAR.narrow : BAR.wide;
  const top = matchMedia(POUCH.query).matches ? POUCH.tight : POUCH.wide;
  const bar = rect.top + inset;
  const meets = bar < top + POUCH.size && bar + BAR.height > top;
  container.dataset.pouch = meets ? "1" : "0";
  container.style.setProperty("--fg-edge", `${innerWidth - rect.right + inset}px`);
}
