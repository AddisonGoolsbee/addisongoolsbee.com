import { createEffect, createSignal, Match, onCleanup, onMount, Show, Switch } from "solid-js";
import type { Burst } from "../features/portrait/burst";
import { highFivePortrait } from "../features/portrait/bus";
import { counterUrl } from "../utils/counter";
import { takeover } from "../utils/takeover";
import { countHighFive, GOLDEN_HAND, myHighFives, nextStep, readHighFives } from "../secrets/spots/highfives";
import { snapshot } from "../pocket/live";
import { GemShape } from "./Gem";
import ClapClock from "../features/speedclap/ClapClock";
import { speedClapperUnlocked } from "../features/speedclap/source";

interface HighFiveButtonProps {
  key: string;
}

async function readCount(res: Response): Promise<number> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { value } = await res.json();
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Bad count ${JSON.stringify(value)}`);
  return value;
}

export default function HighFiveButton(props: HighFiveButtonProps) {
  const [count, setCount] = createSignal<number | "loading" | "failed">("loading");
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
    try {
      setCount(await readCount(await fetch(`${counterUrl}/get/${props.key}`)));
    } catch (err) {
      setCount("failed");
      console.error("Failed to fetch initial count:", err);
    }
  });

  const handleClick = async () => {
    const counted = countHighFive();
    try {
      // Trigger confetti burst
      if (buttonRef) {
        const rect = buttonRef.getBoundingClientRect();
        const revealed = highFivePortrait();
        if (confetti && !revealed) {
          burst ??= confetti.then((m) => m.createBurst());
          void burst.then((b) => b?.fire(rect.left + rect.width / 2, rect.top + rect.height / 2));
        }
      }

      if (counted === null) return;
      const value = await readCount(await fetch(`${counterUrl}/hit/${props.key}`, { method: "POST" }));
      setCount((c) => (typeof c === "number" ? Math.max(c, value) : value));
    } catch (err) {
      console.error("Failed to increment count:", err);
    }
  };

  return (
    <div class="flex flex-col items-center">
      <button
        ref={buttonRef}
        data-high-five
        class="gem relative px-9 pt-2 pb-2.5 text-xl sm:text-2xl font-display font-semibold text-ink select-none"
        style={{ touchAction: "manipulation" } as any}
        onPointerDown={handleClick}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (e.repeat) return;
          void handleClick();
        }}
      >
        <GemShape />
        <span class="relative alt-hide">High five</span>
        <span class="relative alt-show">Low five</span>
      </button>
      <Switch>
        <Match when={count() === "loading"}>
          <p class="text-sm sm:text-base text-muted font-semibold mt-3">{"\u00a0"}</p>
        </Match>
        <Match when={typeof count() === "number"}>
          <p class="text-sm sm:text-base text-muted font-semibold tabular-nums mt-3">{count().toLocaleString()} global high fives</p>
          <Show when={myHighFives() > 0}>
            <p data-testid="my-high-fives" class="text-xs sm:text-sm text-muted/60 font-semibold tabular-nums mt-0.5">
              {myHighFives().toLocaleString()} yours
              <Show when={golden()}>
                <span class="text-gold-deep"> ×2</span>
              </Show>
              {" \u00b7 next at "}
              {nextStep(myHighFives()).toLocaleString()}
            </p>
          </Show>
        </Match>
      </Switch>
      <Show when={speedClapperUnlocked()}>
        <ClapClock />
      </Show>
    </div>
  );
}
