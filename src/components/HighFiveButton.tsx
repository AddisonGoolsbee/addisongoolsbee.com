import { createSignal, Match, onMount, Switch } from "solid-js";
import confetti from "canvas-confetti";
import { highFivePortrait } from "../features/portrait/bus";
import { counterUrl } from "../utils/counter";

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

  onMount(async () => {
    clapSound.load();
    try {
      setCount(await readCount(await fetch(`${counterUrl}/get/${props.key}`)));
    } catch (err) {
      setCount("failed");
      console.error("Failed to fetch initial count:", err);
    }
  });

  const handleClick = async () => {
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
        const x = (rect.left + rect.width / 2) / window.innerWidth;
        const y = (rect.top + rect.height / 2) / window.innerHeight;

        confetti({
          particleCount: 40,
          scalar: 1.5,
          spread: Math.random() * 60 + 60,
          startVelocity: 40,
          angle: 90,
          origin: { x, y },
          zIndex: 500000,
        });
        highFivePortrait(rect.left + rect.width / 2, rect.top + rect.height / 2);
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
        class="press chunky bg-gold [--ring:inset_0_3px_0_rgba(255,255,255,.6)] px-7 pt-2 pb-2.5 text-xl sm:text-2xl rounded-[14px] font-display font-bold tracking-wide text-ink select-none"
        style={{ touchAction: "manipulation" } as any}
        onPointerDown={handleClick}
      >
        High five
      </button>
      <Switch>
        <Match when={count() === "loading"}>
          <p class="text-sm sm:text-base text-muted font-bold mt-3">{"\u00a0"}</p>
        </Match>
        <Match when={typeof count() === "number"}>
          <p class="text-sm sm:text-base text-muted font-bold tabular-nums mt-3">{count().toLocaleString()} global high fives</p>
        </Match>
      </Switch>
    </div>
  );
}
