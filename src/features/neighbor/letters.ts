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
      { kind: "date", text: "The Moon. Tuesday, I think. It's hard to tell up here." },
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
      {
        kind: "meta",
        lines: ["From: The Occupant, The Base, The Moon (hereinafter “Me”)", "To: You, down there, the loud one (hereinafter “the Clapper”)", "Re: 409,600 claps, and counting, unfortunately"],
      },
      { kind: "p", text: "WHEREAS Me wrote the Clapper one (1) perfectly polite letter;" },
      { kind: "p", text: "WHEREAS the Clapper answered by clapping three hundred thousand more times, which Me is choosing to read as a reply;" },
      { kind: "p", text: "WHEREAS sound cannot travel through a vacuum, a fact the Clapper appears to dispute;" },
      { kind: "p", text: "WHEREAS Me's pond now has waves. Small waves. Waves nonetheless;" },
      {
        kind: "p",
        text: "NOW, THEREFORE, the Clapper shall CEASE all clapping, high fiving, low fiving, applauding, slow clapping, golf clapping, and that thing where you clap once, really loud, at the end of something,",
      },
      { kind: "p", text: "and shall DESIST from starting again the moment the Clapper thinks Me has stopped listening. Me has not stopped listening. Me has never once stopped listening." },
      { kind: "p", text: "Failure to comply will result in consequences, to be decided by Me, in a mood." },
      { kind: "shout", text: "COME SEE ME IMMEDIATELY." },
      { kind: "sign", lines: ["Signed,", "Me"] },
      { kind: "ps", text: "Notarized, also by Me. I'm a notary now. I've had a lot of time." },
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
