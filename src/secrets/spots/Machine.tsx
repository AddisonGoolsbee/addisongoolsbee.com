import { createSignal, onCleanup, Show } from "solid-js";
import { A } from "@solidjs/router";
import { clues } from "./pageChain";

export const NOTE_AFTER = 7;
const REACH_MS = 450;
const BACK_MS = 380;

export default function Machine() {
  const [on, setOn] = createSignal(false);
  const [hand, setHand] = createSignal(false);
  const [flips, setFlips] = createSignal(0);
  const timers: ReturnType<typeof setTimeout>[] = [];
  onCleanup(() => timers.forEach(clearTimeout));

  const flip = () => {
    if (on()) return;
    setOn(true);
    timers.push(
      setTimeout(() => setHand(true), REACH_MS),
      setTimeout(() => {
        setOn(false);
        setFlips((n) => n + 1);
      }, REACH_MS + 220),
      setTimeout(() => setHand(false), REACH_MS + 220 + BACK_MS),
    );
  };
  const note = () => flips() >= NOTE_AFTER && clues()[3];

  return (
    <main data-testid="machine" class="min-h-dvh bg-night text-moonlit-hi flex flex-col items-center justify-center gap-10 select-none">
      <A href="/" aria-label="Back" class="fixed top-4 left-4 rounded-full bg-black/40 backdrop-blur px-3 py-1.5 text-lg font-semibold">
        ←
      </A>
      <div class="relative w-64 h-40">
        <div
          class="absolute left-1/2 -translate-x-1/2 bottom-[70%] text-6xl transition-transform duration-300 origin-bottom"
          style={{ transform: `translateX(-50%) translateY(${hand() ? "0%" : "60%"}) rotate(${hand() ? 180 : 160}deg)`, opacity: hand() ? 1 : 0 }}
          aria-hidden="true"
        >
          ✋
        </div>
        <div class="absolute inset-x-0 top-0 h-4 rounded-t-md bg-[#7a4a22] origin-left transition-transform duration-200" style={{ transform: `rotate(${hand() ? -28 : 0}deg)` }} />
        <div class="absolute inset-x-0 top-4 bottom-0 rounded-b-xl bg-[#b07a45] shadow-[inset_0_-10px_0_rgba(0,0,0,0.2)] flex items-center justify-center">
          <button
            data-testid="machine-switch"
            role="switch"
            aria-checked={on()}
            aria-label="Switch"
            onClick={flip}
            class="w-20 h-10 rounded-full bg-black/40 p-1 flex transition-colors"
            classList={{ "justify-end bg-gold/80": on() }}
          >
            <span class="block w-8 h-8 rounded-full bg-moonlit-hi shadow" />
          </button>
        </div>
      </div>
      <Show when={note()}>
        <p data-testid="machine-note" class="rotate-[-4deg] bg-paper text-ink font-display px-4 py-2 rounded shadow animate-pop-in">
          {note()}
        </p>
      </Show>
    </main>
  );
}
