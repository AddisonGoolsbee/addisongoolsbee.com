import { Show } from "solid-js";
import { render } from "solid-js/web";
import { GemShape } from "../../../components/Gem";
import Audience from "../../speedclap/Audience";

export interface HudState {
  playing: () => boolean;
  cheering: () => boolean;
  clap: (at: number) => void;
}

const css = `
.cc-ring { position: absolute; inset: -10px -14px; border-radius: 14px; box-shadow: inset 0 0 0 3px var(--c-gold); opacity: calc(var(--cue, 0) * 0.9); transform: scale(calc(1.6 - var(--cue, 0) * 0.6)); pointer-events: none; }
.cc-pop { animation: cc-pop 180ms var(--spring); }
@keyframes cc-pop { from { transform: translateY(1px) scale(0.92); } to { transform: none; } }
@media (prefers-reduced-motion: reduce) { .cc-ring { transform: none; } .cc-pop { animation: none; } }
`;

export function mountHud(root: HTMLElement, s: HudState) {
  const host = document.createElement("div");
  host.dataset.testid = "concert-hud";
  root.append(host);
  let button: HTMLButtonElement | undefined;
  const dispose = render(
    () => (
      <>
        <style>{css}</style>
        <Show when={s.playing()}>
          <div class="absolute inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex justify-center pointer-events-none animate-pop-in">
            <button
              ref={button}
              type="button"
              data-concert-clap
              data-testid="concert-clap"
              class="gem relative px-10 pt-2 pb-2.5 text-2xl font-display font-semibold text-ink select-none pointer-events-auto"
              style={{ "touch-action": "manipulation" }}
              onPointerDown={(e) => {
                e.preventDefault();
                s.clap(e.timeStamp);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) s.clap(e.timeStamp);
              }}
            >
              <span class="cc-ring" />
              <GemShape />
              <span class="relative">Clap</span>
            </button>
          </div>
        </Show>
        <Audience cheering={s.cheering} />
      </>
    ),
    host,
  );
  return {
    cue(v: number) {
      host.style.setProperty("--cue", v.toFixed(3));
    },
    pressed() {
      if (!button) return;
      button.classList.remove("cc-pop");
      void button.offsetWidth;
      button.classList.add("cc-pop");
    },
    dispose() {
      dispose();
      host.remove();
    },
  };
}

export type ConcertHud = ReturnType<typeof mountHud>;
