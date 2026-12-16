// @vitest-environment jsdom
import { afterAll, expect, it, vi } from "vitest";

vi.mock("../../src/utils/handlers", async (real) => ({ ...(await real<typeof import("../../src/utils/handlers")>()), showSecretMessage: () => {} }));
Object.defineProperty(navigator, "locks", { value: { request: (_n: string, _o: unknown, cb: () => Promise<void>) => cb() }, configurable: true });
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance", "requestAnimationFrame", "cancelAnimationFrame"] });
afterAll(() => void vi.useRealTimers());

localStorage.setItem("high-fives", "7000");
localStorage.setItem("high-fives-seal", ((7000 + 1) * 7919).toString(36));
localStorage.setItem("high-fives-auto", "on");
localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["auto-clapper"], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600", "high-five-6400"], held: null }));

const hf = await import("../../src/secrets/spots/highfives");
const sc = await import("../../src/features/speedclap/speedClap");
const { BEAT_THE_RECORD } = await import("../../src/trophies/gates");

it("the clock measures only real presses: twelve a second over a ten a second auto clapper reads twelve and beats nothing", async () => {
  let records = 0;
  window.addEventListener(BEAT_THE_RECORD, () => records++);
  await vi.advanceTimersByTimeAsync(0);
  expect(hf.autoClapperRunning()).toBe(true);

  hf.readHighFives();
  const start = hf.myHighFives();
  await vi.advanceTimersByTimeAsync(1000);
  expect(hf.myHighFives() - start).toBe(10);
  expect(sc.shownClapRate()).toBe(0);

  const before = hf.myHighFives();
  for (let k = 0; k < 60; k++) {
    await vi.advanceTimersByTimeAsync(1000 / 12);
    hf.countHighFive(performance.now());
  }
  expect(hf.myHighFives() - before).toBeGreaterThanOrEqual(60 + 49);
  expect(sc.shownClapRate()).toBeGreaterThan(11.5);
  expect(sc.shownClapRate()).toBeLessThan(12.5);
  expect(sc.bestClapsPerSecond()).toBeLessThan(12.5);
  expect(sc.crowdCheering()).toBe(false);
  expect(records).toBe(0);
});
