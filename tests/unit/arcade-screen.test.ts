// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { ASPECT, apply, cssMatrix, quadMatrix, screenSize, type Quad } from "../../src/worlds/arcade/room/screen";
import { frameUrl } from "../../src/worlds/arcade/room/frame";
import { TITLE_MAX, catalog } from "../../src/worlds/arcade/catalog";
import { recordBest, storedBest } from "../../src/worlds/arcade/scores";
import type { ArcadeMeta, ArcadeMount } from "../../src/worlds/arcade/types";

const near = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

describe("cabinet screen projection", () => {
  it("maps the element's corners onto any quad", () => {
    const quads: Quad[] = [
      [[0, 0], [400, 0], [400, 300], [0, 300]],
      [[120, 40], [520, 40], [520, 340], [120, 340]],
      [[100, 80], [500, 40], [520, 360], [90, 300]],
    ];
    for (const q of quads) {
      const m = quadMatrix(400, 300, q);
      near(apply(m, 0, 0), q[0]);
      near(apply(m, 400, 0), q[1]);
      near(apply(m, 400, 300), q[2]);
      near(apply(m, 0, 300), q[3]);
    }
  });

  it("is a plain translation when the quad is the element moved", () => {
    expect(cssMatrix(quadMatrix(400, 300, [[10, 20], [410, 20], [410, 320], [10, 320]]))).toBe("matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,10,20,0,1)");
  });

  it("sizes the biggest 4:3 screen that fits the view, leaving a column beside it for the header on a wide short view", () => {
    expect(screenSize({ width: 1280, height: 800 })).toEqual({ width: 1000, height: 750 });
    expect(screenSize({ width: 1920, height: 1080 })).toEqual({ width: 1440, height: 1080 });
    expect(screenSize({ width: 2560, height: 1080 })).toEqual({ width: 1440, height: 1080 });
    expect(screenSize({ width: 390, height: 844 })).toEqual({ width: 390, height: 293 });
    for (const view of [{ width: 1280, height: 800 }, { width: 2560, height: 1080 }, { width: 390, height: 844 }]) expect(screenSize(view, true)).toEqual(view);
    expect(screenSize({ width: 844, height: 390 })).toEqual({ width: 520, height: 390 });
  });
});

describe("framed games", () => {
  const meta = (id: string, extra: Partial<ArcadeMeta> = {}): ArcadeMeta => ({ id, title: id, accent: "#ffffff", legend: { goal: "Test.", keys: [{ input: ["space"], does: "go" }], touch: [] }, ...extra });
  const mount: ArcadeMount = () => () => {};
  const load = () => Promise.resolve(mount);

  it("loads a frame game without a game.ts", () => {
    const framed = (src: string) => () => Promise.resolve<ArcadeMount>(() => () => void src);
    const games = catalog({ "./games/orbit/meta.ts": meta("orbit", { frame: "/arcade-games/orbit/index.html" }) }, {}, new Set(["orbit"]), framed);
    expect(games).toHaveLength(1);
  });

  it("leaves out an optional frame game until its build folder exists, and refuses a missing required one", () => {
    const metas = { "./games/unity/meta.ts": meta("unity", { frame: "/arcade-games/unity/index.html", optional: true }) };
    expect(catalog(metas, {}, new Set())).toHaveLength(0);
    expect(catalog(metas, {}, new Set(["unity"]))).toHaveLength(1);
    expect(() => catalog({ "./games/a/meta.ts": meta("a", { frame: "/arcade-games/a/index.html" }) }, {})).toThrow(/no public\/arcade-games\/a/);
  });

  it("refuses a frame outside its own folder, a frame with a game.ts, odd ids and long titles", () => {
    expect(() => catalog({ "./games/a/meta.ts": meta("a", { frame: "/arcade-games/b/index.html" }) }, {})).toThrow(/must live under/);
    expect(() => catalog({ "./games/live/meta.ts": meta("live", { frame: "https://example.com/" }) }, {})).toThrow(/must live under/);
    expect(() => catalog({ "./games/a/meta.ts": meta("a", { frame: "/arcade-games/a/index.html" }) }, { "./games/a/game.ts": load }, new Set(["a"]))).toThrow(/both/);
    expect(() => catalog({ "./games/A_b/meta.ts": meta("A_b") }, { "./games/A_b/game.ts": load })).toThrow(/lowercase/);
    expect(catalog({ "./games/a/meta.ts": { ...meta("a"), title: "x".repeat(TITLE_MAX) } }, { "./games/a/game.ts": load })).toHaveLength(1);
    expect(() => catalog({ "./games/a/meta.ts": { ...meta("a"), title: "x".repeat(TITLE_MAX + 1) } }, { "./games/a/game.ts": load })).toThrow(/title/);
  });

  it("passes motion, touch and the record to the frame in its query", () => {
    expect(frameUrl("/arcade-games/a/index.html", { reducedMotion: true, touch: false, best: 12 })).toBe("/arcade-games/a/index.html?reduced=1&touch=0&best=12");
    expect(frameUrl("/arcade-games/a/index.html", { reducedMotion: false, touch: true, best: null })).toBe("/arcade-games/a/index.html?reduced=0&touch=1");
  });
});

describe("score order", () => {
  it("keeps the lowest for a game where less is better", () => {
    localStorage.clear();
    expect(recordBest(localStorage, "dash", 12.5, 1, "low")).toBe(true);
    expect(recordBest(localStorage, "dash", 14, 2, "low")).toBe(false);
    expect(recordBest(localStorage, "dash", 9, 3, "low")).toBe(true);
    expect(storedBest(localStorage, "dash")).toBe(9);
    expect(recordBest(localStorage, "dash", Number.NaN, 4, "low")).toBe(false);
  });
});

describe("legend keycaps", () => {
  it("draws arrows and WASD as four caps and names the rest", async () => {
    const { caps } = await import("../../src/worlds/arcade/Legend");
    expect(caps("arrows")).toEqual(["←", "↑", "↓", "→"]);
    expect(caps("wasd")).toEqual(["W", "A", "S", "D"]);
    expect(caps("left-right")).toEqual(["←", "→"]);
    expect(caps("ad")).toEqual(["A", "D"]);
    expect(caps("x")).toEqual(["X"]);
    expect(caps("key:d")).toEqual(["D"]);
    expect(caps("right-click")).toEqual(["Right click"]);
    expect(caps("button:Mine")).toEqual(["Mine"]);
  });
});
