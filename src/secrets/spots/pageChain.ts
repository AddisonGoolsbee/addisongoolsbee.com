import { createSignal } from "solid-js";
import { decryptWithPassword } from "../../utils/cryptography";
import { currentDecoderSecret } from "../../utils/state";
import { showSecretMessage } from "../../utils/handlers";
import { pocket } from "../../pocket";
import { SEALED_BY_WORD } from "../sealed";

import { setWholePage, WHOLE_PAGE } from "../wholePage";

export const PAGE_STEPS = 7;
export const PAGE_STORE = "secrets-page";
export const NEXT = [
  "",
  "The page just got wider. Scroll it sideways.",
  "The page shrank back. Something useless turned up halfway back up.",
  "Some letters on this page just lit up. Read them in order.",
  "Something small under the text started blinking. Dots and dashes.",
  "A row of numbers turned up under the blinking bar.",
  "One more line turned up under the numbers.",
];
export const DONE = "You read the whole page. The secrets tab is yours now: look up.";

pocket.register({ unlocks: [{ id: WHOLE_PAGE, name: "The Whole Page", blurb: "Down, across, flipped, between, blinking, counted and shifted. The tab up top stays lit for you.", model: { shape: "disc", color: "#2fc6b3", accent: "#fff1c9" } }] });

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
    setWholePage(true);
    return showSecretMessage(DONE, 6000);
  }
  const next = await decryptWithPassword(SEALED_BY_WORD[`page-${step + 1}`], currentDecoderSecret()!);
  const all = { ...read(), [step + 1]: next };
  localStorage.setItem(PAGE_STORE, JSON.stringify(all));
  setClues(all);
  showSecretMessage(NEXT[step], 5000);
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

export const numbers = (text: string) =>
  text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => [...w].map((c) => c.charCodeAt(0) - 96).join(" "))
    .join("   ");

export const shifted = (text: string) => text.toLowerCase().replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 1) % 26) + 97));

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
