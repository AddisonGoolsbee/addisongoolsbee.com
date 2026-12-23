// @vitest-environment jsdom
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const said: string[] = [];
vi.mock("../../src/features/neighbor/ink", () => ({ inked: () => () => true }));
vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: (text: string) => said.push(text) }));

let tail = Promise.resolve();
const locks = {
  request(_name: string, o: { signal: AbortSignal }, cb: () => Promise<void>) {
    const turn = tail;
    let release!: () => void;
    tail = new Promise<void>((r) => (release = r));
    return new Promise<void>((resolve, reject) => {
      const abort = () => reject(new DOMException("aborted", "AbortError"));
      o.signal.addEventListener("abort", abort, { once: true });
      void turn.then(() => {
        if (o.signal.aborted) return release();
        o.signal.removeEventListener("abort", abort);
        void cb().then(() => {
          release();
          resolve();
        });
      });
    });
  },
};
Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
let visibility: DocumentVisibilityState = "visible";
Object.defineProperty(document, "visibilityState", { get: () => visibility, configurable: true });
window.matchMedia = ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia;

vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
afterAll(() => void vi.useRealTimers());

const { pocket } = await import("../../src/pocket");
const hf = await import("../../src/secrets/spots/highfives");
const up = await import("../../src/secrets/spots/upgrades");
const { message } = await import("../../src/utils/message");
const { MITTENS_STORE, wearMittens } = await import("../../src/features/neighbor/live");
const { BURST, countHighFive, HIGH_FIVES_STORE, LADDER, myHighFives, nextStep, readHighFives, stepId } = hf;

const press = () => {
  vi.advanceTimersByTime(1000);
  return countHighFive();
};
const sealed = (n: number) => {
  localStorage.setItem(HIGH_FIVES_STORE, String(n));
  localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
  return readHighFives();
};
const pressTo = (from: number, to: number) => {
  sealed(from);
  while (myHighFives() < to) press();
};
const COUNTS = [25, 100, 400, 1600, 6400, 25_600, 102_400, 409_600, 1_638_400, 6_553_600, 10_000_000];

describe("high five ladder", () => {
  beforeEach(() => {
    up.setAutoClapping(false);
    up.setMuted(false);
    wearMittens(true);
    localStorage.clear();
    pocket.reload(null);
    said.length = 0;
  });

  it("goes up by four from twenty five to ten million and always names the next rung below the top", () => {
    expect(LADDER.map((r) => r.count)).toEqual(COUNTS);
    expect(LADDER.map((r) => r.id)).toEqual(COUNTS.map(stepId));
    expect([stepId(25), stepId(100), stepId(400), stepId(1600), stepId(6400)]).toEqual(["high-five-25", "high-five-100", "high-five-400", "high-five-1600", "high-five-6400"]);
    expect(LADDER.slice(0, 6).map((r) => r.name)).toEqual(["Clappy Plant", "Jukebox", "Party mode unlocked", "Speed Clapper", "6,400 Claps", "Clap Skins"]);
    expect([0, 24, 25, 399, 400, 6_553_600, 9_999_999].map(nextStep)).toEqual([25, 25, 100, 400, 1600, 10_000_000, 10_000_000]);
    expect(nextStep(10_000_000)).toBeNull();
  });

  it("at every rung gives its find and says the rung's own line or where the next one is", () => {
    for (const [i, r] of LADDER.entries()) {
      said.length = 0;
      pressTo(r.count - 1, r.count);
      expect(pocket.found(r.id), String(r.count)).toBe(true);
      const next = LADDER[i + 1]?.count;
      if (r.count === 102_400) expect(message()).toBe("Something came in the mail.");
      else expect(said.at(-1)).toBe(r.message ?? (next ? `Next thing at ${next.toLocaleString()}.` : undefined));
    }
    expect(LADDER[0].message).toBe("You got the Clappy Plant");
    said.length = 0;
    press();
    expect(said).toEqual([]);
  });

  it("stops every press at the next reward at any multiplier and drops the rest, so each press claims one reward", async () => {
    const order: string[] = [];
    const rungs = new Set(COUNTS.map(stepId));
    const off = pocket.on("discover", ({ id }) => rungs.has(id) && order.push(id));
    for (const ring of up.CLAP_RINGS) pocket.give(ring);
    pocket.give("quiet-power-mittens");
    expect(up.multiplier()).toBe(1000);
    sealed(0);
    order.length = 0;
    const landed: number[] = [];
    while (myHighFives() < 10_000_000) {
      const was = myHighFives();
      const next = nextStep(was)!;
      const found = order.length;
      press();
      expect(myHighFives()).toBe(Math.min(was + 1000, next));
      if (myHighFives() === next) landed.push(next);
      expect(order.length - found).toBe(myHighFives() === next ? 1 : 0);
    }
    off();
    expect(landed).toEqual(COUNTS);
    expect(order).toEqual(COUNTS.map(stepId));
    expect(pocket.has(up.AUTO_CLAPPER)).toBe(true);
    up.setAutoClapping(false);
    await vi.advanceTimersByTimeAsync(0);
    const top = myHighFives();
    press();
    expect(myHighFives()).toBe(top + 1000);
  });

  it.each([1, 10, 100])("lands exactly on the next reward from just below it at times %i", (times) => {
    const rings = Math.log10(times);
    for (const ring of up.CLAP_RINGS.slice(0, rings)) pocket.give(ring);
    expect(up.multiplier()).toBe(times);
    sealed(25_599);
    press();
    expect(myHighFives()).toBe(25_600);
    expect(pocket.found(stepId(25_600))).toBe(true);
    press();
    expect(myHighFives()).toBe(25_600 + times);
  });

  it("catches up on rungs a count already passed without their finds", () => {
    pressTo(3000, 3001);
    expect([25, 100, 400, 1600].every((n) => pocket.found(stepId(n)))).toBe(true);
    expect(pocket.found(stepId(6400))).toBe(false);
    expect(said).toEqual(["Next thing at 6,400."]);
  });

  it("says there must be a better way at four fifty six, and nowhere else", () => {
    for (const r of LADDER) if (r.count < 456) pocket.unlock(r.id);
    pressTo(140, 160);
    expect(said).toEqual([]);
    pressTo(455, 457);
    expect(said).toEqual(["There must be a better way..."]);
    expect(said.join(" ")).not.toMatch(/\d|collapse|press|click|hold|type/i);
  });

  it("keeps a lifetime count of your own high fives", () => {
    expect(readHighFives()).toBe(0);
    press();
    press();
    expect(myHighFives()).toBe(2);
    expect(localStorage.getItem(HIGH_FIVES_STORE)).toBe("2");
  });

  it("counts every press of an even or uneven drum up to twenty a second, but not a mash past twenty", () => {
    const drum = (gaps: number[], times: number) => {
      for (let k = 0; k < times; k++) {
        vi.advanceTimersByTime(gaps[k % gaps.length]);
        countHighFive();
      }
    };
    drum([77], 13);
    expect(myHighFives()).toBe(13);
    vi.advanceTimersByTime(2000);
    drum([30, 124], 26);
    expect(myHighFives()).toBe(39);
    vi.advanceTimersByTime(2000);
    drum([35, 50, 55, 65], 60);
    expect(myHighFives()).toBe(99);
    vi.advanceTimersByTime(2000);
    drum([10], 300);
    expect(hf.MOST_PER_SECOND).toBe(20);
    expect(myHighFives() - 99).toBeGreaterThanOrEqual(60);
    expect(myHighFives() - 99).toBeLessThanOrEqual(60 + BURST);
  });

  it("multiplies your count by ten for each clap ring in the pocket and again for the quiet mittens, up to a thousand", () => {
    const step = () => {
      const was = myHighFives();
      press();
      return myHighFives() - was;
    };
    sealed(30_000);
    expect(step()).toBe(1);
    pocket.give(up.CLAP_RINGS[1]);
    expect(up.multiplier()).toBe(10);
    expect(step()).toBe(10);
    pocket.give(up.CLAP_RINGS[0]);
    expect(step()).toBe(100);
    expect(up.CLAP_RINGS).toHaveLength(2);
    pocket.give("quiet-power-mittens");
    expect(up.multiplier()).toBe(1000);
    expect(step()).toBe(1000);
  });

  it("counts ten times while the quiet mittens are on, which they are from the moment you own them, and every clap still presses like a bare one", () => {
    sealed(30_000);
    const before = hf.highFivePress();
    expect(up.multiplier()).toBe(1);
    pocket.give("quiet-power-mittens");
    expect(up.multiplier()).toBe(10);
    const was = myHighFives();
    press();
    expect(myHighFives() - was).toBe(10);
    expect(hf.highFivePress()).toBe(before + 1);
    pocket.give(up.CLAP_RINGS[0]);
    expect(up.multiplier()).toBe(100);
    wearMittens(false);
    expect(up.multiplier()).toBe(10);
    expect(localStorage.getItem(MITTENS_STORE)).toBe("off");
    wearMittens(true);
    expect(up.multiplier()).toBe(100);
    pocket.hold("quiet-power-mittens");
    expect(up.multiplier()).toBe(10);
    wearMittens(true);
    expect(pocket.held()).toBeNull();
    expect(up.multiplier()).toBe(100);
  });

  it("keeps the last sealed count when the stored one is edited, and starts at zero without a seal", () => {
    sealed(30);
    localStorage.setItem(HIGH_FIVES_STORE, "179000");
    expect(readHighFives()).toBe(30);
    expect(localStorage.getItem(HIGH_FIVES_STORE)).toBe("30");
    localStorage.setItem(HIGH_FIVES_STORE, "banana");
    expect(press()).toBe(31);
    localStorage.setItem("high-fives-seal", "zzzz");
    expect(readHighFives()).toBe(0);
    localStorage.removeItem("high-fives-seal");
    localStorage.setItem(HIGH_FIVES_STORE, "5000");
    expect(readHighFives()).toBe(0);
    localStorage.removeItem(HIGH_FIVES_STORE);
    localStorage.setItem("high-fives-seal", ((41 + 1) * 7919).toString(36));
    expect(readHighFives()).toBe(41);
    expect(pocket.found("high-five-cooked")).toBe(false);
  });

  it("silences every press effect while muted, which only works with the auto clapper", () => {
    const before = hf.highFivePress();
    press();
    expect(hf.highFivePress()).toBe(before + 1);
    up.setMuted(true);
    expect(up.muted()).toBe(false);
    pocket.give(up.AUTO_CLAPPER);
    expect(up.muted()).toBe(true);
    press();
    expect(hf.highFivePress()).toBe(before + 1);
    expect(myHighFives()).toBe(2);
    up.setMuted(false);
    press();
    expect(hf.highFivePress()).toBe(before + 2);
  });

  it("forgets the old ladder's finds and the golden hand, and keeps everything else", async () => {
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["golden-hand", "lint"], found: ["high-five-25", "high-five-250", "high-five-2000", "high-five-cooked", "golden-hand", "lint"], held: "golden-hand" }));
    vi.resetModules();
    const fresh = await import("../../src/pocket");
    await import("../../src/secrets/spots/highfives");
    expect(fresh.pocket.items()).toEqual(["lint"]);
    expect(fresh.pocket.discovered()).toEqual(["high-five-25", "lint"]);
    expect(fresh.pocket.held()).toBeNull();
    expect(JSON.parse(localStorage.getItem("pocket")!).found).toEqual(["high-five-25", "lint"]);
  });
});

describe("the auto clapper", () => {
  beforeEach(() => {
    up.setAutoClapping(false);
    up.setMuted(false);
    wearMittens(true);
    localStorage.clear();
    pocket.reload(null);
    said.length = 0;
  });
  afterEach(async () => {
    up.setAutoClapping(false);
    await vi.advanceTimersByTimeAsync(0);
  });

  const run = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
  };

  it("comes switched on at sixty four hundred and claps seven a second into your count only", async () => {
    pressTo(6399, 6400);
    expect(up.autoClapping()).toBe(true);
    await run(0);
    expect(hf.autoClapperRunning()).toBe(true);
    const autos = hf.autoClapPress();
    await run(1010);
    expect(myHighFives()).toBe(6407);
    expect(hf.autoClapPress()).toBe(autos + 7);
    up.setAutoClapping(false);
    await run(1010);
    expect(myHighFives()).toBe(6407);
    expect(hf.autoClapperRunning()).toBe(false);
  });

  it("parks one short of the next rung at any multiplier, shows it is your turn, and goes on by itself once a press claims the rung", async () => {
    pocket.give(up.AUTO_CLAPPER);
    for (const ring of up.CLAP_RINGS) pocket.give(ring);
    pocket.give("quiet-power-mittens");
    expect(up.multiplier()).toBe(1000);
    sealed(20_000);
    up.setAutoClapping(true);
    await run(0);
    expect(hf.autoClapperRunning()).toBe(true);
    expect(hf.autoClapperParked()).toBe(false);
    await run(2000);
    expect(myHighFives()).toBe(25_599);
    expect(pocket.found(stepId(25_600))).toBe(false);
    expect(hf.autoClapperParked()).toBe(true);
    expect(hf.autoClapperRunning()).toBe(false);
    const autos = hf.autoClapPress();
    await run(1000);
    expect(hf.autoClapPress()).toBe(autos);
    vi.advanceTimersByTime(1000);
    countHighFive();
    expect(myHighFives()).toBe(25_600);
    expect(pocket.found(stepId(25_600))).toBe(true);
    expect(hf.autoClapperParked()).toBe(false);
    expect(hf.autoClapperRunning()).toBe(true);
    await run(1000 / 7 + 1);
    expect(myHighFives()).toBe(26_600);
  });

  it("presses the button and counts on while muted, and only the sound and the neighbor's ears go quiet", async () => {
    pocket.give(up.AUTO_CLAPPER);
    sealed(7000);
    up.setMuted(true);
    up.setAutoClapping(true);
    await run(0);
    const autos = hf.autoClapPress();
    const heard = hf.highFivePress();
    const at = hf.clapAt();
    await run(1010);
    expect(hf.autoClapPress()).toBe(autos + 7);
    expect(hf.highFivePress()).toBe(heard);
    expect(hf.clapAt()).toBeGreaterThan(at);
  });

  it("claps in only one tab at a time and takes over when the other lets go", async () => {
    pocket.give(up.AUTO_CLAPPER);
    sealed(7000);
    let letGo!: () => void;
    void locks.request("high-fives-auto-clapper", { signal: new AbortController().signal }, () => new Promise<void>((r) => (letGo = r)));
    up.setAutoClapping(true);
    await run(1010);
    expect(myHighFives()).toBe(7000);
    expect(hf.autoClapperRunning()).toBe(false);
    letGo();
    await run(1010);
    expect(myHighFives()).toBe(7007);
  });

  it("rests while the tab is hidden", async () => {
    pocket.give(up.AUTO_CLAPPER);
    sealed(7000);
    up.setAutoClapping(true);
    await run(1010);
    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    await run(3000);
    expect(myHighFives()).toBe(7007);
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    await run(1010);
    expect(myHighFives()).toBe(7014);
  });

  it("counts auto claps and real presses together in claps per second", async () => {
    pocket.give(up.AUTO_CLAPPER);
    sealed(7000);
    up.setAutoClapping(true);
    await run(0);
    expect(hf.autoClapperRunning()).toBe(true);
    await run(2050);
    const before = myHighFives();
    for (let k = 0; k < 13; k++) {
      await run(1000 / 13);
      countHighFive();
    }
    expect(myHighFives() - before).toBeGreaterThanOrEqual(19);
    expect(hf.clapsPerSecond()).toBe(myHighFives() - before);
    up.setAutoClapping(false);
    await run(1001);
    expect(hf.clapsPerSecond()).toBe(0);
  });
});
