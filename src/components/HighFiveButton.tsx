import { createEffect, createSignal, Match, onCleanup, onMount, Show, Switch } from "solid-js";
import type { Burst } from "../features/portrait/burst";
import { highFivePortrait } from "../features/portrait/bus";
import { addGlobalHighFive, globalHighFives, loadGlobalHighFives } from "../utils/highFiveCount";
import { takeover } from "../utils/takeover";
import { countHighFive, GOLDEN_HAND, myHighFives, nextStep, readHighFives } from "../secrets/spots/highfives";
import { snapshot } from "../pocket/live";
import { GemShape } from "./Gem";

interface HighFiveButtonProps {
  key: string;
}

export default function HighFiveButton(props: HighFiveButtonProps) {
  let buttonRef: HTMLButtonElement | undefined;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let confetti: Promise<typeof import("../features/portrait/burst")> | undefined;
  let burst: Promise<Burst | null> | undefined;
  const [kit, setKit] = createSignal<typeof import("../features/portrait/burst")>();
  const golden = () => snapshot().held === GOLDEN_HAND;
  onCleanup(() => void burst?.then((b) => b?.destroy()));

  createEffect(() => {
    const m = kit();
    const card = buttonRef?.closest<HTMLElement>('[data-testid="blurb"]');
    if (!m || !buttonRef || !card || takeover() !== null) return;
    onCleanup(m.joinFurniture(card, buttonRef));
  });

  onMount(async () => {
    readHighFives();
    if (!calm) {
      confetti = import("../features/portrait/burst");
      void confetti.then(setKit);
    }
    await loadGlobalHighFives(props.key);
  });

  const handleClick = (at: number) => {
    const counted = countHighFive(at);
    if (buttonRef) {
      const rect = buttonRef.getBoundingClientRect();
      const revealed = highFivePortrait();
      if (confetti && !revealed) {
        burst ??= confetti.then((m) => m.createBurst());
        void burst.then((b) => b?.fire(rect.left + rect.width / 2, rect.top + rect.height / 2));
      }
    }
    if (counted !== null) addGlobalHighFive();
  };

  return (
    <div class="flex flex-col items-center">
      <button
        ref={buttonRef}
        data-high-five
        class="gem relative px-9 pt-2 pb-2.5 text-xl sm:text-2xl font-display font-semibold text-ink select-none"
        style={{ touchAction: "manipulation" } as any}
        onPointerDown={(e) => handleClick(e.timeStamp)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (e.repeat) return;
          handleClick(e.timeStamp);
        }}
      >
        <GemShape />
        <span class="relative alt-hide">High five</span>
        <span class="relative alt-show">Low five</span>
      </button>
      <Switch>
        <Match when={globalHighFives() === "loading"}>
          <p class="text-sm sm:text-base text-muted font-semibold mt-3">{"\u00a0"}</p>
        </Match>
        <Match when={typeof globalHighFives() === "number"}>
          <p class="text-sm sm:text-base text-muted font-semibold tabular-nums mt-3">
            {globalHighFives().toLocaleString()} global high fives
            <Show when={myHighFives() > 0}>
              <span class="text-muted/60">{" \u00b7 "}</span>
              <span data-testid="my-high-fives" class="inline-block text-muted/60">
                {myHighFives().toLocaleString()} yours
                <Show when={golden()}>
                  <span class="text-gold-deep"> ×2</span>
                </Show>
                {" \u00b7 next at "}
                {nextStep(myHighFives()).toLocaleString()}
              </span>
            </Show>
          </p>
        </Match>
      </Switch>
    </div>
  );
}
