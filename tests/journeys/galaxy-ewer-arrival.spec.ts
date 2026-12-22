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

type Named = { at: V; shown: boolean; body?: V; parts: { at: V; size: number }[]; tint?: string };
const sub = (a: number[], b: number[]) => a.map((c, i) => c - b[i]);
const dot = (a: number[], b: number[]) => a.reduce((s, c, i) => s + c * b[i], 0);
const E = "/src/worlds/galaxy/planets/ewer.ts";
const named = (page: Page, ...names: string[]) =>
  page.evaluate((ns) => {
    const g = (window as unknown as { __galaxy: { named(n: string): unknown } }).__galaxy;
    return ns.map((n) => g.named(n));
  }, names) as Promise<Named[][]>;

async function columns(page: Page, label: string) {
  const [plumes, cols, glows] = await named(page, "jug-plume", "jug-column", "jug-glow");
  const g = galaxy(page, player(page));
  const C = await g.points<V>("/src/worlds/galaxy/layout.ts", "mod.EWER.center");
  const rise = await g.points<number>(E, "mod.RISE");
  const mine = cols.filter((c) => c.body && dist(c.body, C) < 12);
  const out: { framed: number; clear: number; tint: string; foot: V; body: V }[] = [];
  for (const [k, col] of mine.entries()) {
    const plume = plumes.find((p) => p.body && dist(p.body, col.body!) < 1e-6);
    const glow = glows.find((p) => p.body && dist(p.body, col.body!) < 1e-6);
    expect(plume && glow, `jug ${k} has a ring column and a glow`).toBeTruthy();
    expect(col.shown && plume!.shown && glow!.shown, `${label}: jug ${k} rings, marks and glow are drawn`).toBe(true);
    expect([plume!.tint, glow!.tint], `${label}: jug ${k} rings and glow share its marks' colour`).toEqual([col.tint, col.tint]);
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
    console.log(`ewer ${label}: jug ${k} #${col.tint} ${drawn.length} marks on the line from its ring to it, ${framed} in frame, ${clear} clear`);
    out.push({ framed, clear, tint: col.tint!, foot, body: col.body! });
  }
  expect(out.length).toBe(2);
  expect(out[0].tint, "the two columns have their own colours").not.toBe(out[1].tint);
  return out;
}

const wetAt = (page: Page, p: V, t: number) =>
  page.evaluate(
    async ([m, q, at]) => {
      const mod = await import(/* @vite-ignore */ m as string);
      const w = mod.sloshAt(at, false);
      return w.center.clone().set(...(q as [number, number, number])).distanceTo(w.center) < w.radius - mod.SLOSH.sunk;
    },
    [E, p, t] as const,
  );
const face = async (page: Page, play: ReturnType<typeof player>, p: V) => {
  for (let i = 0; i < 8; i++) {
    const w = await hook<{ ahead: number; right: number }>(page, "where", p);
    const yaw = Math.atan2(w.right, w.ahead);
    if (Math.abs(yaw) < 0.06) return;
    await play.look((yaw * 180) / Math.PI, 0, 150);
    await play.sleep(120);
  }
};
const goTo = async (page: Page, play: ReturnType<typeof player>, p: V) => {
  for (let i = 0; i < 40; i++) {
    const w = await hook<{ ahead: number; right: number }>(page, "where", p);
    if (Math.hypot(w.ahead, w.right) < 0.5) return;
    await face(page, play, p);
    await play.hold("KeyW", Math.min(400, 120 + 150 * Math.hypot(w.ahead, w.right)));
  }
};

test("ewer: from the arrival both jugs' ring columns carry marks on the line from the ring down to the jug, each column in its own jug's colour", async ({ page, play }) => {
  test.setTimeout(120_000);
  const g = galaxy(page, play);
  await g.open("ewer");
  const view = await columns(page, "default");
  await g.shot(test.info().outputPath("ewer-marks-1280.png"));
  for (const k of [0, 1]) expect(view[k].clear, `jug ${k}: its marks show clear from the arrival`).toBeGreaterThanOrEqual(4);
});

test("ewer: walking up the walkway to the shelf jug, its column's marks come down onto it and it glows in the column's colour", async ({ page, play }) => {
  test.setTimeout(180_000);
  const g = galaxy(page, play);
  await g.open("ewer");
  const world = page.getByTestId("galaxy-world");
  const shelf = await g.points<V>(E, "mod.SHELF_TOP.at");
  await goTo(page, play, await g.points<V>(E, "mod.onHandle(0.3).at"));
  await face(page, play, shelf);
  await play.sleep(1500);
  const [glows] = await named(page, "jug-glow");
  const mine = glows.sort((a, b) => dist(a.at, shelf) - dist(b.at, shelf))[0];
  const v = await hook<{ frame: boolean; camera: boolean }>(page, "inView", mine.at);
  await g.shot(test.info().outputPath("ewer-column-lands-shelf.png"));
  expect(await world.getAttribute("data-dying"), "still standing for the shot").toBe("false");
  expect(v.frame && v.camera, "shelf jug glow in sight").toBe(true);
  const view = await columns(page, "shelf");
  const k = view.findIndex((c) => dist(c.body, mine.body!) < 1e-6);
  expect(view[k].tint, "the shelf jug glows in its column's colour").toBe(mine.tint);
  expect(view[k].clear, "its marks show coming down onto it").toBeGreaterThanOrEqual(1);
  expect(Number(await world.getAttribute("data-deaths")), "no drownings on the way").toBe(0);
});

async function fall(page: Page, label: string, jump: () => Promise<void>) {
  const world = page.getByTestId("galaxy-world");
  const t0 = Number(await world.getAttribute("data-t"));
  const f0 = Number(await world.getAttribute("data-frame"));
  const w0 = Date.now();
  const going = jump();
  const frames: { t: number; air: boolean; seen: boolean; dying: boolean; pos: V }[] = [];
  for (let n = 1; n < 80; n++) {
    const s = await page.evaluate(() => {
      const g = (window as unknown as { __galaxy: { named(n: string): { at: number[]; shown: boolean }[]; inView(p: number[]): { frame: boolean; camera: boolean } } }).__galaxy;
      const ds = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
      const seen = ["ewer-tide-warn", "ewer-tide-feet"].some((n) => {
        const w = g.named(n)[0];
        if (!w.shown) return false;
        const v = g.inView(w.at);
        return v.frame && v.camera;
      });
      return { t: Number(ds.t), air: ds.grounded !== "true", dying: ds.dying === "true", seen, pos: ds.pos!.split(" ").map(Number) };
    });
    const f = { t: s.t - t0, air: s.air, seen: s.seen, dying: s.dying, pos: s.pos as V };
    frames.push(f);
    await page.screenshot({ path: test.info().outputPath(`${label}-${String(n).padStart(2, "0")}-t${f.t.toFixed(2)}${f.air ? "-air" : ""}${f.seen ? "-ripples" : ""}${f.dying ? "-drowned" : ""}.jpg`), type: "jpeg", quality: 80 });
    if (s.dying || f.t > 6) break;
  }
  await going;
  const fps = (Number(await world.getAttribute("data-frame")) - f0) / ((Date.now() - w0) / 1000);
  const off = frames.find((f) => f.air);
  const seen = frames.find((f) => f.seen);
  const died = frames.find((f) => f.dying);
  console.log(`ewer ${label} at ${fps.toFixed(0)} fps: off ${off?.t.toFixed(2)} s, ripples in sight ${seen?.t.toFixed(2)} s, sea ${died?.t.toFixed(2)} s | ${frames.map((f) => `${f.t.toFixed(2)}${f.air ? "a" : "g"}${f.seen ? "R" : ""}${f.dying ? "D" : ""}`).join(" ")}`);
  const landed = frames.find((f) => off && f.t > off.t && !f.air);
  const dark = frames.filter((f) => f.air && !f.seen && seen && f.t > seen.t && (!died || f.t < died.t));
  return { off, seen, died: died && (!landed || landed.t >= died.t - 0.4) ? died : undefined, landed, dark };
}

const waitWet = async (page: Page, p: V) => {
  const world = page.getByTestId("galaxy-world");
  for (let i = 0; i < 400; i++) {
    const t = Number(await world.getAttribute("data-t"));
    if ((await wetAt(page, p, t + 1.2)) && (await wetAt(page, p, t + 2))) return;
    await page.waitForTimeout(50);
  }
};

const JUMPS = {
  "forward off the rim": { from: "mod.ground(mod.around(13, 228)).at", ahead: "mod.ground(mod.around(50, 228)).at", lands: "mod.ground(mod.around(50, 228)).at", key: "KeyW", label: "ewer-fall-rim" },
  "sideways off the walkway": { from: "mod.onHandle(0.12).at", ahead: "mod.onHandle(0.25).at", lands: "mod.ground(mod.around(84, 238)).at", key: "KeyA", label: "ewer-fall-walkway" },
  "forward over the shelf rail": { via: "mod.onHandle(0.3).at", from: "mod.onHandle(0.44, -0.7).at", ahead: "mod.onHandle(0.44, -8).at", lands: null, key: "KeyW", label: "ewer-fall-shelf" },
} as const;
for (const kind of Object.keys(JUMPS) as (keyof typeof JUMPS)[])
  test(`ewer: jumping ${kind} into the sea, the ripples are in sight from take off, over a second before the sea takes you`, async ({ page, play }) => {
    test.setTimeout(300_000);
    const g = galaxy(page, play);
    await g.open("ewer");
    const jump = JUMPS[kind];
    const label = jump.label;
    const from = await g.points<V>(E, jump.from);
    const ahead = await g.points<V>(E, jump.ahead);
    let lands = jump.lands ? await g.points<V>(E, jump.lands) : null;
    let result: Awaited<ReturnType<typeof fall>> | null = null;
    for (let tryNo = 1; tryNo <= 4 && !result?.died; tryNo++) {
      if (tryNo > 1) {
        if (result?.landed) lands = result.landed.pos;
        await hook(page, "start", "ewer");
        await play.sleep(600);
      }
      if ("via" in jump) await goTo(page, play, await g.points<V>(E, jump.via));
      await goTo(page, play, from);
      await face(page, play, ahead);
      await play.sleep(300);
      if (lands) await waitWet(page, lands);
      const key = jump.key;
      result = await fall(page, `${label}-try${tryNo}`, async () => {
        await page.keyboard.down(key);
        await play.sleep(150);
        await page.keyboard.down("Space");
        await play.sleep(350);
        await page.keyboard.up("Space");
        await play.sleep(1800);
        await page.keyboard.up(key);
      });
    }
    expect(result!.died, "the sea takes the jumper straight from the fall").toBeDefined();
    expect(result!.seen, "ripples in sight before the sea").toBeDefined();
    expect(result!.seen!.t - result!.off!.t, "ripples in sight this soon after take off, game seconds").toBeLessThanOrEqual(0.3);
    expect(result!.died!.t - result!.seen!.t, "ripples in sight this long before the sea takes you, game seconds").toBeGreaterThanOrEqual(1);
    expect(result!.dark.map((f) => f.t.toFixed(2)), "airborne frames after the ripples first show and before the sea with no ripples in sight").toEqual([]);
  });

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("ewer: from the arrival on a phone both jugs' ring columns carry marks on the line down to the jug, each in its own jug's colour", async ({ page }) => {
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
