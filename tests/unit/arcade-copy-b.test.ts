import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalog, TITLE_MAX } from "../../src/worlds/arcade/catalog";
import type { ArcadeMeta } from "../../src/worlds/arcade/types";

const IDS = ["minesweeper", "snake"];
const root = resolve(__dirname, "../..");
const pub = (path: string) => resolve(root, "public", path.replace(/^\//, ""));
const metas = Object.fromEntries(
  await Promise.all(IDS.map(async (id) => [`./games/${id}/meta.ts`, (await import(`../../src/worlds/arcade/games/${id}/meta.ts`)).default as ArcadeMeta])),
);

const run = (file: string, dataset: Record<string, string> = {}) => {
  Object.defineProperty(document, "currentScript", { value: { dataset }, configurable: true });
  new Function(readFileSync(pub(`arcade-games/copy-kit/${file}`), "utf8"))();
};

describe("copied frame games", () => {
  it("are all accepted by the catalog as frame games with real names", () => {
    const games = catalog(metas, {}, new Set(IDS), () => () => Promise.reject(new Error("not loaded")));
    expect(games.map((g) => g.meta.id).sort()).toEqual([...IDS].sort());
    for (const { meta } of games) {
      expect(meta.frame).toBe(`/arcade-games/${meta.id}/index.html`);
      expect(meta.title.length).toBeLessThanOrEqual(TITLE_MAX);
      expect(meta.showcase!(localStorage)!.title).toMatch(new RegExp(`^${meta.title} by Tejas Wavde$`));
    }
  });

  it("load every script, style and font from inside the site", () => {
    for (const id of IDS) {
      const page = pub(`arcade-games/${id}/index.html`);
      const html = readFileSync(page, "utf8");
      const loaded = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)]
        .filter((m) => !/rel="(?:canonical|icon|apple-touch-icon)"/.test(m[0]))
        .map((m) => m[1]);
      expect(loaded.length, id).toBeGreaterThan(0);
      for (const url of loaded) {
        expect(url, `${id} loads ${url}`).not.toMatch(/^(?:[a-z]+:)?\/\//i);
        expect(existsSync(resolve(page, "..", url.split("?")[0])), `${id} loads ${url}`).toBe(true);
      }
    }
  });

  it("ship each borrowed project's licence beside it", () => {
    for (const path of ["wavde-games/LICENSE", "wavde-games/fonts/OFL.txt"]) {
      expect(existsSync(pub(`arcade-games/${path}`)), path).toBe(true);
    }
    for (const id of IDS) expect(readFileSync(resolve(root, `src/worlds/arcade/games/${id}/CREDITS.md`), "utf8")).toMatch(/\| Files \| Source \| Licence \|/);
  });
});

describe("copy kit bridge", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts exit on Escape and rounds scores to hundredths", () => {
    const post = vi.spyOn(window, "postMessage").mockImplementation(() => undefined);
    run("bridge.js");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    (window as unknown as { arcadeScore: (n: number) => void }).arcadeScore(41.2367);
    expect(post.mock.calls).toEqual([
      [{ arcade: "exit" }, location.origin],
      [{ arcade: "score", score: 41.24 }, location.origin],
    ]);
  });
});
