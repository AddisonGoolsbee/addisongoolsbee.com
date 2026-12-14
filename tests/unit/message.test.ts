import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { message, messageVisible, showSecretMessage } from "../../src/utils/message";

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
