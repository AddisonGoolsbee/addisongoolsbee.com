import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalog, TITLE_MAX } from "../../src/worlds/arcade/catalog";
import type { ArcadeMeta } from "../../src/worlds/arcade/types";

const IDS = ["minesweeper", "klondike", "chess", "snake", "reversi", "net", "same-game", "fifteen", "pinball", "micro-racer"];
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
      expect(meta.showcase!(localStorage)!.title).toMatch(new RegExp(`^${meta.title} by (Tejas Wavde|Simon Tatham|Frank Force)$`));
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
    for (const path of ["wavde-games/LICENSE", "wavde-games/fonts/OFL.txt", "littlejs-arcade/LICENSE", "littlejs-arcade/COPYRIGHT.txt", "net/LICENCE", "same-game/LICENCE", "fifteen/LICENCE"]) {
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

describe("tatham status bar scores", () => {
  const setup = (end: string, score: string) => {
    document.body.innerHTML = '<div id="statusbar"></div>';
    const posted: number[] = [];
    (window as unknown as { arcadeScore: (n: number) => void }).arcadeScore = (n) => posted.push(n);
    run("tatham.js", { end, score });
    const bar = document.getElementById("statusbar")!;
    const show = async (text: string) => {
      bar.textContent = text;
      await Promise.resolve();
    };
    return { posted, show };
  };

  it("scores net by the size of the network it completed", async () => {
    const { posted, show } = setup("^COMPLETED!", "Active: \\d+/(\\d+)");
    await show("Active: 3/25");
    await show("Active: 24/25");
    await show("COMPLETED! ");
    await show("COMPLETED! ");
    expect(posted).toEqual([25]);
  });

  it("scores same game once when the board is cleared or stuck", async () => {
    const { posted, show } = setup("^(COMPLETE!|Cannot move!)", "Score: (\\d+)");
    await show("Score: 0  Selected: 4 (4)");
    await show("Score: 4");
    await show("Cannot move! Score: 9");
    await show("Score: 4");
    await show("COMPLETE! Score: 30");
    expect(posted).toEqual([9, 30]);
  });

  it("scores fifteen by its moves and ignores an auto-solve", async () => {
    const { posted, show } = setup("^COMPLETED!", "Moves: (\\d+)");
    await show("Moves: 1");
    await show("COMPLETED! Moves: 52");
    await show("Moves since auto-solve: 0");
    expect(posted).toEqual([52]);
  });
});
