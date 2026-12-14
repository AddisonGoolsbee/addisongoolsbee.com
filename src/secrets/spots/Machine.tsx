import { createSignal, onCleanup, Show } from "solid-js";
import { sfx } from "../../engine/sound";
import { clues } from "./pageChain";

export const NOTE_AFTER = 3;
export const MACHINE_STORE = "machine";

const LEVER_ON = -25;
const LEVER_OFF = 25;
const LID_OPEN = -72;
const ARM_REST = 180;
const ARM_TOUCH = 300;
const ARM_PUSH = 314;

type Move = { to: number; ms: number; ease: string };
const still = (to: number): Move => ({ to, ms: 0, ease: "linear" });
const OUT = "cubic-bezier(.22,1,.36,1)";
const IN = "cubic-bezier(.55,0,1,.45)";
const SPRING = "cubic-bezier(.34,1.56,.64,1)";

const saved = () => Number(localStorage.getItem(MACHINE_STORE)) || 0;

export default function Machine() {
  const [on, setOn] = createSignal(false);
  const [flips, setFlips] = createSignal(saved());
  const [lever, setLever] = createSignal<Move>(still(LEVER_OFF));
  const [lid, setLid] = createSignal<Move>(still(0));
  const [arm, setArm] = createSignal<Move>(still(ARM_REST));
  let timers: ReturnType<typeof setTimeout>[] = [];
  const clear = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  onCleanup(clear);
  const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
  const move = (set: (m: Move) => void, to: number, ms: number, ease: string) => set(calm() ? still(to) : { to, ms, ease });

  const flip = () => {
    if (on()) return;
    clear();
    setOn(true);
    sfx("machine.flip");
    move(setLever, LEVER_ON, 90, OUT);
    at(120, () => {
      move(setLid, LID_OPEN, 200, SPRING);
      sfx("machine.lid");
    });
    at(200, () => move(setArm, ARM_TOUCH, 260, OUT));
    at(470, () => {
      move(setArm, ARM_PUSH, 110, IN);
      move(setLever, LEVER_OFF, 110, IN);
    });
    at(580, () => {
      setOn(false);
      sfx("machine.off");
      const n = flips() + 1;
      localStorage.setItem(MACHINE_STORE, String(n));
      setFlips(n);
    });
    at(640, () => move(setArm, ARM_REST, 300, "cubic-bezier(.65,0,.35,1)"));
    at(950, () => move(setLid, 0, 140, IN));
    at(1090, () => sfx("machine.shut"));
  };

  const turn = (m: Move) => ({ transform: `rotate(${m.to}deg)`, transition: `transform ${m.ms}ms ${m.ease}` });
  const note = () => flips() >= NOTE_AFTER && clues()[3];

  return (
    <div data-testid="page-machine" data-flips={flips()} class="flex flex-col items-center gap-2 my-6">
      <button
        type="button"
        data-testid="machine-switch"
        data-sfx="off"
        role="switch"
        aria-checked={on()}
        aria-label="Switch"
        onClick={flip}
        class="press block w-[150px] sm:w-[170px] rounded-2xl"
      >
        <svg viewBox="0 -44 160 146" class="block w-full h-auto overflow-visible" aria-hidden="true" fill="none" stroke="var(--c-ink)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
          <g transform="translate(80 84)">
            <g style={turn(arm())}>
              <rect x="-4" y="-4.5" width="66" height="9" rx="4.5" fill="var(--c-dusk)" />
              <circle cx="66" cy="0" r="5.5" fill="var(--c-berry)" />
              <circle cx="0" cy="0" r="3" fill="var(--c-ink)" stroke="none" />
            </g>
          </g>
          <rect x="8" y="50" width="144" height="46" rx="5" fill="var(--c-turquoise)" />
          <path d="M10.5 56 L149.5 56 L149.5 53 Q149.5 52.5 149 52.5 L11 52.5 Q10.5 52.5 10.5 53 Z" fill="var(--c-lagoon-deep)" stroke="none" />
          <path d="M14 96 L14 100 L26 100 L26 96 M134 96 L134 100 L146 100 L146 96" fill="var(--c-ink)" />
          <g transform="translate(124 50)">
            <g style={turn(lever())}>
              <rect x="-2.5" y="-28" width="5" height="28" rx="2.5" fill="var(--c-moonlit)" />
              <circle cx="0" cy="-28" r="5.5" fill="var(--c-gold)" />
            </g>
          </g>
          <rect x="114" y="45" width="20" height="5" rx="2" fill="var(--c-dusk)" />
          <g transform="translate(22 50)">
            <g style={turn(lid())}>
              <rect x="-2" y="-6" width="92" height="6" rx="2.5" fill="var(--c-lagoon-deep)" />
            </g>
            <circle cx="0" cy="-3" r="2.5" fill="var(--c-ink)" stroke="none" />
          </g>
        </svg>
      </button>
      <Show
        when={note()}
        fallback={
          <p data-testid="machine-hint" class="text-sm text-ink/70 text-center">
            Flip the switch three times. It will hand you the next word.
          </p>
        }
      >
        <p data-testid="machine-note" class="bg-moonlit-lo rounded-2xl rotate-[-3deg] px-3 py-1.5 font-display text-sm text-ink animate-pop-in">
          It says "<span data-testid="machine-word">{note()}</span>". Type that.
        </p>
      </Show>
    </div>
  );
}
