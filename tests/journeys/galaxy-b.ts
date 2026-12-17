import { expect, type Page } from "@playwright/test";
import type { Player } from "./play";

export type V = [number, number, number];
const dot = (a: number[], b: number[]) => a.reduce((s, c, i) => s + c * b[i], 0);
const sub = (a: number[], b: number[]) => a.map((c, i) => c - b[i]) as V;
const scale = (a: number[], k: number) => a.map((c) => c * k) as V;
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] as V;
const flat = (a: number[], up: number[]) => sub(a, scale(up, dot(a, up)));
const len = (a: number[]) => Math.hypot(...a);
const CARRY = 0.3;
const REACH = 0.85;
const GLIDE = 0.2;

interface Far {
  id: string;
  ahead: number;
  right: number;
  above: number;
}

export interface Seen {
  planets: Far[];
  checkpoints: Far[];
  t: number;
  planet: string;
  grounded: boolean;
  pos: V;
  up: V;
  lit: string[];
  deaths: number;
  checkpoint: string;
  events: string[];
  speed: { ground: number; vertical: number };
}

export function galaxy(page: Page, play: Player) {
  let turnSign = 0;
  let marks: Record<string, V> = {};
  let anchors: V[] = [];
  const seen = async () => {
    const s = (await page.evaluate(() => (window as unknown as { __galaxy: { observe(): Seen } }).__galaxy.observe())) as Seen;
    for (const e of s.events) if (e.startsWith("died:")) console.log("event", e, "at", JSON.stringify(s.pos));
    return s;
  };
  const g = {
    seen,
    async open(spot: string) {
      await page.goto("/");
      await page.evaluate(() => {
        localStorage.removeItem("galaxy:v1");
        sessionStorage.removeItem("galaxy:here");
      });
      await page.goto("/galaxy");
      const world = page.getByTestId("galaxy-world");
      await expect(world).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
      await expect(world).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
      await page.waitForFunction(() => !!(window as unknown as { __galaxy?: unknown }).__galaxy);
      await play.capture();
      await page.evaluate((s) => (window as unknown as { __galaxy: { stand(s: string): void } }).__galaxy.stand(s), spot);
      await g.game(0.9);
    },
    async points<T>(module: string, expr: string) {
      return page.evaluate(
        async ([m, e]) => {
          const mod = await import(/* @vite-ignore */ m);
          const out = new Function("mod", `return (${e});`)(mod);
          const plain = (x: unknown): unknown => (x && typeof x === "object" && "x" in x && "y" in x && "z" in x ? [(x as { x: number }).x, (x as { y: number }).y, (x as { z: number }).z] : Array.isArray(x) ? x.map(plain) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)])) : x);
          return plain(out);
        },
        [module, expr],
      ) as Promise<T>;
    },
    mark(m: Record<string, V>, fixed: V[] = []) {
      marks = m;
      anchors = fixed;
    },
    async heading(s: Seen) {
      const centers = await g.points<Record<string, V>>("/src/worlds/galaxy/planets/index.ts", "Object.fromEntries(mod.PLANETS.map((p) => [p.id, p.center]))");
      let best: V | null = null;
      let reach = 0;
      for (const q of [...s.planets.filter((x) => x.id !== s.planet).map((x) => ({ ...x, at: centers[x.id], min: 8 })), ...s.checkpoints.map((x) => ({ ...x, at: marks[x.id], min: 3 }))]) {
        const c = q.at;
        if (!c) continue;
        const d = flat(sub(c, s.pos), s.up);
        const n = len(d);
        if (n < q.min || n < reach) continue;
        const e1 = scale(d, 1 / n);
        const e2 = cross(s.up, e1);
        const f = e1.map((x, i) => (q.ahead * x + q.right * e2[i]) / n) as V;
        best = scale(f, 1 / len(f));
        reach = n;
      }
      if (best) return best;
      if (anchors.length) {
        const seenFrom = await page.evaluate((ps) => ps.map((p) => (window as unknown as { __galaxy: { where(p: V): { ahead: number; right: number } } }).__galaxy.where(p)), anchors);
        for (const [i, at] of anchors.entries()) {
          const d = flat(sub(at, s.pos), s.up);
          const n = len(d);
          if (n < 3 || n < reach) continue;
          const e1 = scale(d, 1 / n);
          const e2 = cross(s.up, e1);
          const f = e1.map((x, j) => (seenFrom[i].ahead * x + seenFrom[i].right * e2[j]) / n) as V;
          best = scale(f, 1 / len(f));
          reach = n;
        }
        if (best) return best;
      }
      const before = s.pos;
      await page.keyboard.down("KeyW");
      await g.game(0.22);
      await page.keyboard.up("KeyW");
      await g.game(0.06);
      const after = await seen();
      const step = flat(sub(after.pos, before), after.up);
      if (len(step) < 0.05) throw new Error(`no far planet and no step to read the heading from at ${JSON.stringify(s.pos)}`);
      return scale(step, 1 / len(step));
    },
    async calibrate() {
      const s0 = await seen();
      const h0 = await g.heading(s0);
      await g.turn(30, 0.08);
      const s1 = await seen();
      const h1 = await g.heading(s1);
      turnSign = Math.sign(dot(cross(h0, h1), s0.up)) || 1;
      await g.turn(-30);
    },
    async face(target: V) {
      if (!turnSign) await g.calibrate();
      let s = await seen();
      for (let i = 0; i < 3; i++) {
        const f = flat(await g.heading(s), s.up);
        const to = flat(sub(target, s.pos), s.up);
        const err = (Math.atan2(dot(cross(f, to), s.up), dot(f, to)) * 180) / Math.PI;
        if (Math.abs(err) < 2.5 || len(to) < 0.3) break;
        await g.turn(turnSign * err);
        s = await seen();
      }
      const to = flat(sub(target, s.pos), s.up);
      return { s, d: len(to), above: dot(sub(target, s.pos), s.up) };
    },
    async walk(target: V, o: { near?: number; maxMs?: number; run?: boolean; pulse?: number; glide?: boolean; trace?: boolean } = {}) {
      const near = o.near ?? 0.5;
      const t0 = (await seen()).t;
      for (;;) {
        const s0 = await seen();
        if (s0.t - t0 >= (o.maxMs ?? 30_000) / 1000) break;
        if (len(flat(sub(target, s0.pos), s0.up)) < near && Math.abs(dot(sub(target, s0.pos), s0.up)) < 1) return true;
        const { d, above } = await g.face(target);
        if (d < near && Math.abs(above) < 1) return true;
        const a = await seen();
        if (o.trace) console.log("  walk", JSON.stringify(a.pos.map((c, i) => Math.round((c - target[i]) * 10) / 10)), a.grounded, "t", a.t);
        if (o.glide) await g.glide(target);
        else await g.press(o.run ? ["KeyW", "ShiftLeft"] : ["KeyW"], (o.pulse ? Math.min(o.pulse, Math.max(50, d * 90)) : Math.max(90, Math.min(700, d * 150))) / 1000);
        if (o.pulse) await g.game(0.12);
        const b = await seen();
        if (b.deaths > a.deaths) {
          console.log("walk died", JSON.stringify(b.pos), "toward", JSON.stringify(target));
          return false;
        }
      }
      const s = await seen();
      console.log("walk timed out at", JSON.stringify(s.pos), "up", JSON.stringify(s.up), "toward", JSON.stringify(target), "left", len(flat(sub(target, s.pos), s.up)).toFixed(2));
      return false;
    },
    async glide(target: V) {
      const ahead = await page.evaluate(
        ([p, stop]) =>
          new Promise<number>((done) => {
            const where = () => (window as unknown as { __galaxy: { where(p: V): { ahead: number } } }).__galaxy.where(p).ahead;
            const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyW" }));
            let last = where();
            let frames = 0;
            key("keydown");
            const frame = () => {
              const a = where();
              if (a - Math.max(0, last - a) <= stop || ++frames > 300) {
                key("keyup");
                done(a);
              } else {
                last = a;
                requestAnimationFrame(frame);
              }
            };
            requestAnimationFrame(frame);
          }),
        [target, GLIDE] as const,
      );
      await g.game(0.15);
      const e = await seen();
      console.log("glided", len(flat(sub(target, e.pos), e.up)).toFixed(2), "from target, above", dot(sub(e.pos, target), e.up).toFixed(2), "released", ahead.toFixed(2), "ahead", "deaths", e.deaths);
    },
    async jumpTo(target: V, o: { hold?: number; lead?: number; maxMs?: number; run?: boolean; stop?: number; fast?: boolean; next?: V; trace?: boolean } = {}) {
      const lives = (await seen()).deaths;
      if (!o.fast) await g.face(target);
      await page.keyboard.down("KeyW");
      if (o.run) await page.keyboard.down("ShiftLeft");
      await g.game((o.lead ?? 120) / 1000);
      await page.keyboard.down("Space");
      await g.game((o.hold ?? 350) / 1000);
      await page.keyboard.up("Space");
      const t0 = (await seen()).t;
      let left = false;
      let peak = -Infinity;
      let closest = Infinity;
      let steering = true;
      let brake = -1;
      let aimed = !o.next;
      let s = await seen();
      while (s.t - t0 < (o.maxMs ?? 2500) / 1000) {
        if (s.deaths > lives) {
          await page.keyboard.up("KeyW");
          await page.keyboard.up("ShiftLeft");
          await page.keyboard.up("KeyS");
          console.log("jump died", JSON.stringify(s.pos), "toward", JSON.stringify(target), "deaths", s.deaths);
          return s;
        }
        peak = Math.max(peak, dot(sub(s.pos, target), s.up));
        if (o.trace) console.log("  trace", "d", len(flat(sub(target, s.pos), s.up)).toFixed(2), "h", dot(sub(s.pos, target), s.up).toFixed(2), s.grounded, "t", s.t);
        if (!s.grounded) left = true;
        const d = len(flat(sub(target, s.pos), s.up));
        if (left && s.grounded) break;
        if (steering && (d < (o.stop ?? 0.6) || d > closest + 0.15)) {
          steering = false;
          await page.keyboard.up("KeyW");
          await page.keyboard.up("ShiftLeft");
          if (s.speed.ground > 2.5) {
            brake = s.t;
            await page.keyboard.down("KeyS");
          }
        }
        if (brake >= 0 && s.t - brake > 0.15) {
          brake = -1;
          await page.keyboard.up("KeyS");
        }
        closest = Math.min(closest, d);
        if (!steering && !aimed && left && brake < 0) {
          aimed = true;
          if (o.trace) console.log("  aim in the air at t", s.t);
          await g.face(o.next!);
        }
        await play.sleep(30);
        s = await seen();
      }
      await page.keyboard.up("KeyW");
      await page.keyboard.up("ShiftLeft");
      await page.keyboard.up("KeyS");
      if (!aimed) await g.face(o.next!);
      s = await seen();
      console.log("landed", len(sub(target, s.pos)).toFixed(2), "from target, above", dot(sub(s.pos, target), s.up).toFixed(2), "deaths", s.deaths, "took", (s.t - t0).toFixed(2), "s game", "peak", peak.toFixed(2));
      return s;
    },
    async dash(target: V, o: { jumpAt: number; stop?: number; run?: boolean; maxMs?: number }) {
      await page.keyboard.down("KeyW");
      if (o.run) await page.keyboard.down("ShiftLeft");
      const t0 = Date.now();
      let jumped = false;
      let left = false;
      let closest = Infinity;
      while (Date.now() - t0 < (o.maxMs ?? 3000)) {
        const s = await seen();
        const d = len(flat(sub(target, s.pos), s.up));
        if (!jumped && d < o.jumpAt) {
          jumped = true;
          await page.keyboard.down("Space");
          setTimeout(() => void page.keyboard.up("Space"), 300);
        }
        if (!s.grounded) left = true;
        if (left && s.grounded) break;
        if (d < (o.stop ?? 0.5) || d > closest + 0.15) {
          await page.keyboard.up("KeyW");
          await page.keyboard.up("ShiftLeft");
        }
        closest = Math.min(closest, d);
        await play.sleep(15);
      }
      await page.keyboard.up("KeyW");
      await page.keyboard.up("ShiftLeft");
      const s = await seen();
      console.log("dashed to", len(sub(target, s.pos)).toFixed(2), "from target, deaths", s.deaths);
      return s;
    },
    async hop(target: V, o: { hold?: number; lead?: number; run?: boolean; tries?: number; stop?: number } = {}) {
      let s = await seen();
      for (let i = 0; i < (o.tries ?? 3); i++) {
        s = await g.jumpTo(target, o);
        if (s.grounded && len(flat(sub(target, s.pos), s.up)) < 1.2 && Math.abs(dot(sub(target, s.pos), s.up)) < 0.5) return s;
        if (s.deaths) return s;
      }
      return s;
    },
    async climb(target: V, hold: number) {
      const { s: s0 } = await g.face(target);
      let s = s0;
      const t0 = s.t;
      await page.keyboard.down("Space");
      let space = true;
      let forward = false;
      let done = false;
      let left = false;
      let last = s.t;
      let release = "";
      while (s.t - t0 < 2.5 && s.deaths === s0.deaths && !(left && s.grounded)) {
        if (space && s.t - t0 >= hold) {
          space = false;
          await page.keyboard.up("Space");
        }
        if (!s.grounded) left = true;
        const d = len(flat(sub(target, s.pos), s.up));
        const lag = s.speed.ground * Math.max(s.t - last, 1 / 60);
        if (!forward && !done && dot(sub(s.pos, target), s.up) > 0) {
          forward = true;
          await page.keyboard.down("KeyW");
        }
        if (forward && d <= Math.min(REACH, CARRY + lag)) {
          forward = false;
          done = true;
          release = `released at ${d.toFixed(2)} lag ${lag.toFixed(2)}`;
          await page.keyboard.up("KeyW");
        }
        last = s.t;
        await page.waitForFunction((t) => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t) > t, s.t, { timeout: 30_000, polling: "raf" });
        s = await seen();
      }
      await page.keyboard.up("KeyW");
      await page.keyboard.up("Space");
      console.log("climbed", len(sub(target, s.pos)).toFixed(2), "from target, flat", len(flat(sub(target, s.pos), s.up)).toFixed(2), "above", dot(sub(s.pos, target), s.up).toFixed(2), "deaths", s.deaths, release);
      return s;
    },
    async course(list: V[], o: { hold?: number; near?: number } = {}) {
      for (let n = 0; n < list.length * 2; n++) {
        const s = await seen();
        let at = -1;
        list.forEach((p, i) => {
          if (len(sub(p, s.pos)) < (o.near ?? 1.3)) at = i;
        });
        if (at === list.length - 1) return true;
        const before = s.deaths;
        const after = await g.climb(list[at + 1], (o.hold ?? 350) / 1000);
        if (after.deaths > before) return false;
      }
      return false;
    },
    async highJump(o: { back?: number; hold?: number } = {}) {
      await page.keyboard.down("KeyC");
      await play.sleep(120);
      await page.keyboard.down("Space");
      await play.sleep(o.hold ?? 450);
      await page.keyboard.up("Space");
      await page.keyboard.up("KeyC");
      if (o.back) await play.hold("KeyS", o.back);
    },
    async press(keys: string[], seconds: number) {
      for (const k of keys) await page.keyboard.down(k);
      await g.game(seconds);
      for (const k of [...keys].reverse()) await page.keyboard.up(k);
    },
    async turn(deg: number, settle = 0.05) {
      const n = Math.max(1, Math.ceil(Math.abs(deg) / 30));
      for (let i = 0; i < n; i++) {
        await play.look(deg / n, 0, 0);
        await g.game(i < n - 1 ? 1 / 60 : settle);
      }
    },
    async game(seconds: number) {
      const t0 = await page.evaluate(() => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t));
      await page.waitForFunction((end) => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t) >= end, t0 + seconds, { timeout: 30_000, polling: "raf" });
    },
    async until(fn: (s: Seen) => boolean, maxMs = 15_000) {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        const s = await seen();
        if (fn(s)) return s;
        await play.sleep(40);
      }
      return null;
    },
    async shot(path: string) {
      await page.screenshot({ path });
    },
  };
  return g;
}
