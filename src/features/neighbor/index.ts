import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { holdMessages, pinMessage } from "../../utils/message";
import { LETTERS, letterOf, MITTENS, RUNGS, type Letter } from "./ids";
import { LETTER_TEXT } from "./letters";
import type { Opening } from "./LetterView";

pocket.register({
  items: [
    { id: LETTERS.complaint, name: LETTER_TEXT.complaint.name, blurb: LETTER_TEXT.complaint.blurb, model: "neighbor-complaint" },
    { id: LETTERS.cease, name: LETTER_TEXT.cease.name, blurb: LETTER_TEXT.cease.blurb, model: "neighbor-cease" },
    { id: LETTERS.invite, name: LETTER_TEXT.invite.name, blurb: LETTER_TEXT.invite.blurb, model: "neighbor-invite" },
    { id: LETTERS.thanks, name: LETTER_TEXT.thanks.name, blurb: LETTER_TEXT.thanks.blurb, model: "neighbor-thanks" },
    { id: MITTENS, name: "Quiet Power Mittens", blurb: "Knitted on the moon. Every clap comes out silent and counts ten times. He doesn't know about the second part.", model: "neighbor-mittens" },
  ],
  holds: [LETTERS.complaint, LETTERS.cease, LETTERS.invite, LETTERS.thanks, MITTENS],
});

const [showing, setShowing] = createSignal(0);
export const lettersOpen = () => showing() > 0;

const open = (letter: Letter, opening: Opening) => {
  setShowing((n) => n + 1);
  holdMessages(true);
  void import("./LetterView").then((m) =>
    m.showLetter(letter, opening, () => {
      setShowing((n) => n - 1);
      if (!showing()) holdMessages(false);
    }),
  );
};

export function due(count: number): Letter | null {
  if (lettersOpen()) return null;
  if (count >= RUNGS.complaint && !pocket.found(LETTERS.complaint)) return "complaint";
  if (count >= RUNGS.cease && !pocket.found(LETTERS.cease)) return "cease";
  if (count >= RUNGS.invite && !pocket.found(LETTERS.invite)) return "invite";
  return null;
}

export function deliver(letter: Letter) {
  if (!pocket.give(LETTERS[letter])) return;
  pinMessage(LETTER_TEXT[letter].mail, 4000);
  open(letter, "arrive");
}

pocket.on("hold", ({ id }) => {
  const letter = letterOf(id);
  if (letter) open(letter, "read");
});
