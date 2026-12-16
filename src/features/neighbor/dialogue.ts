import type { Talk } from "./story";

export type Mood = "flat" | "cross" | "loud" | "soft";

export interface Line {
  text: string;
  mood?: Mood;
  act?: "open" | "give";
}

const CONVERSATIONS: Record<Exclude<Talk, "knock">, Line[]> = {
  complaint: [
    { text: "Who is it.", mood: "flat" },
    { text: "Oh. It's YOU.", mood: "cross" },
    { text: "Is that my letter? Did you bring my letter back to me?" },
    { text: "That's not how letters work. They go one way. That's the entire point of a letter." },
    { text: "Do you know what you sound like from up here? Popcorn. A popcorn machine having a bad day." },
    { text: "I came to the moon because there's no air. No air, no sound. That was the deal." },
    { text: "And then, every few seconds. Clap. Clap. Right in my good ear.", mood: "cross" },
    { text: "My pond ripples now. I used to sit and watch it be flat. That was my whole evening.", mood: "soft" },
    { text: "No, you can't come in.", mood: "flat" },
    { text: "Because you'll CLAP in here.", mood: "loud" },
    { text: "Go home. Sit on your hands. I'll know if you don't." },
  ],
  "complaint-again": [
    { text: "I can see you through the peephole.", mood: "flat" },
    { text: "Still no.", mood: "flat" },
    { text: "Go away. Quietly. You can do things quietly, right? Try it. For me." },
  ],
  "old-letter": [
    { text: "That's the old letter.", mood: "flat" },
    { text: "There's a newer one. It's angrier. I used a ruler." },
  ],
  cease: [
    { text: "Oh good. You got it." },
    { text: "Did you read the whole thing? I made it official. I'm very proud of the official part." },
    { text: "Look. Nobody wants the lawyer thing. I don't have a lawyer. I'd have to be the lawyer.", mood: "soft" },
    { text: "Let's stop the clapping.", mood: "flat" },
    { text: "I'm going to open the door. Don't clap. Don't even think in the shape of a clap." },
  ],
};

export const KNOCKS: Line[] = [
  { text: "I'm not home.", mood: "flat" },
  { text: "Nobody lives here. Especially not me.", mood: "flat" },
  { text: "Did you knock with your HANDS? Of course you did.", mood: "loud" },
  { text: "I've said everything I'm going to say. In writing.", mood: "cross" },
  { text: "Shh.", mood: "soft" },
];

export const WELCOME: Line[] = [
  { text: "Hi.", mood: "soft" },
  { text: "Come in, if you want. Shoes off. Hands where I can see them." },
  { text: "These are for you. Quiet Mittens. I knitted them out of moon lint and spite." },
  { text: "Put them on and every clap comes out as nothing. Like clapping a cloud." },
  { text: "Honestly, you'll probably give up clapping altogether. Nobody claps in mittens.", mood: "soft" },
];

export const AFTER: Line[] = [
  { text: "Shh. The pond is almost flat.", mood: "soft" },
  { text: "Are you wearing the mittens? Wear the mittens.", mood: "flat" },
  { text: "That shelf was alphabetical.", mood: "flat" },
  { text: "I'm listening to nothing. It's going very well.", mood: "soft" },
  { text: "You can stay. Quietly. Like a lamp.", mood: "flat" },
];

export function conversation(talk: Talk, knocks = 0): Line[] {
  return talk === "knock" ? [KNOCKS[knocks % KNOCKS.length]] : CONVERSATIONS[talk];
}

export const CHARS_PER_SECOND = 34;
export const typed = (line: Line, seconds: number) => Math.min(line.text.length, Math.floor(seconds * CHARS_PER_SECOND));
export const dwell = (line: Line) => Math.max(1.3, 0.75 + line.text.length * 0.035);
