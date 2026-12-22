// @vitest-environment jsdom
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/handlers", async (real) => ({ ...(await real<typeof import("../../src/utils/handlers")>()), showSecretMessage: () => {} }));
Object.defineProperty(navigator, "locks", { value: { request: (_n: string, _o: unknown, cb: () => Promise<void>) => cb() }, configurable: true });
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;

vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance", "requestAnimationFrame", "cancelAnimationFrame"] });
afterAll(() => void vi.useRealTimers());

localStorage.setItem("high-fives", "2000");
localStorage.setItem("high-fives-seal", ((2000 + 1) * 7919).toString(36));
localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));

const hf = await import("../../src/secrets/spots/highfives");
const sc = await import("../../src/features/speedclap/speedClap");
const { createGlobalCount } = await import("../../src/utils/globalCount");
const { createLimiter, DEFAULT_LIMITS } = await import("../../counter/limiter.js");
const { BEAT_THE_RECORD } = await import("../../src/trophies/gates");

let server = 0;
let rejected = 0;
const limiter = createLimiter(DEFAULT_LIMITS, () => Date.now());
vi.stubGlobal(
  "fetch",
  vi.fn(async (url: string, init?: RequestInit) => {
    const n = init?.method === "POST" ? Number(new URL(url, "http://x").searchParams.get("n")) : 0;
    const verdict = n ? limiter.take("203.0.113.7", n) : { ok: true };
    if (!verdict.ok) rejected++;
    else server += n;
    return new Response(JSON.stringify({ value: server }), { status: verdict.ok ? 200 : 429, headers: { "Retry-After": String(verdict.retryAfter ?? 0) } });
  }),
);
const shared = createGlobalCount("test", { load: "load", hit: "hit" });
await shared.load();
hf.readHighFives();

let records = 0;
window.addEventListener(BEAT_THE_RECORD, () => records++);

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

async function play(gaps: number[]) {
  const before = hf.myHighFives();
  for (const gap of gaps) {
    await vi.advanceTimersByTimeAsync(gap);
    if (hf.countHighFive(performance.now()) !== null) shared.add();
  }
  const counted = hf.myHighFives() - before;
  await vi.advanceTimersByTimeAsync(10_000);
  return counted;
}

function human(ms: number) {
  const gaps: number[] = [];
  for (let t = 0; t < ms; t += gaps[gaps.length - 1]) gaps.push(rnd() < 0.15 ? 15 : 40 + 45 * rnd());
  return gaps;
}

function surges(ms: number) {
  const gaps: number[] = [];
  for (let t = 0; t < ms; ) {
    gaps.push(650);
    for (let k = 0; k < 66; k++) gaps.push((1000 / 22) * (0.7 + 0.6 * rnd()));
    t = gaps.reduce((a, b) => a + b, 0);
  }
  return gaps;
}

const perSecond = (gaps: number[]) => (gaps.length * 1000) / gaps.reduce((a, b) => a + b, 0);
function mostInThreeSeconds(gaps: number[]) {
  const at: number[] = [];
  gaps.reduce((t, g) => (at.push(t + g), t + g), 0);
  return Math.max(...at.map((t, i) => i - at.findIndex((u) => u > t - 3000) + 1));
}

describe("the press budget", () => {
  beforeEach(async () => {
    await vi.advanceTimersByTimeAsync(5000);
    server = 0;
    rejected = 0;
  });

  it("counts every press of uneven human clapping around eighteen a second, and the server takes them all", async () => {
    for (const s of [1, 2, 3, 4, 5]) {
      seed = s;
      const gaps = human(10_000);
      expect(perSecond(gaps)).toBeGreaterThan(17);
      expect(perSecond(gaps)).toBeLessThan(19.5);
      const was = records;
      expect(await play(gaps)).toBe(gaps.length);
      expect(server).toBe(gaps.length);
      expect(records > was, `seed ${s}`).toBe(mostInThreeSeconds(gaps) >= 59);
      expect(sc.crowdCheering()).toBe(false);
      server = 0;
    }
    expect(rejected).toBe(0);
  });

  it("counts every press of three second surges at twenty two a second with short rests between", async () => {
    seed = 9;
    const gaps = surges(10_000);
    expect(perSecond(gaps)).toBeGreaterThan(17);
    expect(perSecond(gaps)).toBeLessThan(19.5);
    expect(await play(gaps)).toBe(gaps.length);
    expect(server).toBe(gaps.length);
    expect(rejected).toBe(0);
  });

  it("holds a steady forty a second stream to about twenty a second", async () => {
    const counted = await play(Array(400).fill(25));
    expect(counted).toBeGreaterThanOrEqual(200);
    expect(counted).toBeLessThanOrEqual(200 + hf.BURST);
    expect(server).toBe(counted);
    expect(rejected).toBe(0);
  });
});
