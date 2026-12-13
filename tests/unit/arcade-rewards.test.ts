import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { HIDEOUTS } from "../../src/features/party/hideouts";
import { OPEN, REWARDS, withRewards } from "../../src/worlds/arcade/rewards";

const root = resolve(__dirname, "../..");
const games = readdirSync(join(root, "src/worlds/arcade/games")).filter((id) => statSync(join(root, "src/worlds/arcade/games", id)).isDirectory());
const keys = JSON.parse(readFileSync(join(root, "src/secrets/keys.ts"), "utf8").match(/export const KEYS = (\[[^\]]*\])/)![1].replace(/,\s*\]/, "]")) as string[];
const NEVER = ["src/utils/secrets.ts", "src/utils/cryptography.ts", "src/worlds/arcade/rewards.ts"];

const sources = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) return name === "previousVersions" ? [] : sources(path);
    return /\.tsx?$/.test(name) && !NEVER.includes(path) ? [readFileSync(join(root, path), "utf8")] : [];
  });

describe("arcade rewards", () => {
  it("opens a small front row and gives every other game its own find", () => {
    const rotunda = games.filter((id) => keys.includes(id));
    expect(rotunda.sort()).toEqual(["forage", "juggle", "jugs"]);
    expect(OPEN.length).toBeLessThanOrEqual(8);
    expect(OPEN).toContain("minesweeper");
    for (const id of games) {
      const own = /\bkey: "/.test(readFileSync(join(root, "src/worlds/arcade/games", id, "meta.ts"), "utf8"));
      const homes = [OPEN.includes(id), id in REWARDS, own, rotunda.includes(id)].filter(Boolean);
      expect(homes, id).toHaveLength(1);
    }
    expect(new Set(Object.values(REWARDS)).size).toBe(Object.values(REWARDS).length);
  });

  it("keys every reward to a find that exists", () => {
    const text = sources("src").join("\n");
    for (const [game, find] of Object.entries(REWARDS)) {
      if (find.startsWith("word:")) expect(keys, game).toContain(find.slice(5));
      else if (find.startsWith("party:")) expect(HIDEOUTS as readonly string[], game).toContain(find.slice(6));
      else expect(text.includes(`"${find}"`), `${game} wants ${find}`).toBe(true);
    }
  });

  it("refuses a game keyed both in its meta and in the rewards", () => {
    const game = (key?: string) => ({ meta: { id: "hew", key } });
    expect(withRewards([game()], { hew: "lint" })[0].meta.key).toBe("lint");
    expect(withRewards([game("feather")], {})[0].meta.key).toBe("feather");
    expect(() => withRewards([game("feather")], { hew: "lint" })).toThrow(/rewards/);
  });
});
