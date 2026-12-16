import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { level, type Level } from "../support/meter";
import { openHome } from "../support/site";

declare global {
  interface Window {
    __tap: { rate: number; now: () => number; chunks: { t: number; d: number[][] }[] };
  }
}

const TARGET = { tick: -40, feedback: -32, impact: -30, ambience: -36 };
const TOLERANCE = 3;

function tap() {
  window.__tap = { rate: 0, now: () => site?.currentTime ?? 0, chunks: [] };
  const Native = window.AudioContext;
  let site: BaseAudioContext | undefined;
  window.AudioContext = class extends Native {
    constructor(o?: AudioContextOptions) {
      super(o);
      site ??= this;
    }
  };
  const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => AudioNode;
  const tapped = new WeakSet<AudioNode>();
  AudioNode.prototype.connect = function (this: AudioNode, dest: AudioNode, ...rest: number[]) {
    const r = connect.call(this, dest, ...rest);
    if (dest instanceof AudioDestinationNode && this.context === site && !tapped.has(this)) {
      tapped.add(this);
      const proc = this.context.createScriptProcessor(2048, 2, 2);
      proc.channelCount = 2;
      proc.channelCountMode = "explicit";
      proc.onaudioprocess = (e) => {
        const b = e.inputBuffer;
        window.__tap.chunks.push({ t: e.playbackTime - b.length / b.sampleRate, d: [Array.from(b.getChannelData(0)), Array.from(b.getChannelData(1))] });
      };
      connect.call(this, proc);
      connect.call(proc, dest);
      window.__tap.rate = this.context.sampleRate;
    }
    return r;
  } as typeof AudioNode.prototype.connect;
}

function wav(name: string, x: Float32Array[], rate: number) {
  const dir = process.env.LOUDNESS_LIVE_OUT;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const n = x[0].length;
  const b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 4, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[c][i])) * 32767), 44 + i * 4 + c * 2);
  writeFileSync(join(dir, `${name}.wav`), b);
}

const now = (page: Page) => page.evaluate(() => window.__tap.now());

async function heard(page: Page, name: string, from: number, seconds: number) {
  await expect.poll(() => page.evaluate((end) => window.__tap.chunks.some((c) => c.t > end), from + seconds), { timeout: 20_000 }).toBe(true);
  const { rate, d } = await page.evaluate(
    ([a, b]) => {
      const d: number[][] = [[], []];
      for (const c of window.__tap.chunks) if (c.t >= a && c.t < b) c.d.forEach((ch, k) => d[k].push(...ch));
      return { rate: window.__tap.rate, d };
    },
    [from, from + seconds],
  );
  expect(d[0].length, "page audio was recorded").toBeGreaterThan(rate * seconds * 0.8);
  const x = d.map((ch) => Float32Array.from(ch));
  wav(name, x, rate);
  return level(x, rate);
}

async function highFive(page: Page) {
  await openHome(page);
  const button = page.getByRole("button", { name: "Clap", exact: true });
  await button.click();
  await page.waitForTimeout(2000);
  const at = await now(page);
  await button.click();
  return heard(page, "high five", at, 1.5);
}

async function jumpOnMoon(page: Page, pad: boolean) {
  await page.goto("/");
  await page.evaluate(async (pad) => {
    const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
    const R = t.RADIUS;
    const face = (from: number[], to: number[]) => sessionStorage.setItem("moon:here", JSON.stringify([...v.scale(from, R), ...v.headingTowards(from, to), 0, 0]));
    if (pad) {
      const p = v.normalize(t.PAD);
      face(v.surfacePoint(p, v.headingTowards(p, t.SPAWN), 0.3 / R), t.SPAWN);
    } else face(t.SPAWN, v.surfacePoint(t.SPAWN, t.SPAWN_HEADING, 0.1));
  }, pad);
  await page.goto("/moon");
  const world = page.getByTestId("moon-world");
  await expect(world).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await expect(world).toHaveAttribute("data-mode", "play");
  await page.keyboard.press("KeyA");
  await expect(world).toHaveAttribute("data-grounded", "true");
  if (pad) await expect(world).toHaveAttribute("data-ring", "gap");
  const name = pad ? "ring" : "jump";
  const parts = { off: [] as Level[], land: [] as Level[] };
  for (const n of [1, 2]) {
    await page.waitForTimeout(2500);
    const at = await now(page);
    await page.keyboard.down("Space");
    await page.waitForTimeout(150);
    await page.keyboard.up("Space");
    parts.off.push(await heard(page, `${name} ${n} takeoff`, at, 0.9));
    parts.land.push(await heard(page, `${name} ${n} landing`, at + 0.9, 2.1));
  }
  const loudest = (ls: Level[]) => ({ lufs: Math.max(...ls.map((l) => l.lufs)), rms50: Math.max(...ls.map((l) => l.rms50)) });
  return { off: loudest(parts.off), land: loudest(parts.land) };
}

async function onFoot(page: Page) {
  await page.goto("/");
  await page.evaluate(async () => {
    const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
    sessionStorage.setItem("moon:here", JSON.stringify([...v.scale(t.SPAWN, t.RADIUS), ...t.SPAWN_HEADING, 0, 0]));
  });
  await page.goto("/moon");
  const world = page.getByTestId("moon-world");
  await expect(world).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.keyboard.press("KeyA");
  await expect(world).toHaveAttribute("data-grounded", "true");
  await page.waitForTimeout(1500);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(500);
  const walk = await heard(page, "walk", await now(page), 2);
  await page.keyboard.down("ShiftLeft");
  await page.waitForTimeout(500);
  const run = await heard(page, "run", await now(page), 2);
  const at = await now(page);
  await page.keyboard.down("Space");
  await page.waitForTimeout(150);
  await page.keyboard.up("Space");
  const land = await heard(page, "running jump landing", at + 0.9, 1.6);
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.up("KeyW");
  return { walk, run, land };
}

async function deskBed(page: Page) {
  await page.goto("/desk");
  await expect(page.getByTestId("desk")).toHaveAttribute("data-ready", "1");
  await page.mouse.click(5, 5);
  await page.waitForTimeout(3000);
  return heard(page, "desk bed", await now(page), 4);
}

type Hit = [number, string, number?][];
const pounds = (n: number, every: number, ...cues: string[]) => [...Array(n).keys()].map((i) => i * every).flatMap((t): Hit => [[t, "jump"], [t + 0.2, "pound"], [t + 0.45, "slam"], ...cues.map((c): Hit[number] => [t + 0.45, c])]);
const boosted = (n: number, every: number, cue: string, up: number, land: number) => pounds(n, every, cue, "bounce").concat([...Array(n).keys()].map((i): Hit[number] => [i * every + 0.45 + up, "land", land]));
const BURSTS: Record<string, Hit> = {
  "squall bonks": boosted(4, 1.1, "squall:bonk", 0.65, 4),
  "squall hits": boosted(3, 1.5, "squall:hit", 1, 6),
  "wick lid pop": [...pounds(1, 0, "wick:pop"), [0.7, "glint"]],
  "divot drives": pounds(4, 0.7, "divot:hit:drive"),
  "divot putts": [0, 0.7, 1.4, 2.1, 2.8].flatMap((t): Hit => [[t, "jump"], [t + 0.25, "spin"], [t + 0.25, "divot:hit:putt"]]),
};

const gateCycle = (at: number): Hit => [...[1, 2, 3, 4, 5, 6].map((k): Hit[number] => [at + (1.6 * k) / 7, "divot:lamp"]), [at + 1.6, "divot:gate"]];
const GATE_BURSTS: Record<string, [Hit, keyof typeof TARGET]> = {
  "divot gate countdown, two cycles": [[...gateCycle(0), ...gateCycle(3.2)], "tick"],
  "divot gate countdown with a putt sinking as the gate drops": [[...gateCycle(0), [1.05, "jump"], [1.3, "spin"], [1.3, "divot:hit:putt"], [1.9, "divot:cup:1"]], "impact"],
};

async function galaxyBurst(page: Page, name: string, hits: Hit) {
  const at = await now(page);
  await page.evaluate(async ([hits, module]) => {
    const s = (await import(/* @vite-ignore */ module)).createSound() as Record<string, (a?: unknown) => void>;
    for (const [t, what, arg] of hits) setTimeout(() => (what.includes(":") ? s.cue(what) : s[what](arg ?? 1)), t * 1000);
  }, [hits, "/src/worlds/galaxy/sound.ts"] as const);
  return heard(page, name, at, Math.max(...hits.map((h) => h[0])) + 1);
}

const round = (n: number) => Math.round(n * 10) / 10;

test.describe("loudness through the page's own output", () => {
  test.use({ access: "none" });

  test.beforeEach(async ({ context }) => {
    await context.addInitScript(tap);
  });

  test("the moon jump, the locked launch ring, walking, running, a running jump and the desk bed sit at their category's level against the High five", { tag: "@realtime" }, async ({ page }) => {
    test.setTimeout(180_000);
    const five = await highFive(page);
    const jump = await jumpOnMoon(page, false);
    const ring = await jumpOnMoon(page, true);
    const foot = await onFoot(page);
    const bed = await deskBed(page);
    const impact = TARGET.impact - TARGET.feedback;
    const off: Record<string, number> = {};
    for (const [name, l] of Object.entries({
      "jump takeoff": jump.off,
      "jump landing": jump.land,
      "ring takeoff": ring.off,
      "ring landing": ring.land,
      walking: foot.walk,
      running: foot.run,
      "running jump landing": foot.land,
    })) {
      off[name] = round(l.lufs - five.lufs - impact);
      off[`${name}, loudest 50 ms`] = round(l.rms50 - five.rms50 - impact);
    }
    off["desk bed"] = round(bed.steady - five.lufs - (TARGET.ambience - TARGET.feedback));
    console.log(JSON.stringify({ five: round(five.lufs), fiveRms50: round(five.rms50), off }));
    expect(five.lufs, "the High five plays").toBeGreaterThan(-45);
    for (const [name, dB] of Object.entries(off)) expect(Math.abs(dB), `${name} off its target against the High five, in dB`).toBeLessThanOrEqual(TOLERANCE);
  });

  test("galaxy strikes repeated as fast as the moves allow, with the jump, the pound or spin they ride on and the bounce, landing or glint they set off, sit at the impact level against the High five", { tag: "@realtime" }, async ({ page }) => {
    test.setTimeout(120_000);
    const five = await highFive(page);
    const off: Record<string, number> = {};
    for (const [name, hits] of Object.entries(BURSTS)) {
      const l = await galaxyBurst(page, name, hits);
      off[name] = round(l.lufs - five.lufs - (TARGET.impact - TARGET.feedback));
      off[`${name}, loudest 50 ms`] = round(l.rms50 - five.rms50 - (TARGET.impact - TARGET.feedback));
    }
    console.log(JSON.stringify({ five: round(five.lufs), fiveRms50: round(five.rms50), off }));
    for (const [name, dB] of Object.entries(off)) expect(Math.abs(dB), `${name} off its target against the High five, in dB`).toBeLessThanOrEqual(TOLERANCE);
  });

  test("the Divot gate countdown sits at the tick level, and a putt sinking on top of it at the impact level, against the High five", { tag: "@realtime" }, async ({ page }) => {
    test.setTimeout(120_000);
    const five = await highFive(page);
    const off: Record<string, number> = {};
    for (const [name, [hits, grade]] of Object.entries(GATE_BURSTS)) {
      const l = await galaxyBurst(page, name, hits);
      off[name] = round(l.lufs - five.lufs - (TARGET[grade] - TARGET.feedback));
      off[`${name}, loudest 50 ms`] = round(l.rms50 - five.rms50 - (TARGET[grade] - TARGET.feedback));
    }
    console.log(JSON.stringify({ five: round(five.lufs), fiveRms50: round(five.rms50), off }));
    for (const [name, dB] of Object.entries(off)) expect(Math.abs(dB), `${name} off its target against the High five, in dB`).toBeLessThanOrEqual(TOLERANCE);
  });
});
