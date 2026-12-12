export const OPEN = ["2048", "pin-climb", "thunder", "radius-raid", "backbeat", "needle", "bust", "swingby"];

export const REWARDS: Record<string, string> = {
  hew: "lint",
  flinch: "token",
  echo: "home-backstage",
  "ball-tour": "party:odd-ball",
  survivor: "moon-dust",
  reelstop: "easter-egg",
  redraw: "hammer",
  streak: "watch",
  liftoff: "feather",
  twinstars: "galaxy-wick",
  moonwheel: "word:moon",
  "hyper-laser": "station-crawlspace",
  snake: "chart-left",
  minesweeper: "chart-right",
  fifteen: "home-collapse",
  "same-game": "party:juggle",
  reversi: "party:encore",
  net: "station-locker",
  klondike: "lost-time",
  chess: "word:galaxy",
  "micro-racer": "ringline-ticket",
  pinball: "desk-mug",
  caromite: "proof",
  roygbiv: "polished-sky",
  "morse-game": "lighthouse-answer",
  "the-last-spartan": "champion",
  "pokemon-quiz": "pocket-universe",
  headstrong: "lighthouse-leviathan",
  "bicycle-scramble": "ringline-shortcut",
  "ice-puzzle": "drivein-before",
  "falling-blocks": "lost-returned",
  "orange-addison": "the-last-secret",
};

export function withRewards<G extends { meta: { id: string; key?: string } }>(games: G[], rewards: Record<string, string> = REWARDS): G[] {
  return games.map((g) => {
    const reward = rewards[g.meta.id];
    if (reward === undefined) return g;
    if (g.meta.key !== undefined) throw new Error(`arcade game ${g.meta.id} has a key in its meta and in rewards.ts`);
    return { ...g, meta: { ...g.meta, key: reward } };
  });
}
