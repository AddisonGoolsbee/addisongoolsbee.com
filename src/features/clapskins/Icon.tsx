import { For } from "solid-js";
import { facets, type Part } from "./icons";

export default function Icon(props: { parts: readonly Part[] }) {
  const list = () => facets(props.parts);
  return (
    <svg viewBox="-1.7 -1.7 3.4 3.4" class="w-full h-full" aria-hidden="true">
      <g fill="var(--c-ink)" stroke="var(--c-ink)" stroke-width="0.5" stroke-linejoin="round">
        <For each={list()}>{(f) => <polygon points={f.points} />}</For>
      </g>
      <For each={list()}>{(f) => <polygon points={f.points} fill={f.fill} stroke={f.fill} stroke-width="0.04" stroke-linejoin="round" />}</For>
    </svg>
  );
}
