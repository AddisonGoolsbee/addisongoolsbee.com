import QuadClap from "./QuadClap";
import { RECORD } from "./rate";

export default function SpeedClapPanel() {
  return (
    <div data-testid="speed-clap" class="speed-clap mb-4">
      <div class="speed-clap-grid">
        <div>
          <h3 class="font-bold mb-2">How to speed clap</h3>
          <p class="mb-3">
            I've made this visual to explain it. You want to get two claps per movement (normal clapping gives you half a clap per movement). Rotate at the elbows, you should only be moving your elbows. Bend your fingers at 120°, and try to just get one side down.
          </p>
          <p class="mb-3">
            Start with right palm to left palm, make a clapping sound and hold it there. Then, only rotating both your elbows in the same direction, clap with your right fingers to your left palm. This is the hardest part, make sure your right hand doesn't slide along the left hand.
          </p>
          <p class="mb-3">
            Once you get that down, do those two claps in one continuous motion. Now you're positioned to do left palm to right palm going the other way, and you repeat those two claps on the other hand.
          </p>
          <p>
            You can't quad clap a button, but two fingers beat one. Can you match my real-life clapping speed? <strong class="font-bold">{RECORD} a second</strong>, three seconds straight.
          </p>
        </div>
        <figure class="bg-moonlit-lo rounded-2xl px-3 pt-2 pb-1.5">
          <QuadClap class="block w-full max-w-[220px] mx-auto" />
          <figcaption class="text-xs font-extrabold uppercase tracking-[0.08em] text-muted text-center mt-1">1/10 speed</figcaption>
        </figure>
      </div>
    </div>
  );
}
