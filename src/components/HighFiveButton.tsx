import { createEffect, createSignal, Match, on, onCleanup, onMount, Show, Switch } from "solid-js";
import type { Burst } from "../features/portrait/burst";
import { highFiveExplosion, highFivePortrait } from "../features/portrait/bus";
import { counterUrl } from "../utils/counter";
import { takeover } from "../utils/takeover";
import { countHighFive, myHighFives, readHighFives } from "../secrets/spots/highfives";
import { GEM, OUTLINE } from "./gem";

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
  const clapSound = new Audio("/sounds/clap.mp3");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let confetti: Promise<typeof import("../features/portrait/burst")> | undefined;
  let burst: Promise<Burst | null> | undefined;
  const [kit, setKit] = createSignal<typeof import("../features/portrait/burst")>();
  onCleanup(() => void burst?.then((b) => b?.destroy()));

  createEffect(() => {
    const m = kit();
    const card = buttonRef?.closest<HTMLElement>('[data-testid="blurb"]');
    if (!m || !buttonRef || !card || takeover() !== null) return;
    onCleanup(m.joinFurniture(card, buttonRef));
  });

  createEffect(
    on(
      highFiveExplosion,
      (at) => {
        if (!at || !confetti) return;
        burst ??= confetti.then((m) => m.createBurst());
        void burst.then((b) => b?.explode(at.x, at.y, at.size));
      },
      { defer: true },
    ),
  );

  onMount(async () => {
    readHighFives();
    clapSound.load();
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
    countHighFive();
    try {
      // Play sound
      clapSound.currentTime = 0;
      clapSound.volume = 0.15;
      clapSound
        .play()
        .catch((err) => console.error("Failed to play sound:", err));

      // Trigger confetti burst
      if (buttonRef) {
        const rect = buttonRef.getBoundingClientRect();
        const revealed = highFivePortrait(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (confetti && !revealed) {
          burst ??= confetti.then((m) => m.createBurst());
          void burst.then((b) => b?.fire(rect.left + rect.width / 2, rect.top + rect.height / 2));
        }
      }

      setCount(await readCount(await fetch(`${counterUrl}/hit/${props.key}`, { method: "POST" })));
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
          void handleClick();
        }}
      >
        <svg class="gem-shape" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
          {GEM.map(([points, fill]) => (
            <polygon points={points} fill={fill} stroke={fill} />
          ))}
          <polygon class="gem-edge" points={OUTLINE} />
        </svg>
        <span class="relative alt-hide">High five</span>
        <span class="relative alt-show">Low five</span>
      </button>
      <Switch>
        <Match when={count() === "loading"}>
          <p class="text-sm sm:text-base text-muted font-semibold mt-3">{"\u00a0"}</p>
        </Match>
        <Match when={typeof count() === "number"}>
          <p class="text-sm sm:text-base text-muted font-semibold tabular-nums mt-3">
            {count().toLocaleString()} global high fives
            <Show when={myHighFives() > 0}>
              <span data-testid="my-high-fives" class="text-muted/60">
                {" \u00b7 "}
                {myHighFives().toLocaleString()} yours
              </span>
            </Show>
          </p>
        </Match>
      </Switch>
    </div>
  );
}
