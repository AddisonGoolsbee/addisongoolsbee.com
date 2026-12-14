import { createSignal } from "solid-js";
import { decryptWithPassword } from "../../utils/cryptography";
import { currentDecoderSecret } from "../../utils/state";
import { showSecretMessage } from "../../utils/handlers";
import { pocket } from "../../pocket";
import { SEALED_BY_WORD } from "../sealed";

export const PAGE_STEPS = 5;
export const PAGE_STORE = "secrets-page";
export const OPENED = "Something else opened on the secrets page.";
export const WHOLE_PAGE = "the-whole-page";

pocket.register({ unlocks: [{ id: WHOLE_PAGE, name: "The Whole Page", blurb: "Down, across, out, between, and blinking.", model: { shape: "disc", color: "#2fc6b3", accent: "#fff1c9" } }] });

const read = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(PAGE_STORE) ?? "{}");
  } catch {
    return {};
  }
};

const [clues, setClues] = createSignal(read());
export { clues };

export async function page(step: number) {
  if (step === PAGE_STEPS) {
    pocket.unlock(WHOLE_PAGE);
    return showSecretMessage("That's the whole page. For now.", 4000);
  }
  const next = await decryptWithPassword(SEALED_BY_WORD[`page-${step + 1}`], currentDecoderSecret()!);
  const all = { ...read(), [step + 1]: next };
  localStorage.setItem(PAGE_STORE, JSON.stringify(all));
  setClues(all);
  showSecretMessage(OPENED, 4000);
}

const MORSE: Record<string, string> = {
  a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..", m: "--",
  n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.", s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--..",
};

export function morse(text: string): boolean[] {
  const out: boolean[] = [];
  const gap = (n: number) => out.push(...Array(n).fill(false));
  text
    .toLowerCase()
    .split(/\s+/)
    .forEach((word, w) => {
      if (w) gap(4);
      [...word].forEach((c, i) => {
        if (i) gap(2);
        [...(MORSE[c] ?? "")].forEach((s, k) => {
          if (k) gap(1);
          out.push(...Array(s === "." ? 1 : 3).fill(true));
        });
      });
    });
  gap(14);
  return out;
}

export function spread(text: string, word: string): number[] {
  const want = word.toLowerCase().replace(/[^a-z]/g, "");
  const lower = text.toLowerCase();
  const step = Math.floor(lower.length / (want.length + 1));
  const picks: number[] = [];
  let at = -1;
  for (const c of want) {
    const far = lower.indexOf(c, Math.max(at + 1, (picks.length + 1) * step - step / 2));
    at = far >= 0 ? far : lower.indexOf(c, at + 1);
    if (at < 0) return [];
    picks.push(at);
  }
  return picks;
}
