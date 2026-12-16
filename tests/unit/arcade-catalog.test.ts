// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { catalog } from "../../src/worlds/arcade/catalog";
import { bestKey, clearBests, formatDate, formatRecord, readBest, recordBest, storedBest, storedBestDate } from "../../src/worlds/arcade/scores";
import { gameStation, homeStation, layout, spotsFor, stationAngle, SPACING } from "../../src/worlds/arcade/room/stations";
import { PLACE, SPARE, SPOTS } from "../../src/worlds/arcade/room/layout";
import { Quaternion, Vector3 } from "three";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { stepSpring } from "../../src/worlds/arcade/room/spring";
import type { ArcadeMeta, ArcadeMount } from "../../src/worlds/arcade/types";

const meta = (id: string, title = id): ArcadeMeta => ({ id, title, accent: "#ffffff", legend: { goal: "Test.", keys: [{ input: ["space"], does: "go" }], touch: [] } });
const mount: ArcadeMount = () => () => {};
const load = () => Promise.resolve(mount);

describe("arcade catalog", () => {
  it("refuses a game without a legend, a long goal or too many rows", () => {
    const one = (m: ArcadeMeta) => () => catalog({ "./games/a/meta.ts": m }, { "./games/a/game.ts": load });
    const base = meta("a");
    expect(one(base)).not.toThrow();
    expect(one({ ...base, legend: undefined as never })).toThrow(/no legend/);
    expect(one({ ...base, legend: { ...base.legend, goal: "x".repeat(81) } })).toThrow(/goal/);
    expect(one({ ...base, legend: { ...base.legend, keys: [] } })).toThrow(/rows/);
    expect(one({ ...base, legend: { ...base.legend, keys: Array(7).fill(base.legend.keys[0]) } })).toThrow(/rows/);
  });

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

  it("has a captured attract strip for every game folder, so each cabinet screen shows its own game", () => {
    const meta = (id: string) => `src/worlds/arcade/games/${id}/meta.ts`;
    const inRoom = (id: string) => existsSync(meta(id)) && (!/optional: true/.test(readFileSync(meta(id), "utf8")) || existsSync(`public/arcade-games/${id}/index.html`));
    const ids = readdirSync("src/worlds/arcade/games").filter(inRoom);
    expect(ids.filter((id) => !existsSync(`public/arcade-attract/${id}.webp`))).toEqual([]);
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
    expect(readBest(localStorage, "snake")).toBe(0);
  });

  it("stores only improvements under arcade:<id>:best", () => {
    expect(bestKey("snake")).toBe("arcade:snake:best");
    expect(recordBest(localStorage, "snake", 40)).toBe(true);
    expect(recordBest(localStorage, "snake", 12)).toBe(false);
    expect(recordBest(localStorage, "snake", 40)).toBe(false);
    expect(localStorage.getItem("arcade:snake:best")).toBe("40");
    expect(recordBest(localStorage, "snake", 41)).toBe(true);
    expect(readBest(localStorage, "snake")).toBe(41);
    expect(readBest(localStorage, "jugs")).toBe(0);
  });

  it("keeps a played zero apart from a cabinet never played", () => {
    expect(storedBest(localStorage, "snake")).toBeNull();
    expect(recordBest(localStorage, "snake", 0)).toBe(true);
    expect(storedBest(localStorage, "snake")).toBe(0);
    expect(recordBest(localStorage, "snake", 0)).toBe(false);
    expect(readBest(localStorage, "snake")).toBe(0);
  });

  it("formats a record with its unit", () => {
    expect(formatRecord(1631, "points")).toBe("1,631 points");
    expect(formatRecord(61, "g")).toBe("61 g");
    expect(formatRecord(7, undefined)).toBe("7");
    expect(formatRecord(1, "points")).toBe("1 point");
  });

  it("stamps the date of a new best and formats it", () => {
    const when = Date.parse("2026-03-04T12:00:00Z");
    expect(recordBest(localStorage, "snake", 40, when)).toBe(true);
    expect(storedBestDate(localStorage, "snake")!.getTime()).toBe(when);
    expect(recordBest(localStorage, "snake", 20, when + 1000)).toBe(false);
    expect(storedBestDate(localStorage, "snake")!.getTime()).toBe(when);
    expect(formatDate(new Date(when))).toMatch(/2026/);
  });

  it("clears every best and its date", () => {
    recordBest(localStorage, "snake", 40);
    recordBest(localStorage, "jugs", 10);
    clearBests(localStorage, ["snake", "jugs"]);
    expect(storedBest(localStorage, "snake")).toBeNull();
    expect(storedBestDate(localStorage, "jugs")).toBeNull();
  });
});

describe("room stations", () => {
  const many = (n: number) =>
    catalog(
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`./games/g${i}/meta.ts`, meta(`g${i}`, `G ${String(i).padStart(2, "0")}`)])),
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`./games/g${i}/game.ts`, load])),
    );
  const games = catalog(
    { "./games/a/meta.ts": meta("a"), "./games/b/meta.ts": meta("b"), "./games/c/meta.ts": meta("c") },
    { "./games/a/game.ts": load, "./games/b/game.ts": load, "./games/c/game.ts": load },
  );
  const stations = layout(games);

  it("puts the door first, three cabinets on the rotunda arc and the score board after them", () => {
    expect(stations.map((s) => s.kind)).toEqual(["door", "game", "game", "game", "board"]);
    expect(stations.map((s) => s.place.arc)).toEqual([0, 1, 2, 3, 4]);
    expect(homeStation(stations)).toBe(2);
    expect(homeStation(layout(games.slice(0, 1)))).toBe(1);
    expect(homeStation(layout([]))).toBe(-1);
    expect(gameStation(stations, "c")).toBe(3);
    expect(gameStation(stations, "nope")).toBe(-1);
  });

  it("keeps the arc fixed however many games there are, so the door never moves", () => {
    for (const n of [0, 3, 6, 9]) {
      const s = layout(many(n));
      expect(s[0].place.at).toEqual(stations[0].place.at);
      expect(s.find((x) => x.kind === "board")!.place.at).toEqual(stations[4].place.at);
    }
  });

  it("puts each known game in its own named spot, front row first, most of the rest hidden off the gallery", () => {
    const residents = ["forage", "jugs"];
    const ids = [...residents, "backbeat", ...Object.keys(PLACE)];
    const s = layout(catalog(Object.fromEntries(ids.map((id) => [`./games/${id}/meta.ts`, meta(id)])), Object.fromEntries(ids.map((id) => [`./games/${id}/game.ts`, load]))), (id) => residents.includes(id));
    const where = Object.fromEntries(s.flatMap((x) => (x.kind === "game" ? [[x.game.meta.id, x.place]] : [])));
    for (const id of [...residents, "backbeat"]) expect(where[id].zone, id).toBe("rotunda");
    for (const id of ["minesweeper", "snake", "caromite", "tiltglobe"]) expect(where[id].zone, id).toBe("gallery");
    expect(Object.values(where).filter((p) => p.zone === "gallery")).toHaveLength(4);
    expect(Object.values(where).filter((p) => p.zone === "planet").length).toBeGreaterThan(Object.values(where).length / 3);
    expect(where.echo.zone).toBe("cage");
    const spots = s.map((x) => x.place.at.map((v) => v.toFixed(2)).join(","));
    expect(new Set(spots).size).toBe(spots.length);
    for (const spot of [...Object.values(PLACE), ...SPARE]) expect(SPOTS[spot], spot).toBeDefined();
    for (const spot of SPARE) expect(Object.values(PLACE)).not.toContain(spot);
  });

  it("gives a game it has never heard of the next spare spot, and refuses once they run out", () => {
    expect(spotsFor(["new-one", "new-two"])).toEqual([SPOTS[SPARE[0]], SPOTS[SPARE[1]]]);
    expect(spotsFor(["snake", "new-one"])[1]).toBe(SPOTS[SPARE[0]]);
    expect(() => spotsFor(SPARE.map((_, k) => `n${k}`).concat("one-too-many"))).toThrow(/no cabinet slots left/);
  });

  it("stands every planet cabinet upright on the surface", () => {
    for (const slot of Object.values(SPOTS).filter((x) => x.zone === "planet")) {
      const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(...slot.quat!));
      expect(up.distanceTo(new Vector3(...slot.up!))).toBeLessThan(1e-6);
    }
  });

  it("centres the arc of stations on the view", () => {
    expect(stationAngle(2, 5)).toBe(0);
    expect(stationAngle(0, 5)).toBeCloseTo(-2 * SPACING, 9);
    expect(stationAngle(0, 5)).toBe(-stationAngle(4, 5));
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
    expect(Math.abs(s.x - 1)).toBeLessThan(1e-3);
  });
});
