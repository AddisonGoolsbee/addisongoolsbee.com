import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { catalog } from "../../src/worlds/arcade/catalog";
import type { ArcadeMeta } from "../../src/worlds/arcade/types";

const IDS = ["2048", "pin-climb", "thunder", "survivor", "hyper-laser", "swingby", "ball-tour", "roygbiv", "radius-raid", "the-last-spartan"];
const root = resolve(__dirname, "../..");
const pub = (...p: string[]) => join(root, "public/arcade-games", ...p);

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });

const loads = (path: string) =>
  [...readFileSync(path, "utf8").matchAll(/<(?:script|img|link|iframe|source|audio|video|embed)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']|url\(\s*["']?([^"')]+)/g)]
    .map((m) => m[1] ?? m[2])
    .filter((u) => !u.startsWith("data:") && !u.startsWith("#"));

describe("copied open source cabinets", () => {
  const all = import.meta.glob<ArcadeMeta>("../../src/worlds/arcade/games/*/meta.ts", { eager: true, import: "default" });
  const metas = Object.fromEntries(Object.entries(all).filter(([, m]) => IDS.includes(m.id)));

  it("register as frame games with the real title, an accent and an author on the attract screen", () => {
    const games = catalog(metas, {}, new Set(readdirSync(pub()).filter((id) => existsSync(pub(id, "index.html")))), () => () => Promise.reject(new Error("not loaded")));
    expect(games.map((g) => g.meta.id).sort()).toEqual([...IDS].sort());
    for (const { meta } of games) {
      expect(meta.frame).toBe(`/arcade-games/${meta.id}/index.html`);
      expect(existsSync(join(root, "public", meta.frame!))).toBe(true);
      expect(meta.showcase!(localStorage)!.title).toMatch(new RegExp(`^${meta.title} by \\S`));
    }
  });

  it.each(IDS)("%s ships its licence and credits every borrowed file", (id) => {
    const credits = readFileSync(join(root, "src/worlds/arcade/games", id, "CREDITS.md"), "utf8");
    expect(credits).toMatch(/\| MIT/);
    expect(readdirSync(pub(id)).some((f) => /^LICENSE/.test(f))).toBe(true);
    for (const file of files(pub(id))) if (!/LICENSE/.test(file)) expect(credits).toContain(`public/arcade-games/${id}/`);
  });

  it.each(IDS)("%s loads nothing from outside the site", (id) => {
    for (const file of files(pub(id)).filter((f) => /\.(html|css|js)$/.test(f))) {
      for (const url of loads(file)) expect(url, `${file} loads ${url}`).not.toMatch(/^(?:https?:)?\/\//);
      expect(readFileSync(file, "utf8"), file).not.toMatch(/location\.href\s*=|window\.open\(|\bfetch\(|XMLHttpRequest|navigator\.serviceWorker/);
    }
  });

  it("stays inside the frame budget", () => {
    for (const id of [...IDS, "crisp-base", "cabinet-kit"]) {
      const total = files(pub(id)).reduce((n, f) => n + statSync(f).size, 0);
      expect(total, id).toBeLessThan(8 * 1024 * 1024);
    }
  });
});
