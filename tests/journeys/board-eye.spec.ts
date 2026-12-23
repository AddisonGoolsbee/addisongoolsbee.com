import { inflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import type { CDPSession, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { Hand } from "./drive";

const HFOV = 1.68;
const JUMP = Number(process.env.JUMP ?? 0.42);
const TRIES = Number(process.env.TRIES ?? 10);
const THROTTLE = Number(process.env.THROTTLE ?? 1);
// from the landing: turn, walk onto the furrow 2 m before its low point, face up the path
const PLAN = { turn: 0.639, walk: 3156, face: 0.959 };

type Eye = { width: number; x: number; y: number; share: number; ms: number };

function png(buf: Buffer) {
  let p = 8;
  let w = 0;
  let h = 0;
  let ct = 0;
  const idat: Buffer[] = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString("ascii", p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      ct = data[9];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      let v = raw[y * (stride + 1) + 1 + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const q = a + b - c;
        const pa = Math.abs(q - a);
        const pb = Math.abs(q - b);
        const pc = Math.abs(q - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + x] = v & 255;
    }
  }
  return { w, h, bpp, px };
}

async function look(cdp: CDPSession, page: Page): Promise<Eye> {
  const t0 = Date.now();
  const { width, height } = page.viewportSize()!;
  const shot = await cdp.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width, height, scale: 0.25 } });
  const img = png(Buffer.from(shot.data, "base64"));
  const cols = new Uint16Array(img.w);
  let n = 0;
  let sx = 0;
  for (let y = Math.floor(img.h * 0.08); y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (x > img.w * 0.78 && y > img.h * 0.55) continue;
      const i = (y * img.w + x) * img.bpp;
      const r = img.px[i];
      const g = img.px[i + 1];
      const b = img.px[i + 2];
      if (r > 105 && g > 75 && b < r * 0.55 && g > r * 0.55 && g <= r * 1.05) {
        cols[x]++;
        n++;
        sx += x;
      }
    }
  let best = 0;
  let end = 0;
  let run = 0;
  let gap = 0;
  for (let c = 0; c < img.w; c++) {
    if (cols[c] > 1) {
      run += gap + 1;
      gap = 0;
      if (run > best) {
        best = run;
        end = c;
      }
    } else if (run && gap < 2) gap++;
    else {
      run = 0;
      gap = 0;
    }
  }
  let rx = 0;
  let ry = 0;
  let rn = 0;
  for (let y = Math.floor(img.h * 0.08); y < img.h; y++)
    for (let x = end - best + 1; x <= end; x++) {
      if (x > img.w * 0.78 && y > img.h * 0.55) continue;
      const i = (y * img.w + x) * img.bpp;
      const r = img.px[i];
      const g = img.px[i + 1];
      const b = img.px[i + 2];
      if (r > 105 && g > 75 && b < r * 0.55 && g > r * 0.55 && g <= r * 1.05) {
        rx += x;
        ry += y;
        rn++;
      }
    }
  return { width: best / img.w, x: rn ? rx / rn / img.w : sx / Math.max(1, n) / img.w, y: rn ? ry / rn / img.h : 0.5, share: n / (img.w * img.h), ms: Date.now() - t0 };
}

test.use({ viewport: { width: 1280, height: 800 } });

test("board the moonlet by eye, screenshots only", async ({ context }, info) => {
  test.setTimeout(TRIES * 240_000);
  const rows: Record<string, unknown>[] = [];
  for (let k = 0; k < TRIES; k++) {
    const page = await context.newPage();
    await page.goto("/moon");
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 120_000 });
    await page.waitForTimeout(1500);
    const hand = await Hand.on(page, info);
    const cdp = await context.newCDPSession(page);
    if (THROTTLE > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
    const snap = (name: string) => page.screenshot({ path: info.outputPath(`try-${k}-${name}.png`) });
    await hand.turn(PLAN.turn, 0);
    await hand.stick(0.9);
    await page.waitForTimeout(PLAN.walk);
    await hand.stick(0);
    await page.waitForTimeout(500);
    await hand.turn(PLAN.face, 0);
    await snap("waiting");
    const fps = await page.evaluate(() => new Promise<number>((done) => {
      let n = 0;
      const t0 = performance.now();
      const tick = () => (performance.now() - t0 < 1000 ? (n++, requestAnimationFrame(tick)) : done(n));
      requestAnimationFrame(tick);
    }));
    if (k % 2 === 1) await page.waitForTimeout(24_000);
    const t0 = Date.now();
    const widths: number[] = [];
    let e = await look(cdp, page);
    let jumped = 0;
    while (Date.now() - t0 < 75_000) {
      e = await look(cdp, page);
      widths.push(e.width);
      const growing = widths.length > 2 && e.width > widths[widths.length - 3] + 0.004;
      if (e.width >= JUMP && growing) {
        await hand.jump(120);
        jumped = Date.now() - t0;
        break;
      }
      if (e.width > 0.02 && e.width < 0.9) await hand.turn((0.5 - e.x) * HFOV * 0.5, 0);
    }
    let rode = false;
    for (let i = 0; i < 20 && !rode; i++) {
      if ((await hand.state()).riding === "true") rode = true;
      else await page.waitForTimeout(150);
    }
    let claimed = false;
    if (rode) {
      await page.keyboard.down("KeyE");
      await page.waitForTimeout(80);
      await page.keyboard.up("KeyE");
      await page.waitForTimeout(600);
      claimed = (await hand.state()).flag === "moonlet";
    }
    await snap(rode ? "riding" : "missed");
    const row = { try: k, throttle: THROTTLE, fps, jumpedAt: +(jumped / 1000).toFixed(1), jumpWidth: +e.width.toFixed(2), rode, claimed, eyeMs: e.ms };
    console.log("BOARD", JSON.stringify(row));
    rows.push(row);
    await cdp.detach();
    await page.close();
  }
  const rode = rows.filter((r) => r.rode).length;
  console.log("BOARD total", rode, "of", rows.length);
  writeFileSync(info.outputPath("board.json"), JSON.stringify({ rode, rows }, null, 2));
  expect(rows.length).toBe(TRIES);
});
