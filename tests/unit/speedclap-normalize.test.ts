// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/handlers", async (real) => ({ ...(await real<typeof import("../../src/utils/handlers")>()), showSecretMessage: () => {} }));
Object.defineProperty(navigator, "locks", { value: { request: () => new Promise(() => {}) }, configurable: true });
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

const FOUND = ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"];

async function load() {
  vi.resetModules();
  const look = await import("../../src/secrets/look");
  const sc = await import("../../src/features/speedclap/speedClap");
  const hf = await import("../../src/secrets/spots/highfives");
  const { reset } = await import("../../src/utils/handlers");
  const wearing = () => look.currentLooks().persona.some((e) => e.id === "speed-clapper");
  return { sc, hf, reset, wearing };
}

describe("the Speed Clapper after going back to normal", () => {
  beforeAll(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("high-fives", "1700");
    localStorage.setItem("high-fives-seal", ((1700 + 1) * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: FOUND, held: null }));
  });

  it("is worn at sixteen hundred, stays off after a reset, a reload, a new tab and the next clap, and comes back only when asked", async () => {
    let page = await load();
    expect(page.wearing()).toBe(true);

    page.reset();
    expect(page.wearing()).toBe(false);

    page = await load();
    expect(page.wearing()).toBe(false);
    page.hf.countHighFive(performance.now() + 10_000);
    expect(page.hf.myHighFives()).toBe(1701);
    expect(page.wearing()).toBe(false);

    sessionStorage.clear();
    page = await load();
    expect(page.wearing()).toBe(false);

    page.sc.wearSpeedClapper();
    expect(page.wearing()).toBe(true);
    sessionStorage.clear();
    page = await load();
    expect(page.wearing()).toBe(true);
  });
});
