import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/handlers";
import { showMoves } from "../look";

export const HIGH_FIVES_STORE = "high-fives";
export const STEPS = [25, 100, 250, 400, 1600] as const;
export const SILLY = 10_000;
export const COOKED = "high-five-cooked";

const gold = { shape: "orb", color: "#ffcf3f", accent: "#fff5dc" } as const;
pocket.register({
  items: [{ id: "golden-hand", name: "Golden Hand", blurb: "Four hundred high fives. It's warm.", model: gold }],
  unlocks: [
    ...STEPS.map((n) => ({ id: `high-five-${n}`, name: `${n.toLocaleString()} High Fives`, blurb: n >= 400 ? "There was a better way." : "Your hand hurts.", model: gold })),
    { id: COOKED, name: "Cooked Books", blurb: "Nobody's hand is that fast.", model: gold },
  ],
});

const SAY: Record<number, string> = {
  100: "Next thing at 250.",
  150: "If only there were a better way...",
};

const REWARD: Partial<Record<(typeof STEPS)[number], () => void>> = {
  25: () => showMoves([{ channel: "particles", id: "hands", data: { kind: "emoji", emoji: "✋" } }]),
  400: () => pocket.give("golden-hand"),
  1600: () => showMoves([{ channel: "persona", id: "champion", data: { name: "High Five Champion", blurb: "Howdy! I'm the High Five Champion. Sixteen hundred high fives, one hand, no breaks. My palm is red and I regret nothing. Nobody is coming for this title, I checked. You can keep going but it won't get weirder than this." } }]),
};

const [mine, setMine] = createSignal(0);
export const myHighFives = mine;

export function readHighFives() {
  const raw = localStorage.getItem(HIGH_FIVES_STORE);
  const n = Number(raw);
  const whole = Number.isSafeInteger(n) && n >= 0;
  if (raw !== null && (!whole || n >= SILLY)) pocket.unlock(COOKED);
  setMine(whole ? n : 0);
  return mine();
}

export function countHighFive() {
  const n = readHighFives() + 1;
  localStorage.setItem(HIGH_FIVES_STORE, String(n));
  setMine(n);
  const line = SAY[n];
  if (line) showSecretMessage(line, 4000);
  const step = STEPS.find((s) => s === n);
  if (step) {
    pocket.unlock(`high-five-${step}`);
    REWARD[step]?.();
  }
  return n;
}
