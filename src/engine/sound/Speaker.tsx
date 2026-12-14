import { Show } from "solid-js";
import { muted, setMuted, sfx } from "./index";

export function SpeakerGlyph(props: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      <Show when={!props.off} fallback={<path d="M16 9.5l5 5M21 9.5l-5 5" />}>
        <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11" />
      </Show>
    </svg>
  );
}

export default function Speaker() {
  return (
    <button
      type="button"
      class="pk-speaker"
      data-testid="sound-toggle"
      aria-pressed={muted()}
      aria-label={muted() ? "Turn sound on" : "Turn sound off"}
      on:pointerdown={(e) => e.stopPropagation()}
      onClick={() => {
        setMuted(!muted());
        sfx("ui.press");
      }}
    >
      <SpeakerGlyph off={muted()} />
    </button>
  );
}
