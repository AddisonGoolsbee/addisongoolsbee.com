// @vitest-environment jsdom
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
  afterEach(() => {
    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();
  });

  const plant = { id: "high-five-25", name: "Clappy Plant" };
  const settle = async (ms: number) => {
    await Promise.resolve();
    vi.advanceTimersByTime(ms);
  };

  it("waits for the message on screen, even one shown later in the same moment, then shows for its own time", async () => {
    queueFinds([{ id: "high-five-1600", name: "Speed Clapper" }], 1000);
    showSecretMessage("Next thing at 6,400.", 4000);
    await settle(4000);
    expect([message(), messageVisible()]).toEqual(["Next thing at 6,400.", false]);
    vi.advanceTimersByTime(300);
    expect([message(), messageVisible()]).toEqual(["Speed Clapper", true]);
    vi.advanceTimersByTime(1300);
    expect(message()).toBe("");
  });

  it("still gets its line when the sentence on screen happens to use its name", async () => {
    queueFinds([plant], 1000);
    showSecretMessage("the plant looks clappy today", 4000);
    await settle(4300);
    expect([message(), messageVisible()]).toEqual(["Clappy Plant", true]);
    vi.advanceTimersByTime(1300);
    queueFinds([plant], 1000);
    showSecretMessage("You got the Clappy Plant", 4000);
    await settle(4300);
    expect([message(), messageVisible()]).toEqual(["Clappy Plant", true]);
  });

  it("is left out only when the line on screen declares its id, and the rest still show", async () => {
    queueFinds([plant], 1000);
    showSecretMessage("You got the Clappy Plant", 4000, [plant.id]);
    await settle(4300);
    expect([message(), messageVisible()]).toEqual(["", false]);
    queueFinds(
      [
        { id: "high-five-6400", name: "6,400 Claps" },
        { id: "auto-clapper", name: "Auto Clapper" },
      ],
      1000,
    );
    showSecretMessage("You got the Auto Clapper", 4000, ["auto-clapper"]);
    await settle(4300);
    expect([message(), messageVisible()]).toEqual(["6,400 Claps", true]);
  });

  it("is skipped only for the line that announced it, not one before or after", async () => {
    showSecretMessage("You got the Clappy Plant", 4000, [plant.id]);
    vi.advanceTimersByTime(4300);
    queueFinds([plant], 1000);
    await settle(0);
    expect(message()).toBe("Clappy Plant");
    vi.advanceTimersByTime(1300);
    showSecretMessage("You got the Clappy Plant", 4000, [plant.id]);
    showSecretMessage("Saved. Not that there was anything to save.", 3000, ["shortcut-save"]);
    queueFinds([plant], 1000);
    await settle(3300);
    expect(message()).toBe("Clappy Plant");
  });

  it("shows at once when nothing is on screen", async () => {
    queueFinds([{ id: "lint", name: "Pocket Lint" }], 1000);
    await Promise.resolve();
    expect([message(), messageVisible()]).toEqual(["Pocket Lint", true]);
  });
});
