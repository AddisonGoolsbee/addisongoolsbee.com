import { afterEach, describe, expect, it, vi } from "vitest";
import { SLOP, tapper } from "../../src/engine/interact/tap";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("tapper", () => {
  it("counts a quick press as a tap by its event times even when the page stalls between handling the two", () => {
    const now = vi.spyOn(performance, "now");
    const t = tapper(SLOP.mouse);
    now.mockReturnValue(1_000);
    t.start({ timeStamp: 1_000 });
    now.mockReturnValue(2_400);
    expect(t.tapped({ timeStamp: 1_100 })).toBe(true);
  });

  it("refuses a press held past the tap window by its event times", () => {
    const t = tapper(SLOP.mouse);
    t.start({ timeStamp: 1_000 });
    expect(t.tapped({ timeStamp: 1_400 })).toBe(false);
  });

  it("allows a few pixels of jitter but refuses a drag", () => {
    const t = tapper(SLOP.mouse);
    t.start({ timeStamp: 0 });
    t.move(1);
    t.move(2);
    expect(t.tapped({ timeStamp: 90 })).toBe(true);
    t.move(4);
    expect(t.tapped({ timeStamp: 90 })).toBe(false);
  });
});
