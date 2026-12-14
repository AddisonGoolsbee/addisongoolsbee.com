import { For, Show, type Component } from "solid-js";
import type { ArcadeControl, ArcadeInput, ArcadeLegend, ArcadeTouch } from "./types";

const WORDS: Record<string, string> = {
  space: "Space",
  enter: "Enter",
  shift: "Shift",
  mouse: "Mouse",
  click: "Click",
  "right-click": "Right click",
  drag: "Drag",
  wheel: "Wheel",
  tap: "Tap",
  hold: "Hold",
  swipe: "Swipe",
  stick: "Stick",
};

export function caps(input: ArcadeInput | ArcadeTouch): string[] {
  if (input === "arrows") return ["←", "↑", "↓", "→"];
  if (input === "left-right") return ["←", "→"];
  if (input === "ad") return ["A", "D"];
  if (input === "wasd") return ["W", "A", "S", "D"];
  if (input === "z" || input === "x") return [input.toUpperCase()];
  if (input.startsWith("key:")) return [input.slice(4).toUpperCase()];
  if (input.startsWith("button:")) return [input.slice(7)];
  return [WORDS[input]];
}

const Cap = (props: { text: string; round?: boolean }) => (
  <span
    class="inline-grid min-w-[1.9em] place-items-center border-2 border-ink bg-moonlit-hi px-[0.45em] py-[0.1em] font-display font-semibold leading-tight text-ink"
    classList={{ "rounded-full": props.round, "rounded-lg": !props.round }}
  >
    {props.text}
  </span>
);

const Row = (props: { control: ArcadeControl<ArcadeInput | ArcadeTouch> }) => (
  <li class="flex items-center justify-between gap-[0.8em]">
    <span class="flex flex-wrap items-center gap-[0.3em]">
      <For each={props.control.input}>
        {(input, i) => (
          <>
            <Show when={i() > 0}>
              <span class="px-[0.15em] text-[0.8em] font-bold text-muted">or</span>
            </Show>
            <For each={caps(input)}>{(text) => <Cap text={text} round={input.startsWith("button:")} />}</For>
          </>
        )}
      </For>
    </span>
    <span class="text-right font-bold text-ink">{props.control.does}</span>
  </li>
);

export const Legend: Component<{ title: string; legend: ArcadeLegend; touch: boolean; open: boolean; size: number }> = (props) => {
  const rows = () => (props.touch ? props.legend.touch : props.legend.keys);
  return (
    <div
      data-testid="arcade-legend"
      data-open={props.open}
      aria-hidden={!props.open}
      class="pointer-events-none absolute inset-0 z-10 grid place-items-center transition-opacity duration-200"
      classList={{ "opacity-0": !props.open }}
      style={{ "font-size": `${props.size}px` }}
    >
      <div class="paper w-[min(26em,88%)] rounded-3xl p-[1.1em]" classList={{ "animate-pop-in": props.open }}>
        <p class="font-display text-[1.45em] font-semibold leading-tight text-turquoise">{props.title}</p>
        <p class="mt-[0.35em] leading-snug text-ink">{props.legend.goal}</p>
        <ul class="mt-[0.8em] flex flex-col gap-[0.45em]">
          <For each={rows()}>{(control) => <Row control={control} />}</For>
          <Show when={!props.touch}>
            <Row control={{ input: ["key:Esc"], does: "leave" }} />
          </Show>
        </ul>
      </div>
    </div>
  );
};

export const legendSize = (width: number) => Math.round(Math.min(22, Math.max(12, width / 44)));
