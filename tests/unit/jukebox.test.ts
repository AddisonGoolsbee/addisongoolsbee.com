// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeContext, installFakeAudio } from "../support/fakeAudio";

vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: () => {} }));
vi.mock("../../src/secrets/look", () => ({ showMoves: () => {} }));

installFakeAudio();
const { pocket } = await import("../../src/pocket");
const { setMuted } = await import("../../src/engine/audio/context");
const jukebox = await import("../../src/features/jukebox/songs");
const { HIGH_FIVES_STORE, JUKEBOX_AT, countHighFive, jukeboxUnlocked, readHighFives, stepId } = await import("../../src/secrets/spots/highfives");
const tracks = await import("../../src/features/jukebox/tracks");
const starters = await import("../../src/features/jukebox/starters");
const { SONGS: PULSEGRID } = await import("../../src/vendor/pulsegrid/songs");
const { playNotes } = await import("../../src/features/jukebox/notes");
const { nowPlaying, playSong, stopSong } = await import("../../src/features/jukebox/player");
const { RECORDINGS } = await import("../../src/features/jukebox/recordings");

const STARTERS = jukebox.SONGS.filter((s) => s.start).map((s) => s.id);
const ids = () => jukebox.songs().map((s) => s.id);

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));

describe("jukebox songs", () => {
  beforeEach(() => {
    localStorage.clear();
    pocket.reload(null);
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    setMuted(false);
  });

  it("starts a new visitor on three songs, the plant's own song and a recording among them, and nothing new", () => {
    expect(ids()).toEqual(STARTERS);
    expect(STARTERS).toEqual(["comet-hop", "the-plant", "clair-de-lune"]);
    expect(jukebox.song("the-plant").title).toBe("Plant Song");
    expect(jukebox.fresh()).toEqual([]);
  });

  it("hides every other first-day song behind its own find", () => {
    const hidden = ["nocturne-op9-2", "gymnopedie-1", "prelude-in-c", "raindrop-prelude", "low-orbit", "night-shift", "out-of-phase", "two-satellites", "tin-parade"].filter((id) => !STARTERS.includes(id));
    const finds = hidden.map((id) => jukebox.song(id).find);
    expect(finds).toEqual(["home-collapse", "moon-over-the-horizon", "token", "garden-roof", "moon-orbit-tag", "home-backstage", "projects-outside", "satellite", "party:encore"]);
    expect(new Set(finds).size).toBe(finds.length);
    pocket.unlock("satellite");
    expect(ids()).toEqual([...STARTERS, "two-satellites"]);
    expect(jukebox.fresh()).toEqual(["two-satellites"]);
  });

  it("holds four prizes back for secrets to come: no new visitor gets one, nothing hands one out, and anyone who had one keeps it", () => {
    const prizes = jukebox.SONGS.filter((s) => s.prize);
    expect(prizes.map((s) => s.id)).toEqual(["five-moons", "saucer-lounge", "soft-landing", "moonlight-sonata"]);
    for (const s of prizes) expect([s.start, s.find]).toEqual([undefined, undefined]);
    expect(ids().filter((id) => jukebox.song(id).prize)).toEqual([]);
    expect(() => jukebox.addSong("five-moons")).toThrow(/five-moons is a prize/);
    expect(ids()).toEqual(STARTERS);
    const had = ["comet-hop", "five-moons", "saucer-lounge", "soft-landing", "the-plant", "clair-de-lune", "moonlight-sonata"];
    expect(jukebox.parseJukebox(JSON.stringify({ v: 2, songs: had, fresh: ["five-moons"] }))).toEqual({ songs: had, fresh: ["five-moons"] });
  });

  it("gives Sprout and Hothouse together for Green Thumb", () => {
    pocket.unlock("green-thumb");
    expect(ids()).toEqual([...STARTERS, "sprout", "hothouse"]);
    expect(jukebox.fresh()).toEqual(["sprout", "hothouse"]);
  });

  it("keeps every song a returning visitor already had", () => {
    const first = ["low-orbit", "comet-hop", "night-shift", "five-moons", "saucer-lounge", "out-of-phase", "soft-landing", "two-satellites", "tin-parade", ...RECORDINGS.filter((r) => r.id !== "clair-de-lune").map((r) => r.id)];
    expect(first).toHaveLength(14);
    expect(jukebox.parseJukebox(JSON.stringify({ v: 1, songs: [...first, "gnome"], fresh: [] }))).toEqual({ songs: [...first, "gnome", "the-plant", "clair-de-lune"], fresh: [] });
    expect(jukebox.parseJukebox(JSON.stringify({ v: 1, songs: ["gnome"], fresh: ["gnome"] }))).toEqual({ songs: [...first, "gnome", "the-plant", "clair-de-lune"], fresh: ["gnome"] });
    expect(jukebox.parseJukebox(null, true)).toEqual({ songs: [...first, "the-plant", "clair-de-lune"], fresh: [] });
    expect(jukebox.parseJukebox(JSON.stringify({ v: 2, songs: ["tape"], fresh: [] }), true)).toEqual({ songs: ["tape", ...STARTERS], fresh: [] });
    expect(jukebox.parseJukebox(JSON.stringify({ v: 2, songs: [...first, "gnome"], fresh: [] }))).toEqual({ songs: [...first, "gnome", "the-plant", "clair-de-lune"], fresh: [] });
    expect(jukebox.parseJukebox(null)).toEqual({ songs: STARTERS, fresh: [] });
  });

  it("adds a song the first time it is heard, once, marks it new and remembers it", () => {
    const before = jukebox.lastAdded()?.n ?? 0;
    expect(jukebox.heard("gnome")).toBe(true);
    expect(jukebox.heard("gnome")).toBe(false);
    expect(ids()).toEqual([...STARTERS, "gnome"]);
    expect(jukebox.fresh()).toEqual(["gnome"]);
    expect(jukebox.lastAdded()).toEqual({ id: "gnome", n: before + 1 });
    expect(jukebox.parseJukebox(localStorage.getItem(jukebox.JUKEBOX_STORE))).toEqual({ songs: [...STARTERS, "gnome"], fresh: ["gnome"] });
    jukebox.seenSongs();
    expect(jukebox.fresh()).toEqual([]);
    expect(ids()).toContain("gnome");
  });

  it("does not count a song played while the sound is off", () => {
    setMuted(true);
    expect(jukebox.heard("party")).toBe(false);
    expect(ids()).not.toContain("party");
    setMuted(false);
    expect(jukebox.heard("party")).toBe(true);
  });

  it("names an unknown song loudly", () => {
    expect(() => jukebox.heard("nope")).toThrow(/No song nope/);
  });

  it("shrugs off a broken or foreign store and keeps the starters", () => {
    expect(jukebox.parseJukebox("{oops")).toEqual({ songs: STARTERS, fresh: [] });
    expect(jukebox.parseJukebox(JSON.stringify({ v: 2, songs: ["tape", "nope", 4], fresh: ["tape", "henge"] }))).toEqual({ songs: ["tape", ...STARTERS], fresh: ["tape"] });
    expect(jukebox.parseJukebox(JSON.stringify({ v: 3, songs: ["tape"], fresh: [] }))).toEqual({ songs: STARTERS, fresh: [] });
  });

  it("gets both songs from the old jukebox secret when it is found, even with the sound off", () => {
    setMuted(true);
    pocket.unlock("jukebox");
    expect(ids()).toEqual([...STARTERS, "moon-tune", "look-closer"]);
  });

  it("knows every song any place plays", () => {
    const called = files("src")
      .filter((f) => /\.tsx?$/.test(f) && !f.includes("previousVersions"))
      .flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\bheard\("([^"]+)"\)/g)].map((m) => m[1]));
    expect(new Set(called)).toEqual(new Set(["gnome", "party", "henge", "tape"]));
    for (const id of [...called, ...PULSEGRID.map((s) => s.id)]) expect(() => jukebox.song(id)).not.toThrow();
  });

  it("opens on the ladder's hundred rung", () => {
    localStorage.setItem(HIGH_FIVES_STORE, "99");
    localStorage.setItem("high-fives-seal", (100 * 7919).toString(36));
    readHighFives();
    expect(jukeboxUnlocked()).toBe(false);
    countHighFive(1e6);
    expect(pocket.found(stepId(JUKEBOX_AT))).toBe(true);
    expect(jukeboxUnlocked()).toBe(true);
  });
});

describe("jukebox tracks", () => {
  const originals = { lowOrbit: starters.lowOrbitNotes, cometHop: starters.cometHopNotes, nightShift: tracks.nightShiftNotes };

  it.each(Object.entries(originals))("%s is a real song of 30 to 70 seconds with sane notes", (_, notes) => {
    const all = notes();
    const end = Math.max(...all.map((n) => n.t + n.dur));
    expect(end).toBeGreaterThan(30);
    expect(end).toBeLessThan(70);
    expect(all.length).toBeGreaterThan(200);
    for (const n of all) {
      expect(n.freq).toBeGreaterThan(20);
      expect(n.gain).toBeGreaterThan(0);
      expect(n.gain).toBeLessThan(0.2);
      expect(n.t).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(all.filter((n) => n.type !== "noise").map((n) => Math.round(n.freq))).size).toBeGreaterThan(12);
  });

  it("plays one full cycle of the party band", () => {
    const all = tracks.partyNotes();
    expect(Math.max(...all.map((n) => n.t))).toBeGreaterThan(90);
    expect(new Set(all.map((n) => n.type))).toEqual(new Set(["triangle", "noise", "sine", "sawtooth", "square"]));
  });

  it("schedules notes a little ahead instead of all at once", () => {
    vi.useFakeTimers();
    const ctx = new FakeContext();
    const out = ctx.createGain();
    const p = playNotes(out as unknown as AudioNode, starters.lowOrbitNotes());
    const early = ctx.nodes;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(40);
    ctx.currentTime = 10;
    vi.advanceTimersByTime(100);
    expect(ctx.nodes).toBeGreaterThan(early);
    expect(p.left()).toBeGreaterThan(30);
    p.stop();
    const stopped = ctx.nodes;
    ctx.currentTime = 20;
    vi.advanceTimersByTime(500);
    expect(ctx.nodes).toBe(stopped);
    vi.useRealTimers();
  });
});

describe("jukebox player", () => {
  it("plays one song at a time on the site's sound and stops it", async () => {
    await playSong("night-shift");
    expect(nowPlaying()).toBe("night-shift");
    await playSong("tape");
    expect(nowPlaying()).toBe("tape");
    stopSong();
    expect(nowPlaying()).toBe(null);
  });

  it("plays a song through its trim and an untrimmed song at full gain", async () => {
    const gains: Record<string, number> = {};
    for (const id of ["henge", "comet-hop"]) {
      const load = vi.spyOn(jukebox.song(id), "load").mockResolvedValue(async (out) => {
        gains[id] = out.gain.value;
        return { left: () => 1, stop: () => {} };
      });
      await playSong(id);
      load.mockRestore();
    }
    stopSong();
    const db = jukebox.song("henge").db!;
    expect(db).toBeLessThan(0);
    expect(gains.henge).toBeCloseTo(10 ** (db / 20), 6);
    expect(jukebox.song("comet-hop").db).toBeUndefined();
    expect(gains["comet-hop"]).toBe(1);
  });
});
