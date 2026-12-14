import { pocket } from "../../pocket";

export const TWO_MOONS = "two-moons";
const CHANNEL = "addisongoolsbee:moon";

export function twoMoons() {
  if (typeof BroadcastChannel === "undefined" || pocket.found(TWO_MOONS)) return () => {};
  const line = new BroadcastChannel(CHANNEL);
  line.onmessage = (e) => e.data === "thrown" && pocket.unlock(TWO_MOONS);
  const watch = new MutationObserver((records) => {
    for (const r of records) {
      const el = r.target as HTMLElement;
      if (el.dataset.testid === "moon" && r.oldValue === "held" && el.dataset.state === "flying") line.postMessage("thrown");
    }
  });
  watch.observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["data-state"] });
  return () => {
    watch.disconnect();
    line.close();
  };
}
