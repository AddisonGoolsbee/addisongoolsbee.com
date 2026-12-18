// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeAudio } from "../support/fakeAudio";

vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: () => {} }));
vi.mock("../../src/secrets/look", () => ({ showMoves: () => {} }));

installFakeAudio();

const FIRST = 14;
const NOW = 3;
const load = async () => {
  vi.resetModules();
  return import("../../src/features/jukebox/songs");
};
const saved = () => JSON.parse(localStorage.getItem("jukebox")!) as { v: number; songs: string[] };
const hadJukebox = () => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100"], held: null }));

describe("jukebox on first load", () => {
  beforeEach(() => localStorage.clear());

  it("pins a new visitor to the three starters, even after the jukebox arrives", async () => {
    const first = await load();
    expect(first.songs()).toHaveLength(NOW);
    expect(saved()).toMatchObject({ v: 2, songs: first.songs().map((s) => s.id) });
    hadJukebox();
    expect((await load()).songs()).toHaveLength(NOW);
  });

  it("gives a visitor who already had the jukebox every song it used to start with", async () => {
    hadJukebox();
    const songs = (await load()).songs().map((s) => s.id);
    expect(songs).toHaveLength(FIRST + 2);
    expect(songs).toContain("raindrop-prelude");
    expect(songs.at(-1)).toBe("clair-de-lune");
    expect(saved()).toMatchObject({ v: 2, songs });
    expect((await load()).songs().map((s) => s.id)).toEqual(songs);
  });

  it("keeps an old saved jukebox whole", async () => {
    localStorage.setItem("jukebox", JSON.stringify({ v: 1, songs: ["tin-parade", "tape"], fresh: [] }));
    const songs = (await load()).songs().map((s) => s.id);
    expect(songs).toHaveLength(FIRST + 3);
    expect(songs).toContain("tape");
    expect(songs.at(-1)).toBe("clair-de-lune");
    expect(saved().v).toBe(2);
  });
});

it("reads the same rung the jukebox opens on", async () => {
  const { JUKEBOX_AT, stepId } = await import("../../src/secrets/spots/highfives");
  expect(stepId(JUKEBOX_AT)).toBe("high-five-100");
});

it("adds and keeps Quiet Piece and Henge Chime earned after an old saved jukebox moves over", async () => {
  localStorage.clear();
  hadJukebox();
  localStorage.setItem("jukebox", JSON.stringify({ v: 1, songs: ["low-orbit", "comet-hop", "gnome"], fresh: [] }));
  const before = await load();
  const had = before.songs().map((s) => s.id);
  expect(had).toHaveLength(FIRST + 3);
  expect(had).toContain("the-plant");
  expect(had).not.toContain("quiet-piece");
  expect(had).not.toContain("henge");
  const { pocket } = await import("../../src/pocket");
  pocket.give("neighbor-thank-you-note");
  expect(before.heard("henge")).toBe(true);
  const after = before.songs().map((s) => s.id);
  expect(after).toEqual([...had, "quiet-piece", "henge"]);
  expect(before.fresh()).toEqual(["quiet-piece", "henge"]);
  expect(saved()).toMatchObject({ v: 2, songs: after });
  const reloaded = await load();
  expect(reloaded.songs().map((s) => s.id)).toEqual(after);
  expect(reloaded.fresh()).toEqual(["quiet-piece", "henge"]);
});
