import { Show } from "solid-js";
import { keys } from "../../secrets/keys";
import { muted, setMuted, sfx } from "./index";

export default function SoundToggle() {
  return (
    <button
      type="button"
      data-testid="sound-toggle"
      data-sfx="off"
      aria-pressed={muted()}
      aria-label={muted() ? "Turn sound on" : "Turn sound off"}
      onClick={() => {
        setMuted(!muted());
        sfx("ui.press");
      }}
      class="press fixed right-3 sm:right-4 z-[1950] w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-paper border-[3px] border-ink text-ink grid place-items-center animate-fade-in print:hidden"
      classList={{ "bottom-3 sm:bottom-4": !keys().has("backstage"), "bottom-20 sm:bottom-[5.5rem]": keys().has("backstage") }}
    >
      <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        <Show when={!muted()} fallback={<path d="M16 9.5l5 5M21 9.5l-5 5" />}>
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11" />
        </Show>
      </svg>
    </button>
  );
}
