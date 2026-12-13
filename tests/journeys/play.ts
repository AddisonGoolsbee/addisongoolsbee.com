import { inflateSync } from "node:zlib";
import { test as base, expect, type Page } from "@playwright/test";

const RAD_PER_PX = 0.0022;
const DEG = 1 / (RAD_PER_PX * (180 / Math.PI));

export type Player = ReturnType<typeof player>;

export const test = base.extend<{ play: Player }>({
  play: async ({ page }, use) => {
    if (!process.env.JOURNEY_CHROME) throw new Error("journeys need full Chrome for real pointer lock: set JOURNEY_CHROME (and JOURNEY_PRELOAD if it needs one); chrome-headless-shell never turns the view");
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(`console.error: ${m.text()}`);
    });
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    await use(player(page));
    expect(problems, "console errors during the journey").toEqual([]);
  },
});

export { expect };

export function player(page: Page) {
  let mouse = { x: 640, y: 400 };
  const sleep = (ms: number) => page.waitForTimeout(ms);
  const p = {
    page,
    sleep,
    async move(x: number, y: number) {
      await page.mouse.move(x, y, { steps: Math.max(4, Math.round(Math.hypot(x - mouse.x, y - mouse.y) / 12)) });
      mouse = { x, y };
    },
    async click(x: number, y: number) {
      await p.move(x, y);
      await sleep(100);
      await page.mouse.down();
      await sleep(90);
      await page.mouse.up();
    },
    async clickIn(testid: string) {
      const box = await page.getByTestId(testid).first().boundingBox();
      if (!box) throw new Error(`${testid} has no box`);
      await p.click(box.x + box.width / 2, box.y + box.height / 2);
    },
    async type(text: string) {
      await page.keyboard.type(text, { delay: 110 });
    },
    async hold(keys: string | string[], ms: number) {
      const list = ([] as string[]).concat(keys);
      for (const k of list) await page.keyboard.down(k);
      await sleep(ms);
      for (const k of list.reverse()) await page.keyboard.up(k);
    },
    async look(dxDeg: number, dyDeg: number, ms = 400) {
      const steps = Math.max(6, Math.round(Math.max(Math.abs(dxDeg), Math.abs(dyDeg)) / 6));
      for (let i = 0; i < steps; i++) {
        mouse = { x: mouse.x + (dxDeg * DEG) / steps, y: mouse.y - (dyDeg * DEG) / steps };
        await page.mouse.move(mouse.x, mouse.y);
        await sleep(ms / steps);
      }
    },
    async capture() {
      await p.click(640, 400);
      await expect.poll(() => page.evaluate(() => !!document.pointerLockElement), { message: "a click on a world captures the mouse" }).toBe(true);
    },
    async release() {
      await page.keyboard.press("Escape");
      await page.evaluate(() => document.exitPointerLock());
      await expect.poll(() => page.evaluate(() => !document.pointerLockElement)).toBe(true);
    },
    async pocket() {
      return page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "null") as { found: string[]; items: unknown[] } | null);
    },
    async moonPose() {
      return page.evaluate(() => {
        const ds = document.querySelector<HTMLElement>("[data-testid=moon-world]")?.dataset;
        if (!ds?.pos || !ds.look) return null;
        return { pos: ds.pos.split(" ").map(Number), fwd: ds.look.split(" ").map(Number) };
      });
    },
    async fresh() {
      const frame = () => page.evaluate(() => Number(document.querySelector<HTMLElement>("[data-testid=moon-world]")?.dataset.frame ?? 0));
      const f0 = await frame();
      await expect.poll(frame, { message: "the moon keeps drawing frames", timeout: 10_000 }).toBeGreaterThan(f0 + 1);
      const pose = await p.moonPose();
      if (!pose) throw new Error("no moon pose");
      return pose;
    },
    async hot() {
      return page.evaluate(() => document.querySelector<HTMLElement>("[data-testid=crosshair]")?.dataset.hot === "true");
    },
    async settle() {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished));
      });
      await sleep(1500);
    },
    async confettiPixels() {
      const img = decodePng(await page.screenshot());
      let n = 0;
      for (const [x0, y0, x1, y1] of [[1220, 90, 1280, 700], [540, 705, 1280, 800], [0, 0, 1280, 18]])
        for (let y = y0; y < y1; y += 2)
          for (let x = x0; x < x1; x += 2) {
            const i = (y * img.w + x) * img.bpp;
            const r = img.px[i], g = img.px[i + 1], b = img.px[i + 2];
            if (Math.max(r, g, b) > 120 && Math.max(r, g, b) - Math.min(r, g, b) > 90) n++;
          }
      return n;
    },
    async highFives(n: number) {
      const box = await page.getByRole("button", { name: "High five", exact: true }).boundingBox();
      if (!box) throw new Error("no High five button");
      await p.move(box.x + box.width / 2, box.y + box.height / 2);
      for (let i = 0; i < n; i++) {
        await page.mouse.down();
        await sleep(40);
        await page.mouse.up();
        await sleep(110);
      }
    },
    async goHomeByPill() {
      await p.release();
      const pill = page.getByRole("link", { name: /Home/ }).first();
      const box = await pill.boundingBox();
      if (!box) throw new Error("no Home pill");
      await p.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
    },
    async typeMoonAndFly() {
      await expect(page.getByRole("heading", { name: /My name is/ })).toBeVisible({ timeout: 30_000 });
      await sleep(1000);
      await p.click(6, 790);
      await p.type("moon");
      await sleep(800);
      for (let i = 0; i < 6 && !page.url().includes("/moon"); i++) {
        if (!(await page.getByTestId("moon").first().boundingBox())) break;
        await p.clickIn("moon");
        await sleep(900);
      }
      await expect(page).toHaveURL(/\/moon$/, { timeout: 15_000 });
      await expect(page.getByTestId("moon-canvas")).toBeVisible({ timeout: 30_000 });
      await sleep(7000);
    },
    async walkTo(target: number[], stop: number, maxMs = 60_000) {
      const t0 = Date.now();
      const a = await p.fresh();
      await p.look(30, 0, 300);
      const b = await p.fresh();
      await p.look(-30, 0, 300);
      const sign = Math.sign(dot(cross(a.fwd, b.fwd), norm(a.pos))) || 1;
      while (Date.now() - t0 < maxMs) {
        const pose = await p.fresh();
        const up = norm(pose.pos);
        const to = flatten(sub(target, pose.pos), up);
        const d = Math.hypot(...to);
        if (d < stop) return d;
        const f = norm(flatten(pose.fwd, up));
        const t = norm(to);
        const err = (Math.atan2(dot(cross(f, t), up), dot(f, t)) * 180) / Math.PI;
        if (Math.abs(err) > 6) await p.look(sign * err, 0, 350);
        await p.hold("KeyW", d < 3 ? 180 : Math.min(1500, d * 350));
      }
      throw new Error(`did not reach ${target} in ${maxMs} ms`);
    },
    async sweepForHot(yaw: [number, number], pitch: [number, number], step = 7) {
      await p.look(yaw[0], pitch[0], 300);
      let dir = 1;
      for (let q = pitch[0]; q <= pitch[1]; q += step) {
        const span = Math.round((yaw[1] - yaw[0]) / step);
        for (let i = 0; i <= span; i++) {
          if (await p.hot()) return true;
          if (i < span) {
            await p.look(dir * step, 0, 120);
            await sleep(100);
          }
        }
        dir = -dir;
        await p.look(0, step, 120);
      }
      return false;
    },
  };
  return p;
}

function decodePng(buf: Buffer) {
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

const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: number[]) => a.map((v) => v / Math.hypot(...a));
const flatten = (v: number[], up: number[]) => sub(v, up.map((u) => u * dot(v, up)));

export const MOON = {
  hatch: [19.08, 15.7, -26.24],
  pad: [-7.24, 35.1, -3.22],
  ropeFoot: [0, 10.4, -34.5],
};
