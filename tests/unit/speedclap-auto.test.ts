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

it("the clock counts the auto clapper too: seven a second on its own, and thirteen real presses on top beat the record", async () => {
  let records = 0;
  window.addEventListener(BEAT_THE_RECORD, () => records++);
  await vi.advanceTimersByTimeAsync(0);
  expect(hf.autoClapperRunning()).toBe(true);

  hf.readHighFives();
  const start = hf.myHighFives();
  await vi.advanceTimersByTimeAsync(2000);
  expect(hf.myHighFives() - start).toBe(14);
  expect(sc.shownClapRate()).toBeGreaterThan(6.5);
  expect(sc.shownClapRate()).toBeLessThan(7.5);
  expect(sc.crowdCheering()).toBe(false);

  for (let k = 0; k < 13 * 4; k++) {
    await vi.advanceTimersByTimeAsync(1000 / 13);
    hf.countHighFive(performance.now());
  }
  expect(sc.shownClapRate()).toBeGreaterThan(19);
  expect(sc.shownClapRate()).toBeLessThan(21);
  expect(sc.bestClapsPerSecond()).toBeGreaterThan(19.5);
  expect(sc.crowdCheering()).toBe(true);
  expect(records).toBe(1);
});
