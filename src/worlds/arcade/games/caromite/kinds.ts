import { palette } from "../../../../palette";

export type KindId = "you" | "post" | "rover" | "banker" | "sower" | "dart" | "comet" | "wisp" | "warden";
export type Move = "still" | "wander" | "hunt";

export interface Kind {
  id: KindId;
  color: string;
  trim: string;
  speed: number;
  fire: number;
  shell: number;
  bounces: number;
  live: number;
  mines: number;
  smart: 0 | 1 | 2;
  turn: number;
  move: Move;
  jitter: number;
  rocket: boolean;
  cloak: boolean;
}

const base = { mines: 0, smart: 0, jitter: 0.05, rocket: false, cloak: false } as const;

export const KINDS: Record<KindId, Kind> = {
  you: { ...base, id: "you", color: palette.lagoon, trim: palette.seafoam, speed: 2.05, fire: 0.3, shell: 5.2, bounces: 1, live: 5, mines: 2, turn: 0.5, move: "still" },
  post: { ...base, id: "post", color: "#858aa1", trim: palette.starlight, speed: 0, fire: 1.7, shell: 3.1, bounces: 0, live: 1, turn: 0.05, move: "still", jitter: 0.1 },
  rover: { ...base, id: "rover", color: palette["paper-dim"], trim: palette.cream, speed: 0.6, fire: 1.3, shell: 3.2, bounces: 1, live: 1, turn: 0.075, move: "wander", smart: 1 },
  banker: { ...base, id: "banker", color: palette.plum, trim: palette.portal, speed: 0, fire: 0.95, shell: 4.6, bounces: 2, live: 2, smart: 2, turn: 0.12, move: "still" },
  sower: { ...base, id: "sower", color: palette.berry, trim: palette.moon, speed: 1, fire: 1.2, shell: 3.3, bounces: 1, live: 1, mines: 3, smart: 1, turn: 0.085, move: "wander" },
  dart: { ...base, id: "dart", color: palette.go, trim: palette.seafoam, speed: 2.3, fire: 0.6, shell: 4, bounces: 0, live: 2, turn: 0.12, move: "hunt" },
  comet: { ...base, id: "comet", color: palette.gold, trim: palette.cream, speed: 0.45, fire: 1.5, shell: 8.4, bounces: 0, live: 1, smart: 2, turn: 0.1, move: "wander", rocket: true },
  wisp: { ...base, id: "wisp", color: palette.crystal, trim: palette.starlight, speed: 0.85, fire: 1, shell: 3.6, bounces: 1, live: 2, mines: 1, smart: 1, turn: 0.1, move: "wander", cloak: true },
  warden: { ...base, id: "warden", color: palette.starlight, trim: palette.portal, speed: 1.6, fire: 0.55, shell: 5.4, bounces: 2, live: 3, mines: 2, smart: 2, turn: 0.16, move: "hunt" },
};

export const ENEMIES: KindId[] = ["post", "rover", "banker", "sower", "dart", "comet", "wisp", "warden"];

export const POINTS: Record<KindId, number> = {
  you: 0,
  post: 100,
  rover: 150,
  banker: 250,
  sower: 250,
  dart: 300,
  comet: 300,
  wisp: 400,
  warden: 500,
};
