import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { holdMessages, pinMessage } from "../../utils/message";
import { LETTERS, letterOf, MITTENS, POSTCARD, type Mail } from "./ids";
import { LETTER_TEXT } from "./letters";
import type { Opening } from "./LetterView";
import { POSTCARD_TEXT } from "./postcard";
import { nextMail } from "./story";

pocket.register({
  items: [
    { id: LETTERS.complaint, name: LETTER_TEXT.complaint.name, blurb: LETTER_TEXT.complaint.blurb, model: "neighbor-complaint" },
    { id: LETTERS.cease, name: LETTER_TEXT.cease.name, blurb: LETTER_TEXT.cease.blurb, model: "neighbor-cease" },
    { id: LETTERS.invite, name: LETTER_TEXT.invite.name, blurb: LETTER_TEXT.invite.blurb, model: "neighbor-invite" },
    { id: LETTERS.thanks, name: LETTER_TEXT.thanks.name, blurb: LETTER_TEXT.thanks.blurb, model: "neighbor-thanks" },
    { id: MITTENS, name: "Quiet Mittens", blurb: "Knitted on the moon. Every clap comes out silent and counts ten times. He doesn't know about the second part.", model: "neighbor-mittens" },
    { id: POSTCARD, name: POSTCARD_TEXT.name, blurb: POSTCARD_TEXT.blurb, model: "neighbor-postcard" },
  ],
  holds: [LETTERS.complaint, LETTERS.cease, LETTERS.invite, LETTERS.thanks, MITTENS, POSTCARD],
});

const [showing, setShowing] = createSignal(0);
export const lettersOpen = () => showing() > 0;

const done = () => {
  setShowing((n) => n - 1);
  if (!showing()) holdMessages(false);
};

const open = (mail: Mail, opening: Opening) => {
  setShowing((n) => n + 1);
  holdMessages(true);
  if (mail === "postcard") void import("./PostcardView").then((m) => m.showPostcard(opening, done));
  else void import("./LetterView").then((m) => m.showLetter(mail, opening, done));
};

export function due(count: number): Mail | null {
  if (lettersOpen()) return null;
  return nextMail(count, (id) => pocket.found(id));
}

export function deliver(mail: Mail) {
  if (!pocket.give(mail === "postcard" ? POSTCARD : LETTERS[mail])) return;
  if (mail === "postcard") pinMessage(POSTCARD_TEXT.mail, 4000, [POSTCARD]);
  else pinMessage(LETTER_TEXT[mail].mail, 4000);
  open(mail, "arrive");
}

pocket.on("hold", ({ id }) => {
  if (id === POSTCARD) return open("postcard", "read");
  const letter = letterOf(id);
  if (letter) open(letter, "read");
});
