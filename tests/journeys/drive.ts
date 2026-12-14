import { mkdirSync } from "node:fs";
import type { CDPSession, Page, TestInfo } from "@playwright/test";

export type P = [number, number, number];
export const dot = (a: number[], b: number[]) => a.reduce((s, c, i) => s + c * b[i], 0);
export const sub = (a: number[], b: number[]) => a.map((c, i) => c - b[i]) as P;
export const add = (a: number[], b: number[], k = 1) => a.map((c, i) => c + b[i] * k) as P;
export const scale = (a: number[], k: number) => a.map((c) => c * k) as P;
export const norm = (a: number[]) => scale(a, 1 / Math.hypot(...a));
export const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] as P;
export const flat = (a: number[], up: number[]) => sub(a, scale(up, dot(a, up)));

const SPAN = 1.6;
const MOUSE = 0.0022;
const STICK: [number, number] = [90, 0];

export class Hand {
  private fingers = new Map<number, { x: number; y: number }>();
  private shot = 0;
  up: (pos: P) => P = (pos) => norm(pos);
  private keys = new Set<string>();
  private constructor(
    readonly page: Page,
    private cdp: CDPSession,
    private dir: string,
    readonly desk: boolean,
  ) {}

  static async on(page: Page, info: TestInfo) {
    const dir = info.outputPath("frames");
    mkdirSync(dir, { recursive: true });
    const desk = !(await page.evaluate(() => navigator.maxTouchPoints > 0));
    const hand = new Hand(page, await page.context().newCDPSession(page), dir, desk);
    if (desk) {
      await page.mouse.move(hand.width / 2, hand.height / 2);
      await page.keyboard.down("KeyS");
      await page.waitForTimeout(40);
      await page.keyboard.up("KeyS");
      await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 10_000 });
    }
    return hand;
  }

  private mouse = { x: 0, y: 0 };
  private async key(code: string, on: boolean) {
    if (on === this.keys.has(code)) return;
    if (on) {
      this.keys.add(code);
      await this.page.keyboard.down(code);
    } else {
      this.keys.delete(code);
      await this.page.keyboard.up(code);
    }
  }

  get width() {
    return this.page.viewportSize()!.width;
  }
  get height() {
    return this.page.viewportSize()!.height;
  }

  private async send(type: "touchStart" | "touchMove" | "touchEnd", id: number, x: number, y: number) {
    if (type === "touchEnd") this.fingers.delete(id);
    else this.fingers.set(id, { x, y });
    const touchPoints = [...this.fingers].map(([fid, p]) => ({ id: fid, ...p }));
    // CDP ends every finger on touchEnd; lifting one of several is a touchMove without it
    await this.cdp.send("Input.dispatchTouchEvent", { type: type === "touchEnd" && touchPoints.length ? "touchMove" : type, touchPoints });
  }

  async state() {
    return this.page.getByTestId("moon-world").evaluate((el) => ({ ...(el as HTMLElement).dataset }) as Record<string, string>);
  }
  async vec(key: "pos" | "look") {
    return (await this.state())[key].split(" ").map(Number) as P;
  }
  async lift() {
    const pos = await this.vec("pos");
    return this.page.evaluate(async (p) => {
      const path = "/src/worlds/moon/terrain.ts";
      const t = await import(/* @vite-ignore */ path);
      const n = Math.hypot(...p);
      return n - t.surfaceRadius(p.map((c: number) => c / n));
    }, pos);
  }

  async snap(name: string) {
    await this.page.screenshot({ path: `${this.dir}/${String(++this.shot).padStart(3, "0")}-${name}.png` });
  }

  async steer(yaw: number) {
    const dx = -yaw / MOUSE;
    const steps = Math.max(1, Math.ceil(Math.abs(dx) / 150));
    if (!this.mouse.x) this.mouse = { x: this.width / 2, y: this.height / 2 };
    for (let i = 0; i < steps; i++) {
      this.mouse = { x: this.mouse.x + dx / steps, y: this.mouse.y };
      await this.page.mouse.move(this.mouse.x, this.mouse.y);
    }
  }

  async turn(yaw: number, pitch = 0) {
    if (this.desk) {
      const dx = -yaw / MOUSE;
      const dy = -pitch / MOUSE;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 30));
      if (!this.mouse.x) this.mouse = { x: this.width / 2, y: this.height / 2 };
      for (let i = 0; i < steps; i++) {
        this.mouse = { x: this.mouse.x + dx / steps, y: this.mouse.y + dy / steps };
        await this.page.mouse.move(this.mouse.x, this.mouse.y);
        await this.page.waitForTimeout(16);
      }
      return;
    }
    const rate = SPAN / this.width;
    let px = -yaw / rate;
    let py = -pitch / rate;
    while (Math.hypot(px, py) >= 1) {
      const k = Math.min(1, 160 / Math.hypot(px, py));
      await this.drag(px * k, py * k);
      px -= px * k;
      py -= py * k;
    }
  }

  private async drag(px: number, py: number) {
    const len = Math.hypot(px, py);
    const steps = Math.max(1, Math.ceil(len / 20));
    const begun = Date.now();
    let x = this.width * 0.75 - px / 2;
    let y = this.height * 0.4 - py / 2;
    await this.send("touchStart", 2, x, y);
    for (let i = 0; i < steps; i++) {
      x += px / steps;
      y += py / steps;
      await this.send("touchMove", 2, x, y);
      await this.page.waitForTimeout(16);
    }
    if (len < 14) await this.page.waitForTimeout(Math.max(0, 400 - (Date.now() - begun)));
    await this.send("touchEnd", 2, x, y);
  }

  private origin = 0;
  async stick(forward: number, side = 0) {
    if (this.desk) {
      await this.key("KeyW", forward > 0.1);
      await this.key("KeyS", forward < -0.1);
      await this.key("ShiftLeft", forward > 0.95);
      await this.key("KeyA", side < -0.3);
      await this.key("KeyD", side > 0.3);
      return;
    }
    const bx = STICK[0] - this.origin * 30;
    const by = this.height - 150 - this.origin * 120;
    const held = this.fingers.get(1);
    if (forward === 0 && side === 0) {
      if (held) await this.send("touchEnd", 1, held.x, held.y);
      return;
    }
    if (!held) await this.send("touchStart", 1, bx, by);
    await this.send("touchMove", 1, bx + side * 60, by - forward * 60);
  }

  async regrip() {
    await this.stick(0);
    if (this.desk) return;
    this.origin = (this.origin + 1) % 3;
  }

  async jump(hold = 160) {
    if (this.desk) {
      await this.page.keyboard.down("Space");
      await this.page.waitForTimeout(hold);
      await this.page.keyboard.up("Space");
      return;
    }
    const b = (await this.page.getByTestId("touch-jump").boundingBox())!;
    await this.send("touchStart", 4, b.x + b.width / 2, b.y + b.height / 2);
    await this.page.waitForTimeout(hold);
    await this.send("touchEnd", 4, b.x + b.width / 2, b.y + b.height / 2);
  }

  async circle(r: number, turns: number, at?: [number, number]) {
    const n = Math.round(36 * turns);
    if (this.desk) {
      if (!this.mouse.x) this.mouse = { x: this.width / 2, y: this.height / 2 };
      const o = { ...this.mouse };
      await this.page.mouse.down();
      for (let i = 1; i <= n; i++) {
        const a = (i / 36) * Math.PI * 2;
        this.mouse = { x: o.x + r * Math.cos(a) - r, y: o.y + r * Math.sin(a) };
        await this.page.mouse.move(this.mouse.x, this.mouse.y);
        await this.page.waitForTimeout(16);
      }
      await this.page.mouse.up();
      return;
    }
    const [x, y] = at ?? [this.width / 2, this.height / 2];
    await this.send("touchStart", 6, x, y);
    for (let i = 1; i <= n; i++) {
      const a = (i / 36) * Math.PI * 2;
      await this.send("touchMove", 6, x + r * Math.cos(a) - r, y + r * Math.sin(a));
      await this.page.waitForTimeout(16);
    }
    await this.send("touchEnd", 6, x, y);
  }

  async tap(x = this.width / 2, y = this.height / 2) {
    if (this.desk) {
      await this.page.mouse.down();
      await this.page.waitForTimeout(80);
      await this.page.mouse.up();
      return;
    }
    await this.send("touchStart", 3, x, y);
    await this.page.waitForTimeout(80);
    await this.send("touchEnd", 3, x, y);
  }

  async errors(target: P) {
    const pos = await this.vec("pos");
    const look = await this.vec("look");
    const up = this.up(pos);
    const f = norm(flat(look, up));
    const to = flat(sub(target, pos), up);
    const t = norm(to);
    return {
      pos,
      up,
      yaw: Math.atan2(dot(cross(f, t), up), dot(f, t)),
      pitch: Math.asin(Math.max(-1, Math.min(1, dot(look, up)))),
      dist: Math.hypot(...to),
    };
  }

  async face(target: P, pitch?: number, tol = 0.06) {
    for (let k = 0; k < 6; k++) {
      const e = await this.errors(target);
      const dp = pitch === undefined ? 0 : pitch - e.pitch;
      if (Math.abs(e.yaw) < tol && Math.abs(dp) < tol) return;
      await this.turn(e.yaw, dp);
      await this.page.waitForTimeout(80);
    }
  }

  async walkTo(target: P, within: number, o: { limit?: number; run?: boolean; hop?: boolean } = {}) {
    const start = Date.now();
    let mark = { pos: await this.vec("pos"), at: Date.now() };
    try {
      let stalls = 0;
      while (Date.now() - start < (o.limit ?? 60_000)) {
        const e = await this.errors(target);
        if (e.dist < within) return true;
        const speed = e.dist < 2.5 ? 0.5 : o.run ? 1 : 0.9;
        if (Math.abs(e.yaw) > 0.5) {
          await this.stick(this.desk ? 0 : 0.2);
          await this.turn(e.yaw, 0);
        } else if (Math.abs(e.yaw) > 0.08) await this.turn(e.yaw, 0);
        await this.stick(speed);
        if (this.desk && e.dist < 2.5) {
          await this.page.waitForTimeout(110);
          await this.stick(0);
        }
        if (o.hop) await this.jump();
        if (Date.now() - mark.at > 2000) {
          if (process.env.WALK_LOG) console.log("WALK", ((Date.now() - start) / 1000).toFixed(0), e.dist.toFixed(1), e.yaw.toFixed(2), e.pos.join(" "), Math.hypot(...e.pos).toFixed(2), (await this.state()).grounded);
          if (Math.hypot(...sub(e.pos, mark.pos)) < 0.5) {
            stalls++;
            if (stalls % 2 === 0) await this.regrip();
            await this.jump();
            await this.stick(1, (Math.random() < 0.5 ? -1 : 1) * 0.8);
            await this.page.waitForTimeout(700);
          } else stalls = 0;
          mark = { pos: e.pos, at: Date.now() };
        }
        await this.page.waitForTimeout(e.dist < 2.5 ? 60 : 120);
      }
      return false;
    } finally {
      await this.stick(0);
    }
  }

  async sweepFor(hover: RegExp, pitches = [-0.5, -0.2, 0.1, 0.4]) {
    for (const p of pitches) {
      const now = (await this.errors(add(await this.vec("pos"), await this.vec("look")))).pitch;
      await this.turn(0, p - now);
      for (let i = 0; i < 22; i++) {
        if (hover.test((await this.state()).hover)) return true;
        await this.turn(0.3, 0);
        await this.page.waitForTimeout(90);
      }
    }
    return hover.test((await this.state()).hover);
  }

  async gold(): Promise<{ share: number; x: number; y: number }> {
    const png = (await this.page.screenshot({ type: "png" })).toString("base64");
    return this.page.evaluate(async (data) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      const { data: px, width, height } = g.getImageData(0, 0, img.width, img.height);
      let n = 0;
      let sx = 0;
      let sy = 0;
      for (let y = 0; y < height; y += 2)
        for (let x = 0; x < width; x += 2) {
          const i = (y * width + x) * 4;
          const [r, gg, b] = [px[i], px[i + 1], px[i + 2]];
          if (r > 150 && gg > 100 && r - b > 80 && r >= gg && gg - b > 30) {
            n++;
            sx += x;
            sy += y;
          }
        }
      const total = (width * height) / 4;
      return { share: n / total, x: n ? sx / n / width : 0.5, y: n ? sy / n / height : 0.5 };
    }, png);
  }

  async map() {
    return this.page.evaluate(async () => {
      const [t, v, m] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts", "/src/worlds/moon/moonlet.ts"].map((p) => import(/* @vite-ignore */ p)));
      const at = (d: number[]) => v.scale(v.normalize(d), t.surfaceRadius(v.normalize(d)));
      const R = t.RADIUS;
      const hengeUp = v.normalize(t.HENGE);
      const fwd = v.anyPerpendicular(hengeUp);
      const towers = [0, 1, 2, 3, 4, 5, 6].map((i) => at(v.surfacePoint(t.HENGE, v.rotateAround(fwd, hengeUp, (i / 7) * Math.PI * 2), 4.4 / R)));
      return {
        spawn: at(t.SPAWN),
        dip: at(t.DIP),
        step: at(v.surfacePoint(t.DIP, m.MOONLET_SIDE, m.MOONLET.step / R)),
        hatch: at(t.HATCH),
        dust: at(t.DUST),
        henge: at(t.HENGE),
        towers,
        feet: t.ROPE_FEET.map(at),
        rock: at(v.surfacePoint(t.SPAWN, v.rotateAround(t.SPAWN_HEADING, t.SPAWN, -0.35), 4 / R)),
        rock2: at(v.surfacePoint(t.SPAWN, v.rotateAround(t.SPAWN_HEADING, t.SPAWN, 1.6), 3.5 / R)),
      };
    }) as Promise<{ spawn: P; dip: P; step: P; hatch: P; dust: P; henge: P; towers: P[]; feet: P[]; rock: P; rock2: P }>;
  }
}

export const found = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []) as string[]);
export const items = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").items ?? []) as string[]);
