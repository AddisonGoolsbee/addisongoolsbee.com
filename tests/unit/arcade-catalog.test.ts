import { beforeEach, describe, expect, it } from "vitest";
import { catalog } from "../../src/worlds/arcade/catalog";
import { bestKey, clearBests, formatDate, formatRecord, readBest, recordBest, storedBest, storedBestDate } from "../../src/worlds/arcade/scores";
import { flickStation, gameStation, homeStation, layout, nearestStation, rubberBand, stationAngle, SPACING } from "../../src/worlds/arcade/room/stations";
import { settled, stepSpring } from "../../src/worlds/arcade/room/spring";
import type { ArcadeMeta, ArcadeMount } from "../../src/worlds/arcade/types";

const meta = (id: string, title = id): ArcadeMeta => ({ id, title, tagline: "", controls: "", accent: "#fff" });
const mount: ArcadeMount = () => () => {};
const load = () => Promise.resolve(mount);

describe("arcade catalog", () => {
  it("pairs every meta with its game by folder and orders by title", () => {
    const games = catalog(
      { "./games/b/meta.ts": meta("b", "Zebra"), "./games/a/meta.ts": meta("a", "Apple") },
      { "./games/a/game.ts": load, "./games/b/game.ts": load },
    );
    expect(games.map((g) => g.meta.id)).toEqual(["a", "b"]);
    expect(games[0].load).toBe(load);
  });

  it("works for any number of games", () => {
    for (const n of [0, 1, 3, 6]) {
      const ids = Array.from({ length: n }, (_, i) => `g${i}`);
      const games = catalog(
        Object.fromEntries(ids.map((id) => [`./games/${id}/meta.ts`, meta(id)])),
        Object.fromEntries(ids.map((id) => [`./games/${id}/game.ts`, load])),
      );
      expect(games).toHaveLength(n);
    }
  });

  it("refuses a meta whose id does not match its folder", () => {
    expect(() => catalog({ "./games/a/meta.ts": meta("b") }, { "./games/a/game.ts": load })).toThrow(/declares id "b"/);
  });

  it("refuses a meta without a game module", () => {
    expect(() => catalog({ "./games/a/meta.ts": meta("a") }, {})).toThrow(/no game.ts/);
  });
});

describe("best scores", () => {
  beforeEach(() => localStorage.clear());

  it("reads zero before any score", () => {
    expect(readBest(localStorage, "juggle")).toBe(0);
  });

  it("stores only improvements under arcade:<id>:best", () => {
    expect(bestKey("juggle")).toBe("arcade:juggle:best");
    expect(recordBest(localStorage, "juggle", 40)).toBe(true);
    expect(recordBest(localStorage, "juggle", 12)).toBe(false);
    expect(recordBest(localStorage, "juggle", 40)).toBe(false);
    expect(localStorage.getItem("arcade:juggle:best")).toBe("40");
    expect(recordBest(localStorage, "juggle", 41)).toBe(true);
    expect(readBest(localStorage, "juggle")).toBe(41);
    expect(readBest(localStorage, "jugs")).toBe(0);
  });

  it("keeps a played zero apart from a cabinet never played", () => {
    expect(storedBest(localStorage, "juggle")).toBeNull();
    expect(recordBest(localStorage, "juggle", 0)).toBe(true);
    expect(storedBest(localStorage, "juggle")).toBe(0);
    expect(recordBest(localStorage, "juggle", 0)).toBe(false);
    expect(readBest(localStorage, "juggle")).toBe(0);
  });

  it("formats a record with its unit", () => {
    expect(formatRecord(1631, "points")).toBe("1,631 points");
    expect(formatRecord(61, "g")).toBe("61 g");
    expect(formatRecord(7, undefined)).toBe("7");
  });

  it("stamps the date of a new best and formats it", () => {
    const when = Date.parse("2026-03-04T12:00:00Z");
    expect(recordBest(localStorage, "juggle", 40, when)).toBe(true);
    expect(storedBestDate(localStorage, "juggle")!.getTime()).toBe(when);
    expect(recordBest(localStorage, "juggle", 20, when + 1000)).toBe(false);
    expect(storedBestDate(localStorage, "juggle")!.getTime()).toBe(when);
    expect(formatDate(new Date(when))).toMatch(/2026/);
  });

  it("clears every best and its date", () => {
    recordBest(localStorage, "juggle", 40);
    recordBest(localStorage, "jugs", 10);
    clearBests(localStorage, ["juggle", "jugs"]);
    expect(storedBest(localStorage, "juggle")).toBeNull();
    expect(storedBestDate(localStorage, "jugs")).toBeNull();
  });
});

describe("room stations", () => {
  const games = catalog(
    { "./games/a/meta.ts": meta("a"), "./games/b/meta.ts": meta("b"), "./games/c/meta.ts": meta("c") },
    { "./games/a/game.ts": load, "./games/b/game.ts": load, "./games/c/game.ts": load },
  );
  const stations = layout(games);

  it("puts the door home first, the cabinets in the middle and the score board last", () => {
    expect(stations.map((s) => s.kind)).toEqual(["door", "game", "game", "game", "board"]);
    expect(homeStation(stations)).toBe(2);
    expect(homeStation(layout(games.slice(0, 1)))).toBe(1);
    expect(homeStation(layout(games.slice(0, 2)))).toBe(1);
    expect(homeStation(layout([]))).toBe(-1);
    expect(gameStation(stations, "c")).toBe(3);
    expect(gameStation(stations, "nope")).toBe(-1);
  });

  it("centres the arc of stations on the view", () => {
    expect(stationAngle(2, 5)).toBe(0);
    expect(stationAngle(0, 5)).toBeCloseTo(-2 * SPACING, 9);
    expect(stationAngle(0, 5)).toBe(-stationAngle(4, 5));
  });

  it("snaps to the nearest station and follows a flick", () => {
    expect(nearestStation(0.1, 5)).toBe(2);
    expect(nearestStation(SPACING * 0.6, 5)).toBe(3);
    expect(nearestStation(99, 5)).toBe(4);
    expect(nearestStation(-99, 5)).toBe(0);
    expect(flickStation(0, 3, 5)).toBe(3);
    expect(flickStation(0, -3, 5)).toBe(1);
  });

  it("resists dragging past the ends", () => {
    const edge = stationAngle(4, 5) + SPACING * 0.15;
    expect(rubberBand(0.3, 5)).toBe(0.3);
    expect(rubberBand(edge + 1, 5)).toBeLessThan(edge + 0.5);
    expect(rubberBand(-(edge + 1), 5)).toBeCloseTo(-rubberBand(edge + 1, 5), 9);
  });
});

describe("spring", () => {
  it("overshoots a little and settles on its target", () => {
    const s = { x: 0, v: 0 };
    let peak = 0;
    for (let i = 0; i < 120; i++) {
      stepSpring(s, 1, 120, 12, 1 / 60);
      peak = Math.max(peak, s.x);
    }
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.2);
    expect(settled(s, 1)).toBe(true);
  });
});
