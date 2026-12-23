import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { galaxy, type V } from "./galaxy-b";
import { player } from "./play";

type P = number[];
type Where = { distance: number; ahead: number; right: number; above: number };

type Hooked = { __galaxy: { where(p: P): Where; start(planet: string): unknown; observe(): Record<string, unknown>; beacon(id: string): P } };

const OUT = process.env.PLAY_OUT ?? "/tmp/galaxy-c-play";
const NUDGE = { press: 0.06, settle: 0.12 };

class Pilot {
  keys = new Set<string>();
  mx = 640;
  my = 400;
  perPx = 0.0022;
  shots = 0;
  log: string[] = [];
  constructor(
    readonly page: Page,
    readonly name: string,
  ) {
    mkdirSync(`${OUT}/${name}`, { recursive: true });
  }
  async open() {
    const page = this.page;
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.removeItem("galaxy:v1");
      sessionStorage.removeItem("galaxy:here");
    });
    await page.goto("/galaxy");
    await expect(page.getByTestId("galaxy-world")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    await page.waitForFunction(() => !!(window as unknown as Hooked).__galaxy);
    await expect(page.getByTestId("galaxy-world")).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
    await page.mouse.move(this.mx, this.my);
    await this.tap("KeyS", 60);
    await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 10_000 });
  }
  async start(planet: string) {
    await this.page.evaluate((p) => (window as unknown as Hooked).__galaxy.start(p), planet);
    await this.game(0.8);
  }
  data() {
    return this.page.getByTestId("galaxy-world").evaluate((el) => ({ ...(el as HTMLElement).dataset }) as Record<string, string>);
  }
  where(p: P) {
    return this.page.evaluate((q) => (window as unknown as Hooked).__galaxy.where(q), p);
  }
  wait(ms: number) {
    return this.page.waitForTimeout(ms);
  }
  async key(code: string, on: boolean) {
    if (on === this.keys.has(code)) return;
    if (on) {
      this.keys.add(code);
      await this.page.keyboard.down(code);
    } else {
      this.keys.delete(code);
      await this.page.keyboard.up(code);
    }
  }
  async tap(code: string, ms: number) {
    await this.page.keyboard.down(code);
    await this.wait(ms);
    await this.page.keyboard.up(code);
  }
  async still() {
    for (const k of [...this.keys]) await this.key(k, false);
  }
  async mouse(dx: number, dy = 0) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 40));
    for (let i = 0; i < steps; i++) {
      this.mx += dx / steps;
      this.my += dy / steps;
      await this.page.mouse.move(this.mx, this.my);
    }
  }
  async calibrate(p: P) {
    const a = await this.where(p);
    await this.mouse(120);
    await this.game(0.15);
    const b = await this.where(p);
    const turned = Math.atan2(b.right, b.ahead) - Math.atan2(a.right, a.ahead);
    const k = Math.atan2(Math.sin(turned), Math.cos(turned));
    if (Math.abs(k) > 0.02) this.perPx = -k / 120;
    this.note(`calibrated ${this.perPx.toFixed(5)} rad/px`);
    await this.mouse(-120);
  }
  async face(p: P, tries = 6) {
    for (let i = 0; i < tries; i++) {
      const w = await this.where(p);
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) < 0.08 || Math.hypot(w.ahead, w.right) < 0.2) return;
      await this.mouse(yaw / this.perPx);
      await this.game(0.08);
    }
  }
  async goTo(p: P, within = 0.8, ms = 15_000, run = false, done?: (d: Record<string, string>) => boolean) {
    const end = Number((await this.data()).t) + ms / 1000;
    for (;;) {
      const [w, d] = await Promise.all([this.where(p), this.data()]);
      if (done?.(d)) {
        await this.still();
        return true;
      }
      if (Number(d.t) > end) break;
      const flat = Math.hypot(w.ahead, w.right);
      if (flat < within && Math.abs(w.above) < 1.2) {
        await this.still();
        return true;
      }
      if (flat < 1.5 && w.above < -1.2) {
        await this.key("KeyW", true);
        await this.game(0.12);
        continue;
      }
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) > 0.12) await this.mouse((yaw * 0.8) / this.perPx);
      await this.key("KeyW", Math.abs(yaw) < 0.7);
      await this.key("ShiftLeft", run && flat > 3);
      await this.game(0.05);
    }
    await this.still();
    this.note(`goTo gave up at ${JSON.stringify(await this.where(p))}`);
    return false;
  }
  async nudge(p: P, done: (d: Record<string, string>) => boolean, seconds: number) {
    await this.still();
    const end = Number((await this.data()).t) + seconds;
    let presses = 0;
    let aloft = 0;
    for (;;) {
      const [w, d] = await Promise.all([this.where(p), this.data()]);
      if (done(d)) {
        this.note(`nudged in with ${presses} presses, ${aloft} polls off the ground`);
        return true;
      }
      if (Number(d.t) > end) break;
      if (d.grounded !== "true") {
        aloft++;
        await this.game(NUDGE.settle);
        continue;
      }
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) > 0.12) await this.mouse((yaw * 0.8) / this.perPx);
      await this.press("KeyW", NUDGE.press);
      presses++;
      await this.game(NUDGE.settle);
    }
    this.note(`nudge gave up after ${presses} presses, ${aloft} polls off the ground, at ${JSON.stringify(await this.where(p))}`);
    return false;
  }
  async jump(hold = 350, forward = false) {
    if (forward) await this.key("KeyW", true);
    await this.page.keyboard.down("Space");
    await this.wait(hold);
    await this.page.keyboard.up("Space");
  }
  async leapTo(p: P, hold = 0.4, ms = 3000) {
    await this.face(p);
    const t0 = Number((await this.data()).t);
    await this.key("KeyW", true);
    await this.page.keyboard.down("Space");
    let released = false;
    let away = false;
    for (;;) {
      const [d, w] = await Promise.all([this.data(), this.where(p)]);
      if (Number(d.t) - t0 > ms / 1000) break;
      if (!released && Number(d.t) - t0 > hold) {
        await this.page.keyboard.up("Space");
        released = true;
      }
      if (d.grounded !== "true") away = true;
      else if (away && released) break;
      await this.key("KeyW", Math.hypot(w.ahead, w.right) > 0.4 && w.ahead > 0);
    }
    if (!released) await this.page.keyboard.up("Space");
    await this.still();
  }
  async game(seconds: number) {
    const from = Number((await this.data()).t);
    await this.page.waitForFunction(([t0, s]) => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t) >= t0 + s, [from, seconds] as const, { timeout: 20_000 });
  }
  async press(code: string, seconds: number) {
    await this.page.keyboard.down(code);
    await this.game(seconds);
    await this.page.keyboard.up(code);
  }
  async hop(seconds: number) {
    await this.key("KeyW", true);
    await this.page.keyboard.down("Space");
    await this.game(seconds);
    await this.page.keyboard.up("Space");
    await this.until((d) => d.grounded === "true", 3000);
    await this.still();
  }
  async high() {
    await this.page.keyboard.down("KeyC");
    await this.game(0.05);
    await this.page.keyboard.down("Space");
    await this.game(0.25);
    await this.page.keyboard.up("Space");
    await this.page.keyboard.up("KeyC");
  }
  async pound() {
    await this.press("Space", 0.2);
    await this.game(0.18);
    await this.press("KeyC", 0.08);
    await this.game(0.8);
  }
  async until(check: (d: Record<string, string>) => boolean, ms: number) {
    const end = Number((await this.data()).t) + ms / 1000;
    for (;;) {
      const d = await this.data();
      if (check(d)) return true;
      if (Number(d.t) > end) return false;
      await this.wait(50);
    }
  }
  async grounded(ms = 4000) {
    await this.game(0.25);
    return this.until((d) => d.grounded === "true", ms);
  }
  note(s: string) {
    this.log.push(s);
    console.log(`[${this.name}] ${s}`);
  }
  async snap(label: string) {
    await this.page.screenshot({ path: `${OUT}/${this.name}/${String(++this.shots).padStart(2, "0")}-${label}.png` });
  }
  async report(label: string) {
    const d = await this.data();
    this.note(`${label}: planet ${d.planet} grounded ${d.grounded} lit [${d.litIds}] glints ${d.glints} deaths ${d.deaths} pos ${d.pos}`);
    return d;
  }
}

const mod = <T>(page: Page, path: string, pick: string) =>
  page.evaluate(
    async ([path, pick]) => {
      const m = await import(/* @vite-ignore */ path);
      return new Function("m", `return (${pick})(m)`)(m);
    },
    [path, pick],
  ) as Promise<T>;

test.use({ viewport: { width: 1280, height: 800 } });

test("Lodestone by hand", async ({ page }) => {
  const p = new Pilot(page, "lodestone");
  await p.open();
  await p.start("lodestone");
  const L = await mod<{ under: P; a: P; aTop: P; r: { c: P; top: P }[]; underR1: P; stud: P; anvil: P; lamp: P }>(
    page,
    "/src/worlds/galaxy/planets/lodestone.ts",
    `(m) => { const c = m.LODE.tower ? null : null; const top = (x) => x.center.clone().addScaledVector(x.up, x.radius).toArray();
      const C = m.lodestone.center; const R = m.lodestone.size;
      const ground = (d) => C.clone().addScaledVector(d, R).toArray();
      return { under: ground(m.LODE.a.up), a: m.LODE.a.center.toArray(), aTop: top(m.LODE.a), r: m.LODE.rungs.map((x) => ({ c: x.center.toArray(), top: top(x) })), underR1: ground(m.LODE.rungs[0].up),
        stud: m.LODE.stud.at.toArray(), anvil: m.LODE.anvil.center.toArray(), lamp: m.LODE.anvil.center.clone().add(m.LODE.anvil.side.clone().multiplyScalar(0)).toArray() }; }`,
  );
  await p.calibrate(L.under);
  await p.report("arrived");
  await p.goTo(L.under, 0.7, 20_000, true);
  await p.snap("under-stone");
  await p.until((d) => d.lodestoneA === "false", 6000);
  await p.until((d) => d.lodestoneA === "true", 6000);
  await p.game(0.2);
  await p.press("Space", 0.4);
  await p.grounded();
  await p.goTo(L.aTop, 0.5, 4000);
  await p.report("on stone A");
  await p.snap("on-stone");
  await p.until((d) => d.lodestoneA === "false", 7000);
  await p.grounded(5000);
  await p.report("dropped home");
  await p.goTo(L.underR1, 0.7, 20_000, true);
  await p.until((d) => d.lodestoneRungs?.[0] === "0", 5000);
  await p.until((d) => d.lodestoneRungs?.[0] === "1", 5000);
  await p.game(0.15);
  await p.press("Space", 0.4);
  await p.grounded();
  await p.goTo(L.r[0].top, 0.5, 3000);
  await p.report("on rung 1");
  for (const i of [1, 2]) {
    await p.face(L.r[i].c);
    await p.until((d) => d.lodestoneRungs?.[i] === "0", 5000);
    await p.until((d) => d.lodestoneRungs?.[i] === "1", 5000);
    await p.key("KeyW", true);
    await p.press("Space", 0.4);
    await p.game(0.5);
    await p.still();
    await p.grounded();
    await p.goTo(L.r[i].top, 0.5, 3000);
    await p.report(`on rung ${i + 1}`);
  }
  await p.snap("top-rung");
  const onStud = (d: Record<string, string>) => Math.hypot(...d.pos.split(" ").map((c, k) => Number(c) - L.stud[k])) < 0.35;
  await p.nudge(L.stud, onStud, 3);
  await p.until((d) => d.lodestoneRungs?.[2] === "1", 5000);
  await p.until((d) => d.lodestoneRungs?.[2] === "0", 5000);
  await p.game(0.3);
  await p.nudge(L.stud, onStud, 3);
  await p.pound();
  await p.report("pounded stud");
  await p.face(L.anvil);
  await galaxy(page, player(page)).jumpTo(L.anvil as V, { fast: true, lead: 0, hold: 400, maxMs: 600 });
  await p.grounded();
  await p.report("jumped for anvil");
  const lamp = await page.evaluate(() => (window as unknown as Hooked).__galaxy.beacon("lodestone"));
  await p.goTo(lamp, 0.6, 8000);
  await p.game(0.5);
  const d = await p.report("end");
  await p.snap("end");
  expect.soft(d.litIds.split(" ")).toContain("lodestone");
});

test("Tick by hand", async ({ page }) => {
  const p = new Pilot(page, "tick");
  await p.open();
  await p.start("tick");
  const T = await mod<{ pad: P; step: P; button: P; stairs: P[]; gallery: P; plate: P; top: P }>(
    page,
    "/src/worlds/galaxy/planets/tick.ts",
    `(m) => ({ pad: m.TOWER.pad.at.toArray(), step: m.TOWER.step.at.toArray(), button: m.TOWER.button.at.toArray(), stairs: m.TOWER.stairs.map((s) => s.at.toArray()), gallery: m.TOWER.gallery.at.toArray(), plate: m.TOWER.wallPlate.at.toArray(), top: m.TOWER.top.at.toArray() })`,
  );
  await p.calibrate(T.pad);
  await p.report("arrived");
  await p.goTo(T.pad, 0.5, 20_000, true);
  await p.game(0.3);
  await p.leapTo(T.step);
  await p.report("hopped to step");
  await p.snap("step");
  await p.goTo(T.button, 0.4, 15_000);
  await p.pound();
  await p.report("pounded button");
  for (const [i, s] of [...T.stairs, T.gallery].entries()) {
    await p.leapTo(s);
    await p.goTo(s, 0.5, 800);
    await p.report(`stair ${i + 1}`);
  }
  await p.snap("gallery");
  await p.nudge(T.plate, (d) => d.tickWall === "true", 4);
  await p.report("on wall plate");
  const lit = (d: Record<string, string>) => d.litIds.split(" ").includes("tick");
  await p.goTo(T.top, 0.8, 12_000, true, lit);
  const crown = await page.evaluate(() => (window as unknown as Hooked).__galaxy.beacon("tick"));
  await p.nudge(crown, lit, 8);
  const d = await p.report("end");
  await p.snap("crown");
  expect.soft(d.litIds.split(" ")).toContain("tick");
});

test("Locket by hand", async ({ page }) => {
  const p = new Pilot(page, "locket");
  await p.open();
  await p.start("locket");
  const K = await mod<{ hole: P; compass: P; frame: P; core: P }>(
    page,
    "/src/worlds/galaxy/planets/locket.ts",
    `(m) => ({ hole: m.locket.center.clone().addScaledVector(m.HOLE_AXIS, 8).toArray(), compass: m.LOCKET_SPOTS.compass.at.toArray(), frame: m.LOCKET_SPOTS.frame.at.toArray(), core: m.locket.center.toArray() })`,
  );
  await p.calibrate(K.hole);
  await p.report("arrived");
  await p.snap("outside");
  await p.goTo(K.hole, 0.6, 20_000, false, (d) => d.grounded !== "true" && Math.hypot(...d.pos.split(" ").map((v, i) => Number(v) - K.hole[i])) < 1.5);
  await p.key("KeyW", true);
  await p.until((d) => d.grounded !== "true", 4000);
  await p.still();
  await p.until((d) => d.grounded === "true" && Math.hypot(...d.pos.split(" ").map((v, i) => Number(v) - K.core[i])) < 2, 6000);
  await p.report("dropped in");
  await p.snap("on-core");
  const onMark = (d: Record<string, string>) => Math.hypot(...d.pos.split(" ").map((v, i) => Number(v) - K.compass[i])) < 0.25;
  for (let i = 0; i < 4; i++) {
    await p.goTo(K.compass, 0.6, 15_000, false, onMark);
    await p.nudge(K.compass, onMark, 6);
    await p.game(0.3);
    const w = await p.where(K.compass);
    if (Math.hypot(w.ahead, w.right) < 0.35) break;
    p.note(`slid ${Math.hypot(w.ahead, w.right).toFixed(2)} m off the core mark`);
  }
  await p.report("on the core mark");
  await p.press("Space", 0.5);
  await p.until((d) => d.litIds.split(" ").includes("locket"), 5000);
  await p.grounded(5000);
  const d = await p.report("end");
  await p.snap("frame");
  expect.soft(d.litIds.split(" ")).toContain("locket");
});

const ebb = (page: Page) =>
  page.evaluate(async (source) => {
    const m = (await import(/* @vite-ignore */ source)) as typeof import("../../src/worlds/galaxy/planets/ewer");
    const now = Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t);
    const path = Array.from({ length: 27 }, (_, i) => m.ground(m.around(24 + i * 5, 20)).at);
    const lag = path.map((_, i) => (1.3 * path.slice(1, i + 1).reduce((a, q, k) => a + q.distanceTo(path[k]), 0)) / 5.6 + 1.5);
    const dry = (t: number) => path.every((q, i) => {
      const sea = m.sloshAt(t + lag[i], false);
      return q.distanceTo(sea.center) - sea.radius > 0.3;
    });
    for (let d = 0; d < 12; d += 0.1) if (dry(now + d)) return d;
    return -1;
  }, "/src/worlds/galaxy/planets/ewer.ts");

test("Ewer by hand", async ({ page }) => {
  const p = new Pilot(page, "ewer");
  await p.open();
  await p.start("ewer");
  const E = await mod<{ rail: P; foot: P; rim: P; tip: P; side: P; lip: P; hole: P; out: P; axis: P }>(
    page,
    "/src/worlds/galaxy/planets/ewer.ts",
    `(m) => ({ rail: m.ground(m.around(m.LID.polar - 4, 20)).at.toArray(), foot: m.ground(m.around(150, 20)).at.toArray(), rim: m.DRUM_SPOTS.rim.at.toArray(), side: m.drumPoint(m.DRUM.back + m.DRUM.length - 1.2, 0.5, m.DRUM.outer).toArray(), lip: m.drumPoint(m.DRUM.back + m.DRUM.length, 0.5, (m.DRUM.inner - m.DRUM.deck + m.DRUM.outer) / 2).toArray(), hole: m.drumPoint(m.DRUM.back + m.DRUM.length, 0.5, 1.5).toArray(), tip: m.DRUM_SPOTS.lamp.at.toArray(), out: m.DRUM_SPOTS.out.at.toArray(), axis: m.DRUM_SPOTS.axis.toArray() })`,
  );
  await p.calibrate(E.foot);
  await p.report("arrived");
  let footed = false;
  for (let i = 0; i < 3 && !footed; i++) {
    await p.goTo(E.rail, 0.8, 10_000);
    await p.face(E.foot);
    const wait = await ebb(page);
    expect(wait, "the sea ebbs off the belly within 12 s").toBeGreaterThanOrEqual(0);
    await p.game(wait);
    await p.hop(0.35);
    footed = await p.goTo(E.foot, 1.6, 25_000, true);
  }
  await p.report("at the foot");
  await p.goTo(E.rim, 1.2, 15_000);
  await p.report("on the drum");
  await p.snap("drum-outside");
  await p.goTo(E.side, 0.8, 8000);
  await p.goTo(E.lip, 0.5, 8000);
  await p.face(E.hole);
  await p.key("KeyW", true);
  await p.until((d) => {
    const [x, y, z] = d.pos.split(" ").map(Number);
    return d.grounded === "true" && x < E.axis[0] + 9.6 && Math.abs(Math.hypot(y - E.axis[1], z - E.axis[2]) - 5.2) < 0.5;
  }, 4000);
  await p.still();
  await p.grounded();
  await p.report("in the drum");
  await p.key("KeyW", true);
  await p.until((d) => Number(d.pos.split(" ")[0]) < E.axis[0] + 6.4, 4000);
  await p.still();
  await p.game(0.3);
  await p.high();
  await p.grounded(5000);
  await p.report("high jump");
  await p.snap("drum-inside");
  await p.face(E.tip);
  await p.nudge(E.tip, (d) => d.litIds.split(" ").includes("ewer"), 8);
  const d = await p.report("end");
  await p.snap("axle");
  expect.soft(d.litIds.split(" ")).toContain("ewer");
});

test("Tide by hand", async ({ page }) => {
  const p = new Pilot(page, "tide");
  await p.open();
  await p.start("tide");
  const D = await mod<{ from: P; floor: P; lamp: P }>(
    page,
    "/src/worlds/galaxy/planets/tide.ts",
    `(m) => { const C = m.tide.center; const d = m.SKERRY.at.clone(); d.y += 1.5; d.sub(C).normalize(); return { from: C.clone().addScaledVector(d, m.tide.size).toArray(), floor: m.SKERRY_SPOTS.floor.at.toArray(), lamp: m.SKERRY_SPOTS.lamp.at.toArray() }; }`,
  );
  await p.calibrate(D.from);
  await p.report("arrived");
  await p.goTo(D.from, 0.6, 20_000, true);
  await p.nudge(D.from, (d) => Math.hypot(...d.pos.split(" ").map((c, k) => Number(c) - D.from[k])) < 0.6, 4);
  await p.snap("under-skerry");
  await p.until((d) => Number(d.tide) === 0, 15_000);
  await p.until((d) => Number(d.tide) === 1, 15_000);
  await p.press("Space", 0.5);
  await p.grounded(6000);
  await p.report("jumped at high tide");
  await p.snap("skerry-floor");
  await p.until((d) => Number(d.tide) === 0, 15_000);
  await p.grounded(4000);
  await p.snap("skerry-flipped");
  await p.nudge(D.lamp, (d) => d.litIds.split(" ").includes("tide"), 8);
  await p.game(0.5);
  const d = await p.report("end");
  await p.snap("skerry-ceiling");
  expect.soft(d.litIds.split(" ")).toContain("tide");
});
