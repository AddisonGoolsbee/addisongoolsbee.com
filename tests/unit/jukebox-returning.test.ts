import { beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeAudio } from "../support/fakeAudio";

vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: () => {} }));
vi.mock("../../src/secrets/look", () => ({ showMoves: () => {} }));

installFakeAudio();

const FIRST = 14;
const load = async () => {
  vi.resetModules();
  return import("../../src/features/jukebox/songs");
};
const saved = () => JSON.parse(localStorage.getItem("jukebox")!) as { v: number; songs: string[] };
const hadJukebox = () => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100"], held: null }));

describe("jukebox on first load", () => {
  beforeEach(() => localStorage.clear());

  it("pins a new visitor to the five starters, even after the jukebox arrives", async () => {
    const first = await load();
    expect(first.songs()).toHaveLength(5);
    expect(saved()).toMatchObject({ v: 2, songs: first.songs().map((s) => s.id) });
    hadJukebox();
    expect((await load()).songs()).toHaveLength(5);
  });

  it("gives a visitor who already had the jukebox every song it used to start with", async () => {
    hadJukebox();
    const songs = (await load()).songs().map((s) => s.id);
    expect(songs).toHaveLength(FIRST);
    expect(songs).toContain("raindrop-prelude");
    expect(saved()).toMatchObject({ v: 2, songs });
    expect((await load()).songs()).toHaveLength(FIRST);
  });

  it("keeps an old saved jukebox whole", async () => {
    localStorage.setItem("jukebox", JSON.stringify({ v: 1, songs: ["tin-parade", "tape"], fresh: [] }));
    const songs = (await load()).songs().map((s) => s.id);
    expect(songs).toHaveLength(FIRST + 1);
    expect(songs).toContain("tape");
    expect(saved().v).toBe(2);
  });
});

it("reads the same rung the jukebox opens on", async () => {
  const { JUKEBOX_AT, stepId } = await import("../../src/secrets/spots/highfives");
  expect(stepId(JUKEBOX_AT)).toBe("high-five-100");
});
