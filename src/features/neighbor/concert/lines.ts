import type { Line } from "../dialogue";

export const ARRIVE: Line[] = [{ text: "Oh. You actually came.", mood: "soft" }];

export const GREET: Line[] = [
  { text: "Hands and everything. Good.", mood: "soft" },
  { text: "I wrote something. Out here it's finally quiet enough to hear it." },
  { text: "It's nearly done. It's missing one thing." },
  { text: "A clap. On the beat. Only on the beat.", mood: "flat" },
];

export const MITTENS_ON: Line[] = [
  { text: "Mittens.", mood: "flat" },
  { text: "I said not the mittens. Take them off.", mood: "cross" },
];

export const MITTENS_OFF: Line[] = [{ text: "Thank you. Those were a mistake. My mistake.", mood: "soft" }];

export const AGAIN: Line[][] = [[{ text: "Again.", mood: "soft" }], [{ text: "Listen first. Then clap.", mood: "soft" }], [{ text: "Close. Once more.", mood: "soft" }], [{ text: "Shh. From there.", mood: "soft" }]];

export const FIRST_CLAP: Line[] = [{ text: "Oh. So that's what it sounds like.", mood: "soft" }];

export const HUNG: Line[] = [{ text: "There. A good one, for once.", mood: "soft" }];

export const AFTER: Line[][] = [
  [{ text: "It's finished. It plays itself now.", mood: "soft" }],
  [{ text: "Clap whenever you like. It goes with everything.", mood: "soft" }],
  [{ text: "I took the earmuffs off. I don't need them.", mood: "soft" }],
];
