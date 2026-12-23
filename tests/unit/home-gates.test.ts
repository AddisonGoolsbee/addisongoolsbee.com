// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const load = async (open: boolean, held: string[]) => {
  vi.resetModules();
  vi.stubEnv("VITE_ARCADE_OPEN", open ? "1" : "");
  localStorage.setItem("keys", JSON.stringify({ v: 1, keys: held }));
  return import("../../src/features/space/destinationState");
};

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
});

describe("home bodies", () => {
  it("keep the arcade shut until its key is held", async () => {
    const { unlocked } = await load(false, []);
    expect(unlocked("berry")).toBe(false);
    expect(unlocked("moon")).toBe(false);
    expect(unlocked("ring")).toBe(false);
  });

  it("open the arcade with its key", async () => {
    const { unlocked } = await load(false, ["arcade"]);
    expect(unlocked("berry")).toBe(true);
    expect(unlocked("moon")).toBe(false);
  });

  it("open the arcade, and only the arcade, under the dev flag", async () => {
    const { unlocked } = await load(true, []);
    expect(unlocked("berry")).toBe(true);
    expect(unlocked("moon")).toBe(false);
    expect(unlocked("ring")).toBe(false);
  });
});
