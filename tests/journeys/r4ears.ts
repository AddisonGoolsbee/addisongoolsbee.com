import { writeFileSync } from "node:fs";
import type { Page, TestInfo } from "@playwright/test";
import { expect } from "../support/fixtures";
import { Hand } from "./drive";

export const LINE_END = 9.2;

export function tap() {
  const w = window as unknown as { __rec: { chunks: { t: number; d: Float32Array }[]; rate: number }; __ctx: number };
  w.__rec = { chunks: [], rate: 0 };
  w.__ctx = 0;
  const Native = window.AudioContext;
  const connect = AudioNode.prototype.connect;
  const taps = new WeakMap();
  AudioNode.prototype.connect = function (this: AudioNode, dest: AudioNode, ...rest: unknown[]) {
    const r = (connect as (...a: unknown[]) => AudioNode).call(this, dest, ...rest);
    if (dest instanceof AudioDestinationNode && !taps.has(this)) {
      const proc = this.context.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        const l = e.inputBuffer.getChannelData(0);
        w.__rec.chunks.push({ t: performance.now() - (l.length / e.inputBuffer.sampleRate) * 1000, d: new Float32Array(l) });
      };
      (connect as (...a: unknown[]) => AudioNode).call(this, proc);
      (connect as (...a: unknown[]) => AudioNode).call(proc, dest);
      taps.set(this, proc);
      w.__rec.rate = this.context.sampleRate;
    }
    return r;
  } as typeof AudioNode.prototype.connect;
  window.AudioContext = class extends Native {
    constructor(o?: AudioContextOptions) {
      super(o);
      w.__ctx++;
    }
  };
}

export class Ears {
  log: { item: string; t: number }[] = [];
  constructor(private page: Page) {}
  async mark(item: string) {
    this.log.push({ item, t: await this.page.evaluate(() => performance.now()) });
  }
  async report(info: TestInfo, name: string) {
    await this.mark("end");
    const rec = await this.page.evaluate(() => {
      const w = window as unknown as { __rec: { chunks: { t: number; d: Float32Array }[]; rate: number } };
      return { rate: w.__rec.rate, chunks: w.__rec.chunks.map((c) => ({ t: c.t, d: Array.from(c.d) })) };
    });
    const rows = this.log.slice(0, -1).map((m, i) => {
      const a = m.t;
      const b = this.log[i + 1].t;
      let peak = 0;
      let sq = 0;
      let n = 0;
      let zc = 0;
      for (const c of rec.chunks) {
        const dur = (c.d.length / rec.rate) * 1000;
        if (c.t + dur < a || c.t > b) continue;
        for (let k = 0; k < c.d.length; k++) {
          const tt = c.t + (k / rec.rate) * 1000;
          if (tt < a || tt > b) continue;
          const v = c.d[k];
          peak = Math.max(peak, Math.abs(v));
          sq += v * v;
          n++;
          if (k && (v >= 0) !== (c.d[k - 1] >= 0) && Math.abs(v) > 0.002) zc++;
        }
      }
      const rms = n ? Math.sqrt(sq / n) : 0;
      return { item: m.item, at: rec.chunks.length ? +((a - rec.chunks[0].t) / 1000).toFixed(2) : null, sec: +((b - a) / 1000).toFixed(1), peak: +peak.toFixed(4), rmsDb: rms ? +(20 * Math.log10(rms)).toFixed(1) : null, zcrHz: n ? Math.round((zc / n) * rec.rate * 0.5) : null };
    });
    console.log("EARS " + name + " " + JSON.stringify(rows));
    writeFileSync(info.outputPath(`${name}-sound.json`), JSON.stringify({ rate: rec.rate, rows }, null, 2));
    const total = rec.chunks.reduce((s, c) => s + c.d.length, 0);
    const buf = Buffer.alloc(44 + total * 2);
    buf.write("RIFF", 0);
    buf.writeUInt32LE(36 + total * 2, 4);
    buf.write("WAVEfmt ", 8);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(rec.rate || 44100, 24);
    buf.writeUInt32LE((rec.rate || 44100) * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write("data", 36);
    buf.writeUInt32LE(total * 2, 40);
    let o = 44;
    for (const c of rec.chunks) for (const v of c.d) (buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), o), (o += 2));
    writeFileSync(info.outputPath(`${name}.wav`), buf);
    return rows;
  }
}

export async function cold(page: Page, info: TestInfo) {
  await page.addInitScript(tap);
  await page.goto("/");
  await expect(page.getByTestId("blurb")).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.mouse.click(6, 790);
  await page.keyboard.type("moon", { delay: 140 });
  await page.waitForTimeout(900);
  for (let i = 0; i < 8 && !page.url().includes("/moon"); i++) {
    const b = await page.getByTestId("moon").first().boundingBox();
    if (!b) break;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.mouse.down();
    await page.waitForTimeout(80);
    await page.mouse.up();
    await page.waitForTimeout(600);
  }
  await expect(page).toHaveURL(/\/moon$/, { timeout: 20_000 });
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 90_000 });
  await page.waitForTimeout(2500);
  const hand = await Hand.on(page, info);
  return { hand, map: await hand.map(), ears: new Ears(page) };
}

export const world = (page: Page) => page.getByTestId("moon-world");
export const fired = (page: Page) => page.evaluate(() => ((window as unknown as { __sfx?: { fired: string[] } }).__sfx?.fired ?? []).slice());

export async function walkFor(hand: Hand, ms: number) {
  await hand.stick(0.9);
  await hand.page.waitForTimeout(ms);
  await hand.stick(0);
}

