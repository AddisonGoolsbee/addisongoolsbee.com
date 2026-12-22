// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOUND_LINE, findLine, LINE_GRACE_MS, message, messageVisible, noteFind, queueMessage, showSecretMessage } from "../../src/utils/message";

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

describe("a find's line", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    history.replaceState(null, "", "/");
  });
  afterEach(() => {
    vi.advanceTimersByTime(20_000);
    vi.useRealTimers();
  });

  const seen = async (ms: number) => {
    const out: string[] = [];
    await Promise.resolve();
    for (let t = 0; t < ms; t += 50) {
      if (message() && out.at(-1) !== message()) out.push(message());
      vi.advanceTimersByTime(50);
    }
    return out;
  };

  it("is the line said in the same moment, before or after the find, and never the plain one", async () => {
    noteFind("a");
    showSecretMessage("You got the thing", 1000);
    expect(await seen(3000)).toEqual(["You got the thing"]);
    showSecretMessage("Saved.", 1000);
    noteFind("b");
    expect(await seen(3000)).toEqual(["Saved."]);
    expect([findLine("a"), findLine("b")]).toEqual(["You got the thing", "Saved."]);
  });

  it("can come a moment later, from a module that had to load, without the plain line flashing first", async () => {
    noteFind("c");
    vi.advanceTimersByTime(LINE_GRACE_MS - 100);
    showSecretMessage("A cookie has been stored in the page.", 1000);
    expect(await seen(3000)).toEqual(["A cookie has been stored in the page."]);
  });

  it("is the plain line when nothing speaks for it, once for finds that land together, after the message on screen", async () => {
    showSecretMessage("Have you found the secrets tab?", 2000);
    await Promise.resolve();
    vi.advanceTimersByTime(LINE_GRACE_MS + 100);
    noteFind("d");
    noteFind("e");
    expect(await seen(6000)).toEqual(["Have you found the secrets tab?", FOUND_LINE]);
    expect(findLine("d")).toBeUndefined();
  });

  it("is dropped when you have gone somewhere else by the time it would show", async () => {
    showSecretMessage("The moon noticed.", 3000);
    queueMessage("A new way in is on the secrets page.", 5000);
    vi.advanceTimersByTime(1000);
    history.replaceState(null, "", "/moon");
    expect(await seen(4000)).toEqual(["The moon noticed."]);
    history.replaceState(null, "", "/");
    expect(await seen(8000)).toEqual([]);
  });

  it("queues behind the line on screen and plays on the page it was said on", async () => {
    showSecretMessage("The moon noticed.", 1000);
    queueMessage("A new way in is on the secrets page.", 1000);
    expect(await seen(3000)).toEqual(["The moon noticed.", "A new way in is on the secrets page."]);
  });
});
