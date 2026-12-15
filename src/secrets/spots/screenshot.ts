import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/handlers";

export const SCREENSHOT = "screenshot";

pocket.register({
  unlocks: [{ id: SCREENSHOT, name: "Say Cheese", blurb: "Caught you taking a picture.", model: { shape: "box", color: "#2b2f3a", accent: "#ffcf3f" } }],
});

const MAC_CHORDS = new Set(["Digit3", "Digit4", "Digit5", "Digit6"]);

export const isScreenshot = (e: KeyboardEvent) =>
  (e.type === "keyup" && e.code === "PrintScreen") || (e.type === "keydown" && e.metaKey && e.shiftKey && MAC_CHORDS.has(e.code));

export function screenshots() {
  const seen = (e: KeyboardEvent) => {
    if (!isScreenshot(e)) return;
    pocket.unlock(SCREENSHOT);
    showSecretMessage("Say cheese. I saw that.", 3000, [SCREENSHOT]);
  };
  addEventListener("keydown", seen);
  addEventListener("keyup", seen);
  return () => {
    removeEventListener("keydown", seen);
    removeEventListener("keyup", seen);
  };
}
