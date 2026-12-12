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

  it("sizes a 4:3 screen that leaves the room in view on desktop and fills a phone's width or a short screen's height", () => {
    for (const view of [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
      const s = screenSize(view);
      expect(Math.abs(s.width / s.height - ASPECT)).toBeLessThan(0.01);
      expect(s.width).toBeLessThan(view.width);
      expect(s.height).toBeLessThan(view.height);
    }
    expect(screenSize({ width: 390, height: 844 }).width).toBeGreaterThan(360);
    expect(screenSize({ width: 1920, height: 1080 }).height / 1080).toBeLessThan(0.6);
    expect(screenSize({ width: 844, height: 390 }).height / 390).toBeGreaterThan(0.9);
  });
});

describe("framed games", () => {
  const meta = (id: string, extra: Partial<ArcadeMeta> = {}): ArcadeMeta => ({ id, title: id, accent: "#ffffff", ...extra });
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

  it("allows an https frame for a game hosted elsewhere", () => {
    expect(catalog({ "./games/live/meta.ts": meta("live", { frame: "https://example.com/" }) }, {})).toHaveLength(1);
    expect(() => catalog({ "./games/live/meta.ts": meta("live", { frame: "https://example.com/", optional: true }) }, {})).toThrow(/optional/);
  });

  it("refuses a frame outside its own folder, a frame with a game.ts, odd ids and long titles", () => {
    expect(() => catalog({ "./games/a/meta.ts": meta("a", { frame: "/arcade-games/b/index.html" }) }, {})).toThrow(/must live under/);
    expect(() => catalog({ "./games/a/meta.ts": meta("a", { frame: "/arcade-games/a/index.html" }) }, { "./games/a/game.ts": load }, new Set(["a"]))).toThrow(/both/);
    expect(() => catalog({ "./games/A_b/meta.ts": meta("A_b") }, { "./games/A_b/game.ts": load })).toThrow(/lowercase/);
    expect(catalog({ "./games/a/meta.ts": { ...meta("a"), title: "x".repeat(TITLE_MAX) } }, { "./games/a/game.ts": load })).toHaveLength(1);
    expect(() => catalog({ "./games/a/meta.ts": { ...meta("a"), title: "x".repeat(TITLE_MAX + 1) } }, { "./games/a/game.ts": load })).toThrow(/title/);
  });

  it("passes motion, touch and the record to the frame in its query", () => {
    expect(frameUrl("/arcade-games/a/index.html", { reducedMotion: true, touch: false, best: 12 })).toBe("/arcade-games/a/index.html?reduced=1&touch=0&best=12");
    expect(frameUrl("/arcade-games/a/index.html", { reducedMotion: false, touch: true, best: null })).toBe("/arcade-games/a/index.html?reduced=0&touch=1");
    expect(frameUrl("https://example.com/play", { reducedMotion: false, touch: false, best: null })).toBe("https://example.com/play?reduced=0&touch=0");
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
