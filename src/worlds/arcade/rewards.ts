export const OPEN = ["minesweeper", "snake", "caromite", "backbeat", "needle", "hopspire", "tidewarden", "skyfork"];

export const REWARDS: Record<string, string> = {
  hew: "lint",
  flinch: "token",
  echo: "home-backstage",
  "reel-snap": "easter-egg",
  "hold-five": "hammer",
  "dome-shuffle": "watch",
  "pair-drift": "galaxy-wick",
  "twin-peek": "word:moon",
  "lamp-loop": "lighthouse-edge",
  "morse-game": "lighthouse-answer",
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
