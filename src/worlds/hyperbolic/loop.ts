import { pocket } from "../../pocket";

export function loop(order: string[], unlock: string) {
  let at = -1;
  let way = 0;
  let steps = 0;
  return (key: string) => {
    const i = order.indexOf(key);
    if (i < 0) {
      at = -1;
      steps = 0;
      return;
    }
    if (at >= 0) {
      const d = (i - at + order.length) % order.length;
      const s = d === 1 ? 1 : d === order.length - 1 ? -1 : 0;
      steps = s !== 0 && (way === 0 || s === way) ? steps + 1 : s === 0 ? 0 : 1;
      way = s;
    } else {
      way = 0;
      steps = 0;
    }
    at = i;
    if (steps >= order.length) pocket.unlock(unlock);
  };
}
