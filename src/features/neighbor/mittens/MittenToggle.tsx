import { clapSkin } from "../../clapskins/choice";
import { playClap } from "../../clapskins/sound";
import { mittensOn, wearMittens } from "../live";
import { CUFF_PATH, HAND, STRIPES, THUMB_UP } from "./cursors";

export default function MittenToggle() {
  const flip = () => {
    wearMittens(!mittensOn());
    playClap(clapSkin(), 0.8);
  };
  return (
    <div class="absolute right-full top-1/2 -translate-y-1/2 mr-2">
      <button
        type="button"
        role="switch"
        aria-checked={mittensOn()}
        aria-label="Quiet Mittens"
        data-testid="mittens-toggle"
        data-sfx="off"
        class="press animate-pop-in grid place-items-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-moonlit-lo"
        classList={{ "ring-on": mittensOn() }}
        style={{ "touch-action": "manipulation" }}
        onClick={flip}
      >
        <svg viewBox="2 2 28 28" class="w-5 h-5 sm:w-[22px] sm:h-[22px] transition-[opacity,filter] duration-200" classList={{ "opacity-40 grayscale": !mittensOn() }} aria-hidden="true">
          <path d={THUMB_UP} fill="var(--c-lagoon-deep)" stroke="var(--c-ink)" stroke-width="1.8" stroke-linejoin="round" />
          <path d={HAND} fill="var(--c-lagoon-deep)" stroke="var(--c-ink)" stroke-width="1.8" stroke-linejoin="round" />
          <path d={STRIPES(14.4)} stroke="var(--c-lagoon)" stroke-width="1.8" stroke-linecap="round" />
          <path d={CUFF_PATH} fill="var(--c-seafoam)" stroke="var(--c-ink)" stroke-width="1.8" stroke-linejoin="round" />
        </svg>
      </button>
    </div>
  );
}
