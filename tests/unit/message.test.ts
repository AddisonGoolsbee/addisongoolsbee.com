import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { message, messageVisible, queueFinds, showSecretMessage } from "../../src/utils/message";

describe("the shared message", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("shows, then fades, then empties", () => {
    showSecretMessage("Not yet.", 1000);
    expect([message(), messageVisible()]).toEqual(["Not yet.", true]);
    vi.advanceTimersByTime(1000);
    expect([message(), messageVisible()]).toEqual(["Not yet.", false]);
    vi.advanceTimersByTime(300);
    expect(message()).toBe("");
  });

  it("a new message replaces the last one and keeps its own time, even during the fade", () => {
    showSecretMessage("first", 1000);
    vi.advanceTimersByTime(1100);
    showSecretMessage("second", 1000);
    vi.advanceTimersByTime(500);
    expect([message(), messageVisible()]).toEqual(["second", true]);
    vi.advanceTimersByTime(500);
    expect(messageVisible()).toBe(false);
  });
});

describe("a queued find", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("waits for the message on screen, even one shown later in the same moment, then shows for its own time", async () => {
    queueFinds(["Speed Clapper"], 1000);
    showSecretMessage("Next thing at 6,400.", 4000);
    await Promise.resolve();
    vi.advanceTimersByTime(4000);
    expect([message(), messageVisible()]).toEqual(["Next thing at 6,400.", false]);
    vi.advanceTimersByTime(300);
    expect([message(), messageVisible()]).toEqual(["Speed Clapper", true]);
    vi.advanceTimersByTime(1300);
    expect(message()).toBe("");
  });

  it("is left out when the reward line on screen already names it, and the rest still show", async () => {
    queueFinds(["Clappy Plant"], 1000);
    showSecretMessage("You got the Clappy Plant", 4000);
    await Promise.resolve();
    vi.advanceTimersByTime(4300);
    expect([message(), messageVisible()]).toEqual(["", false]);
    queueFinds(["6,400 Claps", "Auto Clapper"], 1000);
    showSecretMessage("You got the Auto Clapper", 4000);
    await Promise.resolve();
    vi.advanceTimersByTime(4300);
    expect([message(), messageVisible()]).toEqual(["6,400 Claps", true]);
    vi.advanceTimersByTime(1300);
    queueFinds(["Green Thumb"], 1000);
    showSecretMessage("2 new songs on the jukebox", 4000);
    await Promise.resolve();
    vi.advanceTimersByTime(4300);
    expect(message()).toBe("Green Thumb");
    vi.advanceTimersByTime(1300);
  });

  it("shows at once when nothing is on screen", async () => {
    queueFinds(["Pocket Lint"], 1000);
    await Promise.resolve();
    expect([message(), messageVisible()]).toEqual(["Pocket Lint", true]);
  });
});
