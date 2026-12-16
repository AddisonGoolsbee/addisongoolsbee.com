import type { Letter } from "./ids";

export type Block =
  | { kind: "date"; text: string }
  | { kind: "title"; text: string }
  | { kind: "meta"; lines: string[] }
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "shout"; text: string }
  | { kind: "sign"; lines: string[] }
  | { kind: "ps"; text: string };

export interface LetterText {
  name: string;
  blurb: string;
  mail: string;
  stamp: string;
  blocks: Block[];
}

export const LETTER_TEXT: Record<Letter, LetterText> = {
  complaint: {
    name: "Angry Letter",
    blurb: "From the moon. Very neatly addressed, and very angry.",
    mail: "Something came in the mail.",
    stamp: "MOON POST",
    blocks: [
      { kind: "p", text: "Dear neighbor," },
      { kind: "p", text: "I've been very upset with the sound you've been making. I can hear it all the way out here on the moon. I'M PISSED." },
      { kind: "p", text: "One hundred and two thousand four hundred claps. I counted. I didn't want to count. I had other hobbies. I used to, anyway." },
      { kind: "p", text: "I moved up here for the quiet. There's no air on the moon. Sound isn't supposed to travel. Yours does. I don't know how you're doing it, and I want you to stop doing it." },
      { kind: "p", text: "Every time you clap, my pond ripples. It's a still pond. That's the whole point of the pond. My wind chimes are chiming, and I specifically hung them where there's no wind." },
      { kind: "p", text: "If this keeps up, I am prepared to:" },
      { kind: "list", items: ["Write a second letter.", "Underline things in it.", "Tell the other neighbors. There are no other neighbors. I will find some."] },
      { kind: "p", text: "Keep it down." },
      { kind: "sign", lines: ["Your neighbor,", "the moon"] },
      { kind: "ps", text: "P.S. I know it's you. I have photos." },
    ],
  },
  cease: {
    name: "Legal Letter",
    blurb: "Legal, roughly. Stamped URGENT three times, once upside down.",
    mail: "Something came in the mail. It looks official.",
    stamp: "URGENT",
    blocks: [
      { kind: "title", text: "CEASE AND DESIST" },
      { kind: "meta", lines: ["From: Your neighbor, the moon", "To: You, down there, the loud one", "Re: 409,600 claps, and counting, unfortunately"] },
      { kind: "p", text: "Dear neighbor," },
      { kind: "p", text: "I wrote you one perfectly polite letter. You answered by clapping three hundred thousand more times. I'm choosing to read that as a reply." },
      { kind: "p", text: "Sound can't travel through a vacuum. Yours does. My pond has waves now. Small waves. Waves nonetheless." },
      { kind: "p", text: "So this is official. Stop clapping. All of it: high fives, low fives, applause, slow claps, golf claps, and that thing where you clap once, really loud, at the end of something." },
      { kind: "p", text: "And don't start again the moment you think I've stopped listening. I haven't stopped listening. I have never once stopped listening." },
      { kind: "p", text: "Failure to comply will result in consequences, to be decided by me, in a mood." },
      { kind: "shout", text: "COME SEE ME IMMEDIATELY." },
      { kind: "sign", lines: ["Signed,", "your neighbor"] },
      { kind: "ps", text: "Notarized, also by me. I'm a notary now. I've had a lot of time." },
    ],
  },
  invite: {
    name: "Invitation",
    blurb: "Short, for him. He used the good paper.",
    mail: "Something came in the mail. It's on nice paper.",
    stamp: "FAR POST",
    blocks: [
      { kind: "p", text: "Fine. Come over. Bring your hands. Not the mittens." },
      { kind: "sign", lines: ["Your neighbor,", "very far away"] },
    ],
  },
  thanks: {
    name: "Thank You Note",
    blurb: "Folded twice. Signed.",
    mail: "He hands you a note.",
    stamp: "BY HAND",
    blocks: [
      { kind: "p", text: "It was missing a clap. It was missing yours. Thank you." },
      { kind: "sign", lines: ["Your neighbor,", "next door, more or less"] },
    ],
  },
};

export const plainText = (l: LetterText) =>
  l.blocks
    .map((b) => ("text" in b ? b.text : "lines" in b ? b.lines.join("\n") : b.items.join("\n")))
    .join("\n\n");
