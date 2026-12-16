// @vitest-environment jsdom
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/trophies", () => ({ awardTrophy: () => true }));
vi.mock("../../src/features/neighbor/PostcardView", () => ({ showPostcard: () => {} }));

Object.defineProperty(navigator, "locks", { value: { request: () => new Promise(() => {}) }, configurable: true });
window.matchMedia = ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia;

vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
afterAll(() => void vi.useRealTimers());

const { pocket } = await import("../../src/pocket");
pocket.register((await import("../../src/pocket/chain")).chain);
const { FOUND_LINE, findLine, holdMessages, message, noteFind } = await import("../../src/utils/message");
const hf = await import("../../src/secrets/spots/highfives");
const up = await import("../../src/secrets/spots/upgrades");
const juggle = await import("../../src/features/juggle/rewards");
const { screenshots } = await import("../../src/secrets/spots/screenshot");
const { shortcuts } = await import("../../src/secrets/spots/shortcuts");
const { deliver } = await import("../../src/features/neighbor");
const { onPlantSongPlayed } = await import("../../src/features/plant/greenThumb");

pocket.on("discover", ({ id }) => noteFind(id));

const GAVE_BY_NAME = new Set(["Party mode unlocked"]);
const names = new Set<string>();
pocket.on("discover", ({ id }) => names.add(pocket.item(id)!.name));

const toasts = async (act: () => void) => {
  const seen: string[] = [];
  act();
  await Promise.resolve();
  for (let t = 0; t < 12_000; t += 50) {
    const m = message();
    if (m && seen.at(-1) !== m) seen.push(m);
    vi.advanceTimersByTime(50);
  }
  for (const line of seen) expect(names.has(line) && !GAVE_BY_NAME.has(line), `"${line}" is a find's own name`).toBe(false);
  return seen;
};

const clapTo = (n: number) => {
  localStorage.setItem(hf.HIGH_FIVES_STORE, String(n - 1));
  localStorage.setItem("high-fives-seal", (n * 7919).toString(36));
  hf.readHighFives();
  vi.advanceTimersByTime(1000);
  hf.countHighFive();
};

const key = (k: string, extra: KeyboardEventInit = {}) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, ctrlKey: true, cancelable: true, ...extra }));

describe("a find never names itself", () => {
  beforeEach(() => {
    up.setAutoClapping(false);
    localStorage.clear();
    pocket.reload(null);
  });

  it("shows only the clap rung's own line", async () => {
    expect(await toasts(() => clapTo(25))).toEqual(["You got the Clappy Plant"]);
    expect(await toasts(() => clapTo(100))).toEqual(["You got the Jukebox"]);
    expect(await toasts(() => clapTo(400))).toEqual(["Party mode unlocked"]);
    expect(await toasts(() => clapTo(1600))).toEqual(["Next thing at 6,400."]);
    expect(await toasts(() => clapTo(6400))).toEqual(["You got the Auto Clapper"]);
    expect(await toasts(() => clapTo(25_600))).toEqual(["You got Clap Skins"]);
  });

  it("shows only the juggle reward's line", async () => {
    expect(await toasts(() => juggle.reward(25))).toEqual(["You got a juggling song"]);
    expect(await toasts(() => juggle.reward(1000))).toEqual(["You got the Master Juggler plaque"]);
  });

  it("shows only the line of a find that speaks before or after it unlocks", async () => {
    const stopShots = screenshots();
    const stopKeys = shortcuts(() => 40);
    expect(await toasts(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "PrintScreen" })))).toEqual(["Say cheese. I saw that."]);
    expect(await toasts(() => key("s"))).toEqual(["Saved. Not that there was anything to save."]);
    expect(await toasts(() => key("d"))).toEqual(["I'll remember you too."]);
    stopShots();
    stopKeys();
  });

  it("shows only the mail line for the postcard", async () => {
    expect(
      await toasts(() => {
        deliver("postcard");
        holdMessages(false);
      }),
    ).toEqual(["Something came in the mail. A postcard."]);
  });

  it("Green Thumb says its songs, or that you found something before the jukebox", async () => {
    expect(await toasts(() => onPlantSongPlayed())).toEqual([FOUND_LINE]);
    localStorage.clear();
    pocket.reload(null);
    clapTo(100);
    vi.advanceTimersByTime(6000);
    expect(await toasts(() => onPlantSongPlayed())).toEqual(["2 new songs on the jukebox"]);
  });

  it("says one plain line for a find with nothing to say, however many land at once", async () => {
    expect(
      await toasts(() => {
        pocket.give("lint");
        pocket.unlock("screenshot");
      }),
    ).toEqual([FOUND_LINE]);
  });

  it("keeps each find's line for the secrets page", async () => {
    await toasts(() => clapTo(25));
    expect(findLine(hf.stepId(25))).toBe("You got the Clappy Plant");
    await toasts(() => pocket.give("lint"));
    expect(findLine("lint")).toBeUndefined();
  });
});
