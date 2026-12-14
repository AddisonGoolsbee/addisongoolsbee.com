import { pocket } from "../../pocket";
import { LETTERS, letterOf, MITTENS, type Letter } from "./ids";
import { LETTER_TEXT } from "./letters";
import type { Opening } from "./LetterView";

pocket.register({
  items: [
    { id: LETTERS.complaint, name: LETTER_TEXT.complaint.name, blurb: LETTER_TEXT.complaint.blurb, model: "neighbor-complaint" },
    { id: LETTERS.cease, name: LETTER_TEXT.cease.name, blurb: LETTER_TEXT.cease.blurb, model: "neighbor-cease" },
    { id: MITTENS, name: "Quiet Power Mittens", blurb: "Knitted on the moon. Every clap comes out silent and counts ten times. He doesn't know about the second part.", model: "neighbor-mittens" },
  ],
  holds: [LETTERS.complaint, LETTERS.cease, MITTENS],
});

const open = (letter: Letter, opening: Opening) => void import("./LetterView").then((m) => m.showLetter(letter, opening));

export function deliver(letter: Letter) {
  if (pocket.give(LETTERS[letter])) open(letter, "arrive");
}

pocket.on("hold", ({ id }) => {
  const letter = letterOf(id);
  if (letter) open(letter, "read");
});
