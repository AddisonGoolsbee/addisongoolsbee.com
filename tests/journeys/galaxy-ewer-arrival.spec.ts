import type { Page } from "@playwright/test";
import { test, expect, player } from "./play";
import { galaxy, type V } from "./galaxy-b";

const hook = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __galaxy: Record<string, (...x: unknown[]) => unknown> }).__galaxy[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const) as Promise<T>;
const dist = (a: number[], b: number[]) => Math.hypot(...a.map((c, i) => c - b[i]));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

test("ewer: a jug's seafoam ring column is in view from the arrival on the lid, at once or after one quarter turn", async ({ page, play }) => {
  test.setTimeout(120_000);
  const g = galaxy(page, play);
  await g.open("ewer");
  const C = await g.points<V>("/src/worlds/galaxy/layout.ts", "mod.EWER.center");
  const rise = await g.points<number>("/src/worlds/galaxy/planets/ewer.ts", "mod.RISE");
  const jugs = (await hook<V[]>(page, "bodies", "jug")).filter((j) => dist(j, C) < 12);
  expect(jugs.length).toBe(2);
  const columns = jugs.map((j) => {
    const n = dist(j, C);
    return Array.from({ length: 12 }, (_, k) => j.map((c, i) => c + ((c - C[i]) / n) * rise * ((k + 1) / 12)) as V);
  });
  const seen = async (label: string) => {
    const counts: number[] = [];
    for (const col of columns) {
      let n = 0;
      for (const p of col) {
        const v = await hook<{ frame: boolean; clear: boolean }>(page, "inView", p);
        if (v.frame && v.clear) n++;
      }
      counts.push(n);
    }
    console.log(`ewer arrival ${label}: ring column samples in view and clear of the jug ${counts.join(", ")} of 12`);
    await g.shot(test.info().outputPath(`ewer-arrival-${label}.png`));
    return Math.max(...counts);
  };
  const views = [await seen("default")];
  await play.look(90, 0, 300);
  await play.sleep(400);
  views.push(await seen("turn-a"));
  await play.look(-180, 0, 500);
  await play.sleep(400);
  views.push(await seen("turn-b"));
  expect(views[0] >= 3 || views[1] >= 3 || views[2] >= 3, "a ring column shows at least a quarter of its height").toBe(true);
});

type Named = { at: V; shown: boolean; body?: V; parts: { at: V; size: number }[] };
const sub = (a: number[], b: number[]) => a.map((c, i) => c - b[i]);
const dot = (a: number[], b: number[]) => a.reduce((s, c, i) => s + c * b[i], 0);

async function columns(page: Page, label: string) {
  const [plumes, cols, glows] = (await page.evaluate(() => {
    const g = (window as unknown as { __galaxy: { named(n: string): unknown } }).__galaxy;
    return ["jug-plume", "jug-column", "jug-glow"].map((n) => g.named(n));
  })) as Named[][];
  const g = galaxy(page, player(page));
  const C = await g.points<V>("/src/worlds/galaxy/layout.ts", "mod.EWER.center");
  const rise = await g.points<number>("/src/worlds/galaxy/planets/ewer.ts", "mod.RISE");
  const mine = cols.filter((c) => c.body && dist(c.body, C) < 12);
  const out: { framed: number; clear: number }[] = [];
  for (const [k, col] of mine.entries()) {
    const plume = plumes.find((p) => p.body && dist(p.body, col.body!) < 1e-6);
    const glow = glows.find((p) => p.body && dist(p.body, col.body!) < 1e-6);
    expect(plume && glow, `jug ${k} has a ring column and a glow`).toBeTruthy();
    expect(col.shown && plume!.shown && glow!.shown, `${label}: jug ${k} rings, marks and glow are drawn`).toBe(true);
    const foot = [...plume!.parts].sort((a, b) => dist(a.at, col.body!) - dist(b.at, col.body!))[0].at;
    const top = [...plume!.parts].sort((a, b) => dist(b.at, foot) - dist(a.at, foot))[0].at;
    const axis = sub(top, foot).map((c) => c / dist(top, foot));
    const drawn = col.parts.filter((m) => m.size > 0.05);
    expect(drawn.length, `${label}: jug ${k} marks drawn`).toBeGreaterThanOrEqual(col.parts.length - 2);
    let framed = 0;
    let clear = 0;
    for (const m of drawn) {
      const d = sub(m.at, foot);
      const along = dot(d, axis);
      const off = Math.hypot(...d.map((c, i) => c - axis[i] * along));
      expect(off, `${label}: jug ${k} mark ${along.toFixed(1)} m up lies on the line from its ring to its jug`).toBeLessThan(0.05);
      expect(along).toBeGreaterThan(0);
      expect(along).toBeLessThanOrEqual(rise + 0.05);
      const v = await hook<{ frame: boolean; clear: boolean }>(page, "inView", m.at);
      if (v.frame) framed++;
      if (v.frame && v.clear) clear++;
    }
    console.log(`ewer ${label}: jug ${k} ${drawn.length} marks on the line from its ring to it, ${framed} in frame, ${clear} clear`);
    out.push({ framed, clear });
  }
  expect(out.length).toBe(2);
  return out;
}

test("ewer: from the arrival both jugs' ring columns carry seafoam marks on the line from the ring down to the jug", async ({ page, play }) => {
  test.setTimeout(120_000);
  const g = galaxy(page, play);
  await g.open("ewer");
  const view = await columns(page, "default");
  await g.shot(test.info().outputPath("ewer-marks-1280.png"));
  for (const k of [0, 1]) expect(view[k].clear, `jug ${k}: its marks show clear from the arrival`).toBeGreaterThanOrEqual(4);
});

test("ewer: jumping off the rim into the sea, ripples show where you will meet it from take off, in view for most of the fall", async ({ page, play }) => {
  test.setTimeout(240_000);
  const g = galaxy(page, play);
  await g.open("ewer");
  const E = "/src/worlds/galaxy/planets/ewer.ts";
  const rim = await g.points<V>(E, "mod.ground(mod.around(16, 225)).at");
  const out = await g.points<V>(E, "mod.ground(mod.around(50, 225)).at");
  const face = async (p: V) => {
    for (let i = 0; i < 8; i++) {
      const w = await hook<{ ahead: number; right: number }>(page, "where", p);
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) < 0.06) return;
      await play.look((yaw * 180) / Math.PI, 0, 150);
      await play.sleep(120);
    }
  };
  for (let i = 0; i < 40; i++) {
    const w = await hook<{ ahead: number; right: number }>(page, "where", rim);
    if (Math.hypot(w.ahead, w.right) < 0.5) break;
    await face(rim);
    await play.hold("KeyW", Math.min(400, 120 + 150 * Math.hypot(w.ahead, w.right)));
  }
  await face(out);
  await play.sleep(500);
  await g.shot(test.info().outputPath("ewer-fall-0-rim.png"));
  const world = page.getByTestId("galaxy-world");
  const now = async () => Number(await world.getAttribute("data-t"));
  const wetAt = (t: number) =>
    page.evaluate(
      async ([m, p, at]) => {
        const mod = await import(/* @vite-ignore */ m as string);
        const w = mod.sloshAt(at, false);
        return w.center.clone().set(...(p as [number, number, number])).distanceTo(w.center) < w.radius - mod.SLOSH.sunk;
      },
      [E, out, t] as const,
    );
  for (let i = 0; i < 400; i++) {
    const t = await now();
    if ((await wetAt(t + 1.2)) && (await wetAt(t + 2))) break;
    await play.sleep(50);
  }
  const deaths = Number(await world.getAttribute("data-deaths"));
  const start = await now();
  await page.keyboard.down("KeyW");
  await play.sleep(80);
  await page.keyboard.down("Space");
  await page.waitForFunction((t0) => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t) >= t0 + 0.3, start);
  await page.keyboard.up("Space");
  const frames: { t: number; warned: boolean; framed: boolean; tide: number; dead: boolean }[] = [];
  for (let n = 1; n < 60; n++) {
    const s = await page.evaluate(() => {
      const g = (window as unknown as { __galaxy: { named(n: string): { at: number[]; shown: boolean }[]; inView(p: number[]): { frame: boolean } } }).__galaxy;
      const ds = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
      const warn = g.named("ewer-tide-warn")[0];
      return { t: Number(ds.t), dying: ds.dying === "true", deaths: Number(ds.deaths), tide: Number(ds.ewerTide), warned: warn.shown, framed: warn.shown && g.inView(warn.at).frame };
    });
    const dead = s.dying || s.deaths > deaths;
    frames.push({ t: s.t - start, warned: s.warned, framed: s.framed, tide: s.tide, dead });
    await page.screenshot({ path: test.info().outputPath(`ewer-fall-${n}-t${(s.t - start).toFixed(2)}${s.warned ? "-ripples" : ""}${dead ? "-drowned" : ""}.jpg`), type: "jpeg", quality: 80 });
    if (frames.filter((f) => f.dead).length >= 2) break;
  }
  await page.keyboard.up("KeyW");
  console.log(`ewer fall: ${frames.map((f) => `${f.t.toFixed(2)} s ${f.dead ? "drowned" : f.warned ? `ripples${f.framed ? " in view" : ""}, sea in ${f.tide} s` : "-"}`).join("; ")}`);
  const died = frames.find((f) => f.dead);
  expect(died, "the sea takes the jumper").toBeDefined();
  const seen = frames.filter((f) => !f.dead && f.framed);
  expect(seen.length, "frames with the ripples in view before the sea takes you").toBeGreaterThanOrEqual(2);
  expect(died!.t - seen[0].t, "ripples in view this long before the sea takes you, game seconds between screenshots").toBeGreaterThanOrEqual(0.8);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("ewer: from the arrival on a phone both jugs' ring columns carry seafoam marks on the line down to the jug", async ({ page }) => {
    test.setTimeout(120_000);
    const cdp = await page.context().newCDPSession(page);
    const finger = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    const drag = async (dx: number) => {
      const [x0, y0] = [195, 330];
      await finger("touchStart", x0, y0);
      for (let i = 1; i <= 10; i++) {
        await finger("touchMove", x0 + (dx * i) / 10, y0);
        await page.waitForTimeout(16);
      }
      await finger("touchEnd", x0 + dx, y0);
      await page.waitForTimeout(500);
    };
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
    await hook(page, "stand", "ewer");
    await page.waitForTimeout(900);
    const views = [await columns(page, "phone default")];
    await page.screenshot({ path: test.info().outputPath("ewer-marks-390-default.png") });
    await drag(-110);
    views.push(await columns(page, "phone turned"));
    await page.screenshot({ path: test.info().outputPath("ewer-marks-390-turned.png") });
    for (const k of [0, 1]) expect(Math.max(...views.map((v) => v[k].clear)), `jug ${k}: its marks show clear in a phone arrival view`).toBeGreaterThanOrEqual(3);
  });
});
