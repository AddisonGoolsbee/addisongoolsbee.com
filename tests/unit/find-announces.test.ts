// @vitest-environment jsdom
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/trophies", () => ({ awardTrophy: () => true }));
vi.mock("../../src/features/neighbor/PostcardView", () => ({ showPostcard: () => {} }));

Object.defineProperty(navigator, "locks", { value: { request: () => new Promise(() => {}) }, configurable: true });
window.matchMedia = ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia;

vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
afterAll(() => void vi.useRealTimers());

const { pocket } = await import("../../src/pocket");
const { holdMessages, message, queueFinds } = await import("../../src/utils/message");
const hf = await import("../../src/secrets/spots/highfives");
const up = await import("../../src/secrets/spots/upgrades");
const juggle = await import("../../src/features/juggle/rewards");
const { screenshots } = await import("../../src/secrets/spots/screenshot");
const { shortcuts } = await import("../../src/secrets/spots/shortcuts");
const { deliver } = await import("../../src/features/neighbor");

pocket.on("discover", ({ id }) => queueFinds([{ id, name: pocket.item(id)!.name }], 2200));

const toasts = async (act: () => void) => {
  const seen: string[] = [];
  act();
  await Promise.resolve();
  for (let t = 0; t < 12_000; t += 50) {
    const m = message();
    if (m && seen.at(-1) !== m) seen.push(m);
    vi.advanceTimersByTime(50);
  }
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

describe("reward lines that name their find", () => {
  beforeEach(() => {
    up.setAutoClapping(false);
    localStorage.clear();
    pocket.reload(null);
  });

  it("skip the pocket line on every clap rung that says what you got, and keep it on the rest", async () => {
    expect(await toasts(() => clapTo(25))).toEqual(["You got the Clappy Plant"]);
    expect(await toasts(() => clapTo(100))).toEqual(["You got the Jukebox"]);
    expect(await toasts(() => clapTo(400))).toEqual(["Party mode unlocked"]);
    expect(await toasts(() => clapTo(1600))).toEqual(["Next thing at 6,400.", "Speed Clapper"]);
    expect(await toasts(() => clapTo(6400))).toEqual(["You got the Auto Clapper", "6,400 Claps"]);
    expect(await toasts(() => clapTo(25_600))).toEqual(["You got Clap Skins"]);
  });

  it("skip the pocket line on every juggle reward", async () => {
    expect(await toasts(() => juggle.reward(25))).toEqual(["You got a juggling song"]);
    expect(await toasts(() => juggle.reward(100))).toEqual(["You got the Ball Handler"]);
    expect(await toasts(() => juggle.reward(400))).toEqual(["You got juggle skins"]);
    expect(await toasts(() => juggle.reward(1000))).toEqual(["You got the Master Juggler plaque"]);
  });

  it("skip it for Say Cheese and Saved, and keep it for the bookmark, whose line does not say", async () => {
    const stopShots = screenshots();
    const stopKeys = shortcuts(() => 40);
    expect(await toasts(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "PrintScreen" })))).toEqual(["Say cheese. I saw that."]);
    expect(await toasts(() => key("s"))).toEqual(["Saved. Not that there was anything to save."]);
    expect(await toasts(() => key("d"))).toEqual(["I'll remember you too.", "Bookmarked"]);
    stopShots();
    stopKeys();
  });

  it("skip it for the postcard, whose mail line says it is a postcard", async () => {
    expect(
      await toasts(() => {
        deliver("postcard");
        holdMessages(false);
      }),
    ).toEqual(["Something came in the mail. A postcard."]);
  });
});
