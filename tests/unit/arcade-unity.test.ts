import { describe, expect, it } from "vitest";
import { builtFrames, catalog } from "../../src/worlds/arcade/catalog";
import type { ArcadeMeta } from "../../src/worlds/arcade/types";

const UNITY = ["bicycle-scramble", "falling-blocks", "headstrong", "ice-puzzle", "orange-addison"];
const OWN = ["moonlet", "morse-game", "motion-mapper", "pokemon-quiz", ...UNITY];

const metas = import.meta.glob<ArcadeMeta>("../../src/worlds/arcade/games/*/meta.ts", { eager: true, import: "default" });
const own = Object.fromEntries(Object.entries(metas).filter(([path]) => OWN.some((id) => path.includes(`/games/${id}/`))));
const mounts = { "../../src/worlds/arcade/games/moonlet/game.ts": () => Promise.resolve(() => () => {}) };
const built = (ids: string[]) => builtFrames(Object.fromEntries(ids.map((id) => [`/public/arcade-games/${id}/index.html`, () => ""])));

describe("Addison's own cabinets", () => {
  it("leave out every Unity game until its build folder exists", () => {
    const ids = catalog(own, mounts, built(["morse-game", "motion-mapper", "pokemon-quiz"])).map((g) => g.meta.id);
    expect(ids.sort()).toEqual(["moonlet", "morse-game", "motion-mapper", "pokemon-quiz"]);
  });

  it("add each Unity game once Addison drops its build in", () => {
    const ids = catalog(own, mounts, built(["morse-game", "motion-mapper", "pokemon-quiz", "headstrong", "falling-blocks"])).map((g) => g.meta.id);
    expect(ids).toContain("headstrong");
    expect(ids).toContain("falling-blocks");
    expect(ids).not.toContain("ice-puzzle");
  });

  it("keep titles short, ids matched, Unity games optional, and only falling-blocks asks for a reload control", () => {
    for (const meta of Object.values(own)) expect(meta.title.length).toBeLessThanOrEqual(14);
    for (const id of UNITY) {
      const meta = Object.values(own).find((m) => m.id === id)!;
      expect(meta.optional).toBe(true);
      expect(meta.frame!.startsWith(`/arcade-games/${id}/index.html`)).toBe(true);
      expect(new URL(meta.frame!, "http://x").searchParams.get("reload")).toBe(id === "falling-blocks" ? "1" : null);
    }
  });
});
