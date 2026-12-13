import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/handlers";
import { showMoves } from "../look";

export const HIGH_FIVES_STORE = "high-fives";
export const STEPS = [25, 100, 400, 1600] as const;

const gold = { shape: "orb", color: "#ffcf3f", accent: "#fff5dc" } as const;
pocket.register({
  items: [{ id: "golden-hand", name: "Golden Hand", blurb: "Four hundred high fives. It's warm.", model: gold }],
  unlocks: STEPS.map((n) => ({ id: `high-five-${n}`, name: `${n.toLocaleString()} High Fives`, blurb: n >= 400 ? "There was a better way." : "Your hand hurts.", model: gold })),
});

const REWARD: Record<(typeof STEPS)[number], () => void> = {
  25: () => showMoves([{ channel: "particles", id: "hands", data: { kind: "emoji", emoji: "✋" } }]),
  100: () => showSecretMessage("There has to be a better way...", 4000),
  400: () => pocket.give("golden-hand"),
  1600: () => showMoves([{ channel: "persona", id: "champion", data: { name: "High Five Champion", blurb: "Howdy! I'm the High Five Champion. Sixteen hundred high fives, one hand, no breaks. My palm is red and I regret nothing. Nobody is coming for this title, I checked. You can keep going but it won't get weirder than this." } }]),
};

export function countHighFive() {
  const n = (Number(localStorage.getItem(HIGH_FIVES_STORE)) || 0) + 1;
  localStorage.setItem(HIGH_FIVES_STORE, String(n));
  const step = STEPS.find((s) => s === n);
  if (!step) return n;
  pocket.unlock(`high-five-${step}`);
  REWARD[step]();
  return n;
}
