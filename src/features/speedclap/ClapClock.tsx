import { Portal } from "solid-js/web";
import Audience from "./Audience";
import { RECORD } from "./rate";
import { bestClapsPerSecond, shownClapRate, crowdCheering } from "./speedClap";

const Stopwatch = () => (
  <svg viewBox="0 0 16 16" class="inline-block w-3.5 h-3.5 -mt-0.5 mr-1 align-middle" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <polygon points="8,3.5 11.5,5 13,8.5 11.5,12 8,13.5 4.5,12 3,8.5 4.5,5" />
    <path d="M6.5 1.5h3M8 3.5V1.5M8 8.5l1.8-2" />
  </svg>
);

export default function ClapClock() {
  return (
    <>
      <p
        data-testid="clap-clock"
        data-rate={shownClapRate().toFixed(1)}
        data-best={bestClapsPerSecond().toFixed(1)}
        aria-label="Clap Clock"
        class={`text-xs sm:text-sm font-semibold tabular-nums mt-0.5 whitespace-nowrap ${crowdCheering() ? "text-gold-deep" : "text-muted/60"}`}
      >
        <Stopwatch />
        <span class="inline-block min-w-[2.2em] text-right">{shownClapRate().toFixed(1)}</span>
        {" claps/s · best "}
        {bestClapsPerSecond().toFixed(1)}
        {` · to beat ${RECORD}`}
      </p>
      <Portal>
        <Audience cheering={crowdCheering} />
      </Portal>
    </>
  );
}
