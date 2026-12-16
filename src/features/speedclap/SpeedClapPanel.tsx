import QuadClap from "./QuadClap";
import { RECORD } from "./rate";
import { RECORD_VIDEO_URL } from "./constants";

export default function SpeedClapPanel() {
  return (
    <div data-testid="speed-clap" class="speed-clap mb-4">
      <div class="speed-clap-grid">
        <div>
          <p class="mb-3">
            The trick is the quad clap. Palm to palm, fingers to palm, then the hands swap and do it again from the other side: four claps every swing. Here's{" "}
            <a href={RECORD_VIDEO_URL} class="link" target="_blank">
              the video
            </a>
            .
          </p>
          <p>
            You can't quad clap a button, but two fingers beat one. Can you match my real-life clapping speed? <strong class="font-bold">{RECORD} a second</strong>, three seconds straight.
          </p>
        </div>
        <figure class="bg-moonlit-lo rounded-2xl px-3 pt-2 pb-1.5">
          <QuadClap class="block w-full max-w-[220px] mx-auto" />
          <figcaption class="text-xs font-extrabold uppercase tracking-[0.08em] text-muted text-center mt-1">Four claps a swing · 1/10 speed</figcaption>
        </figure>
      </div>
    </div>
  );
}
