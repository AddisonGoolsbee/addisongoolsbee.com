import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/handlers";
import { RESET_EVENT } from "../resetEvent";

export const TINY_MOON = "tiny-moon";
export const SHRUNK = 0.35;
const ZAP_MS = 900;

pocket.register({ items: [{ id: TINY_MOON, name: "Tiny Moon", blurb: "Shrunk and stolen. Don't tell the tides.", model: { shape: "orb", color: "#fff1c9", accent: "#a26bff" } }] });

const moon = () => document.querySelector<HTMLCanvasElement>('canvas[data-testid="moon"]');
const stolen = () => document.documentElement.dataset.moonStolen === "1";

function giveBack() {
  delete document.documentElement.dataset.moonStolen;
  moon()?.animate([{ transform: `scale(${SHRUNK})` }, { transform: "scale(1.1)", offset: 0.7 }, { transform: "scale(1)" }], { duration: 600, easing: "ease-out" });
}

addEventListener(RESET_EVENT, () => stolen() && giveBack());

export function stealMoon() {
  if (stolen()) {
    giveBack();
    return showSecretMessage("Fine. Put it back where you found it.");
  }
  document.documentElement.dataset.moonStolen = "1";
  moon()?.animate(
    [
      { transform: "scale(1)", filter: "none" },
      { transform: "scale(1.12)", filter: "hue-rotate(120deg) brightness(1.8)", offset: 0.3 },
      { transform: `scale(${SHRUNK})`, filter: "none" },
    ],
    { duration: ZAP_MS, easing: "cubic-bezier(.6,0,.4,1)" },
  );
  pocket.give(TINY_MOON);
  showSecretMessage("Shrink ray fired. The moon is yours now.");
}
