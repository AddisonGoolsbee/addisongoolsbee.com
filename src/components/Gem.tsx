import { For } from "solid-js";
import { palette } from "../palette";

const OUTLINE = "5,0 95,0 100,9 100,31 95,40 5,40 0,31 0,9";
const FACETS: [string, string][] = [
  [OUTLINE, palette.gold],
  ["5,0 95,0 100,9 89,12 11,12 0,9", palette["gold-hi"]],
  ["0,31 11,29 89,29 100,31 95,40 5,40", palette["gold-lo"]],
];

export const GemShape = () => (
  <svg class="gem-shape" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
    <For each={FACETS}>{([points, fill]) => <polygon points={points} fill={fill} stroke={fill} />}</For>
    <polygon class="gem-edge" points={OUTLINE} />
  </svg>
);
