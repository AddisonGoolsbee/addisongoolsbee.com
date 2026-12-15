import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js";
import { followTotalResets, totalReset } from "../totalReset";

const [asking, setAsking] = createSignal(false);
export const askTotalReset = () => setAsking(true);

export default function TotalResetPrompt() {
  onMount(() => onCleanup(followTotalResets()));
  let no!: HTMLButtonElement;
  let yes!: HTMLButtonElement;
  const close = () => setAsking(false);
  const key = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") close();
    else if (e.key === "Tab") (document.activeElement === no ? yes : no).focus();
    else return;
    e.preventDefault();
  };
  createEffect(() => {
    if (!asking()) return;
    window.addEventListener("keydown", key, true);
    onCleanup(() => window.removeEventListener("keydown", key, true));
    queueMicrotask(() => no.focus());
  });
  return (
    <Show when={asking()}>
      <div data-testid="total-reset" class="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-space/60" onClick={(e) => e.target === e.currentTarget && close()}>
        <div role="alertdialog" aria-modal="true" aria-labelledby="total-reset-ask" class="w-full max-w-xs bg-[var(--c-moonlit)] text-[var(--c-ink)] rounded-2xl p-3 shadow-lg animate-pop-in">
          <p id="total-reset-ask" class="mb-2.5 font-semibold text-sm leading-snug">
            Are you sure? This wipes everything the site remembers about you.
          </p>
          <div class="flex justify-end gap-2">
            <button ref={no} type="button" data-testid="total-reset-no" class="rounded-full px-3.5 py-[7px] bg-[var(--c-turquoise)] text-[var(--c-moonlit)] font-display text-sm leading-none active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--c-gold)]" onClick={close}>
              No
            </button>
            <button ref={yes} type="button" data-testid="total-reset-yes" class="rounded-full px-3.5 py-[7px] bg-[var(--c-gold)] text-[var(--c-ink)] font-display text-sm leading-none shadow-[inset_0_0_0_3px_var(--c-ink)] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--c-turquoise)]" onClick={() => void totalReset()}>
              Yes, reset
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
