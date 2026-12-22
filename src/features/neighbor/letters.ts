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
      { kind: "p", text: "I noticed you have been making a lot of sound with those flabby hands of yours. And I mean a LOT of sound. I can hear it all the way out here on the moon. I'M PISSED." },
      { kind: "p", text: "One hundred and two thousand four hundred claps. You didn't think, oh, I don't know, clapping ten thousand times was good enough?" },
      { kind: "p", text: "I moved up here for the quiet. There's no air on the moon. Sound isn't supposed to travel. Lo and behold, I still hear your clapping. Stop it." },
      { kind: "p", text: "Every time you clap, my pond ripples. My STILL POND. My wind chimes (which let me inform you, I only purchased because I liked how they looked) chime incessantly." },
      { kind: "p", text: "If this keeps up, I am prepared to:" },
      { kind: "list", items: ["Get very angry", "Write a second letter", "Inform the authorities"] },
      { kind: "p", text: "Keep it down." },
      { kind: "sign", lines: ["Your neighbor,", "Moon Man"] },
    ],
  },
  cease: {
    name: "Legal Letter",
    blurb: "Legal, roughly. Stamped URGENT three times, once upside down.",
    mail: "Something came in the mail. It looks official.",
    stamp: "URGENT",
    blocks: [
      { kind: "title", text: "CEASE AND DESIST" },
      { kind: "p", text: "Dear neighbor," },
      { kind: "p", text: "This is not funny. STOP YOUR CLAPPING." },
      { kind: "p", text: "At first, I thought maybe this is a misunderstanding. I sent a nice letter. I agonized over it. Surely, I thought. How naive." },
      { kind: "p", text: "Then, I thought, maybe this fleshy human will tire itself out. How naive. Four hundred thousand claps? Are you out of your mind?" },
      { kind: "p", text: "Next I wrote to the authorities. They laughed at me. Did you know that? They sent back 'LOL'. They said they 'did not have enough staff to police the moon'. Can you believe that?" },
      { kind: "p", text: "I have no other choice, I must use my last resort." },
      { kind: "shout", text: "COME SEE ME IMMEDIATELY." },
      { kind: "sign", lines: ["Signed,", "your neighbor,", "Moon Man"] },
    ],
  },
  invite: {
    name: "Invitation",
    blurb: "Short, for him. He used the good paper.",
    mail: "Something came in the mail. It's on nice paper.",
    stamp: "FAR POST",
    blocks: [
      { kind: "p", text: "Fine. Come over. Bring your hands. Not the mittens." },
      { kind: "sign", lines: ["Your neighbor,", "very far away", "M.M."] },
    ],
  },
  thanks: {
    name: "Thank You Note",
    blurb: "Folded twice. Signed.",
    mail: "He hands you a note.",
    stamp: "BY HAND",
    blocks: [
      { kind: "p", text: "It was missing a clap. It was missing yours. Thank you." },
      { kind: "sign", lines: ["Your neighbor,", "next door, more or less", "M.M."] },
    ],
  },
};

export const plainText = (l: LetterText) =>
  l.blocks
    .map((b) => ("text" in b ? b.text : "lines" in b ? b.lines.join("\n") : b.items.join("\n")))
    .join("\n\n");
