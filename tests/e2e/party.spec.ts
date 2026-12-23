import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { BLURB_OPENING, blurb, navButton, openHome } from "../support/site";

type Probe = NonNullable<Window["__party"]>;
const party = <T,>(page: Page, fn: (p: Probe) => T) => page.evaluate(`(${fn.toString()})(window.__party)`) as Promise<Awaited<T>>;

async function startParty(page: Page, path = "/") {
  await openHome(page, path);
  await navButton(page, "party").click();
  await page.waitForFunction(() => !!window.__party);
}

async function clickBall(page: Page, i: number) {
  const at = await page.evaluate((i) => window.__party!.screen(i), i);
  await page.mouse.click(at!.x, at!.y);
  await page.evaluate((i) => window.__party!.unhold(i), i);
}

test("party mode starts a 3D party, hides the blurb and turns off again", async ({ page }) => {
  await openHome(page);
  const container = page.getByTestId("party-container");
  await expect(container).toHaveCount(0);
  await expect(page.getByTestId("moon")).toHaveCount(1);

  await navButton(page, "party").click();
  await expect(container).toBeAttached();
  await expect(page.getByTestId("party-front")).toBeAttached();
  await page.waitForFunction(() => !!window.__party);
  await expect.poll(() => party(page, (p) => p.balls())).toBeGreaterThan(40);
  const frames = await party(page, (p) => p.frames());
  await expect.poll(() => party(page, (p) => p.frames())).toBeGreaterThan(frames + 5);
  expect(await party(page, (p) => p.stage())).toBe("globe");
  expect(await party(page, (p) => p.portrait())).toBeGreaterThan(0);
  await expect(page.getByTestId("party-confetti")).toBeAttached();
  await expect(page.getByTestId("moon")).toHaveCount(0);
  await expect(blurb(page)).toBeHidden();
  await expect(page.getByTestId("card-bell")).toBeHidden();

  await navButton(page, "party").click();
  await expect(container).toHaveCount(0);
  await expect(page.getByTestId("party-front")).toHaveCount(0);
  await expect(blurb(page)).toBeVisible();
  await expect(blurb(page).getByText(BLURB_OPENING, { exact: false })).toBeVisible();
  expect(await page.evaluate(() => window.__party!)).toBeUndefined();
  await expect(page.getByTestId("party-confetti")).toHaveCount(0);
  await expect(page.getByTestId("moon")).toHaveCount(1);
  await expect(page.getByTestId("card-bell")).toBeVisible();
});

test("leaving eases out from mid breakout and survives fast toggling", async ({ page }) => {
  await startParty(page);
  await page.evaluate(() => window.__party!.seekStage("breakout", 0, 7));
  const plane = page.locator("[data-party-plane]");
  await expect.poll(() => plane.evaluate((el) => el.style.transform)).toContain("matrix3d");
  const button = navButton(page, "party");
  const left = await button.evaluate((el: HTMLElement) => (el.click(), { leaving: window.__party?.leaving() ?? -1, moon: document.querySelectorAll("[data-testid=moon]").length }));
  expect(left.leaving).toBeGreaterThanOrEqual(0);
  expect(left.moon).toBe(0);
  await expect(page.getByTestId("party-container")).toHaveCount(0);
  await expect(page.getByTestId("moon")).toHaveCount(1);
  expect(await plane.evaluate((el) => el.style.transform)).toBe("");

  for (let i = 0; i < 7; i++) await button.click({ delay: 20 + 40 * (i % 3) });
  await page.waitForFunction(() => !!window.__party);
  await expect(page.getByTestId("party-container")).toHaveCount(1);
  await expect(page.getByTestId("party-front")).toHaveCount(1);
  expect(await party(page, (p) => p.stage())).toBe("globe");
  for (let i = 0; i < 3; i++) await button.click();
  await expect(page.getByTestId("party-container")).toHaveCount(0);
  await expect(page.locator("canvas[data-testid^=party]")).toHaveCount(0);
  await expect(blurb(page)).toBeVisible();
});

test("the party escalates through its stages and loops crazier", async ({ page }) => {
  await startParty(page);
  const seen: Record<string, unknown> = {};
  for (const stage of ["globe", "drop", "disco", "flip", "swarm", "breakout", "vortex", "nova"] as const) {
    await page.evaluate((s) => window.__party!.seekStage(s, 0, 0.5), stage);
    await expect.poll(() => party(page, (p) => p.stage())).toBe(stage);
    const f = await party(page, (p) => p.frames());
    await expect.poll(() => party(page, (p) => p.frames())).toBeGreaterThan(f + 1);
    seen[stage] = await party(page, (p) => ({ shell: p.shell(), gravity: p.gravity(), balls: p.balls() }));
  }
  expect((seen.globe as { shell: boolean }).shell).toBe(true);
  expect((seen.drop as { shell: boolean }).shell).toBe(false);
  expect((seen.vortex as { gravity: number[] }).gravity).toEqual([0, 0, 0]);

  const directions = new Set<string>();
  for (let i = 0; i < 4; i++) {
    await page.evaluate((k) => window.__party!.seekStage("flip", 0, 0.3 + 4.1 * k), i);
    await page.waitForTimeout(250);
    directions.add((await party(page, (p) => p.gravity())).map(Math.sign).join());
  }
  expect(directions.size).toBeGreaterThan(2);

  await page.evaluate(() => window.__party!.seekStage("swarm", 0, 12));
  await expect.poll(() => party(page, (p) => p.balls())).toBeGreaterThan((seen.drop as { balls: number }).balls);

  await page.evaluate(() => window.__party!.seekStage("breakout", 0, 7));
  await expect.poll(() => party(page, (p) => p.plane())).toContain("matrix3d");

  await page.evaluate(() => window.__party!.seekStage("drop", 1, 1));
  await expect.poll(() => party(page, (p) => p.time().level)).toBe(1);
  expect(await party(page, (p) => p.features())).toContain("party:twist:giants");
  await page.evaluate(() => window.__party!.seekStage("drop", 3, 1));
  await expect.poll(() => party(page, (p) => p.features().filter((id) => id.startsWith("party:twist:")).length)).toBe(3);
  expect(await party(page, (p) => p.time().beat)).toBeGreaterThan(0);
  await page.evaluate(() => window.__party!.seekStage("globe", 0, 1));
  await expect.poll(() => party(page, (p) => p.plane())).toBe("");
  await page.evaluate(() => window.__party!.seekStage("drop", 0, 1));
  await expect.poll(() => party(page, (p) => p.plane())).toContain("matrix3d");
});

test("the look fills party's slots: light, tempo, floor, banner, guests and extras", { tag: "@realtime" }, async ({ page }) => {
  await startParty(page);
  await page.evaluate(async () => {
    const s: typeof import("../../src/secrets/look") = await import("/src/secrets/look.ts" as string);
    s.showMoves([
      { channel: "particles", id: "sandwich-confetti", data: { kind: "emoji", emoji: "🥪" } },
      { channel: "name", id: "rainbow" },
    ]);
  });
  await expect.poll(() => party(page, (p) => p.params()?.confetti)).toEqual({ kind: "emoji", emoji: "🥪" });
  expect(await party(page, (p) => p.params()?.banner.styles)).toEqual(["rainbow"]);

  await page.evaluate(() =>
    window.__party!.look({
      backdrop: "eclipse",
      filters: ["mirror", "blur"],
      nameStyles: ["segments", "echo", "rainbow"],
      scene: { party: true, slow: true, gravity: true, app: false, recursion: 0 },
      guests: ["/images/sandwich.webp", "/images/printer.png", "/images/sandwich.webp"],
    }),
  );
  const params = await party(page, (p) => p.params());
  expect(params).toMatchObject({ mirror: true, tempo: 0.5, floor: true, guests: ["/images/sandwich.webp", "/images/printer.png"] });
  expect(params!.banner.styles).toEqual(["rainbow", "echo", "segments"]);
  expect(await party(page, (p) => p.features())).toContain("look:eclipse");
  expect((await party(page, (p) => p.composed())).light.level).toBeCloseTo(0.45);
  await expect.poll(() => party(page, (p) => p.props().flakes)).toBeGreaterThan(10);
  const t0 = await party(page, (p) => p.time().t);
  await page.waitForTimeout(1000);
  expect((await party(page, (p) => p.time().t)) - t0).toBeLessThan(0.8);

  await page.evaluate(() => window.__party!.found(["two-moons", "satellite", "loose-logo", "disco-name", "easter-egg", "watch"]));
  await page.evaluate(() => window.__party!.seekStage("disco", 0, 2));
  await expect.poll(() => party(page, (p) => p.discos())).toBe(2);
  expect(await party(page, (p) => p.props())).toMatchObject({ satellite: true, logo: true });
  expect(await party(page, (p) => p.features())).toEqual(expect.arrayContaining(["party:addon:eggs", "party:addon:tick"]));
  await page.mouse.move(400, 300);
  await page.mouse.move(500, 320);

  await page.evaluate(() => {
    window.__party!.look(null);
    window.__party!.found([]);
  });
  await expect.poll(() => party(page, (p) => p.props())).toMatchObject({ satellite: false, logo: false, flakes: 0 });
  expect(await party(page, (p) => p.discos())).toBe(1);
  expect(await party(page, (p) => p.tempo())).toBe(1);
});

test("party features from the slots stack, and come and go mid party", async ({ page }) => {
  await startParty(page, "/?party-demo=prism,floaty");
  await expect.poll(() => party(page, (p) => p.features())).toEqual(expect.arrayContaining(["demo:floaty", "demo:prism"]));
  let c = await party(page, (p) => p.composed());
  expect(c.shapes.map((s) => s.kind)).toEqual(["icosahedron", "octahedron"]);
  expect(c.gravity).toBeCloseTo(0.15);
  expect(c.material.opacity).toBeCloseTo(0.75);

  await page.evaluate(() => window.__party!.demo("berry"));
  await page.evaluate(() => window.__party!.demo("bells"));
  await page.evaluate(() => window.__party!.demo("swirl"));
  c = await party(page, (p) => p.composed());
  expect(c.light.colors).toEqual(["berry", "plum"]);
  expect(c.layers).toContain("demo:bells/bells");
  await page.evaluate(() => window.__party!.seekStage("drop", 0, 2));
  await expect.poll(() => party(page, (p) => p.frames())).toBeGreaterThan(0);

  await page.evaluate(() => window.__party!.demo("prism", false));
  c = await party(page, (p) => p.composed());
  expect(c.shapes.map((s) => s.kind)).toEqual(["icosahedron"]);
  expect(await party(page, (p) => p.features())).not.toContain("demo:prism");
});

test("reduced motion gets a calm party that never moves the camera", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startParty(page);
  expect(await party(page, (p) => p.stage())).toBe("calm");
  await page.evaluate(() => window.__party!.seek(200));
  await expect.poll(() => party(page, (p) => p.shell())).toBe(false);
  expect(await party(page, (p) => p.gravity())).toEqual([0, 0, 0]);
  expect(await party(page, (p) => p.stage())).toBe("calm");
  const c = await party(page, (p) => p.composed());
  expect(c.light.strobe).toBe(0);
  expect(c.gravity).toBe(0);
  for (let i = 0; i < 5; i++) {
    expect(await party(page, (p) => p.plane())).toBe("");
    await page.waitForTimeout(200);
  }
  expect(await party(page, (p) => p.balls())).toBeLessThanOrEqual(48);
});

test("the party pauses with the tab, caps the pixel ratio and cleans up mid breakout", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "devicePixelRatio", { get: () => 3, configurable: true }));
  await startParty(page);
  expect(await party(page, (p) => p.dpr())).toEqual([1.5, 1.5]);

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const paused = await party(page, (p) => [p.frames(), p.time().t]);
  await page.waitForTimeout(500);
  expect(await party(page, (p) => [p.frames(), p.time().t])).toEqual(paused);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => party(page, (p) => p.frames())).toBeGreaterThan(paused[0]);

  await page.evaluate(() => window.__party!.seekStage("breakout", 0, 7));
  const plane = page.locator("[data-party-plane]");
  await expect.poll(() => plane.evaluate((el) => el.style.transform)).toContain("matrix3d");
  await navButton(page, "party").click();
  await expect(page.getByTestId("party-container")).toHaveCount(0);
  expect(await plane.evaluate((el) => el.style.transform)).toBe("");
  expect(await page.evaluate(() => window.__party!)).toBeUndefined();
  await page.mouse.click(300, 400);

  await navButton(page, "party").click();
  await page.waitForFunction(() => !!window.__party);
  expect(await party(page, (p) => p.stage())).toBe("globe");
  await navButton(page, "party").click();
  await expect(page.getByTestId("party-front")).toHaveCount(0);
});

test("three.js only loads once the party starts", { tag: "@realtime" }, async ({ page }) => {
  const heavy: string[] = [];
  page.on("request", (r) => /three|matter|features\/party\/scene/.test(r.url()) && heavy.push(r.url()));
  await openHome(page);
  await page.waitForTimeout(500);
  expect(heavy).toEqual([]);
  await navButton(page, "party").click();
  await page.waitForFunction(() => !!window.__party);
  expect(heavy.some((u) => /three/.test(u))).toBe(true);
  expect(heavy.some((u) => /matter/.test(u))).toBe(false);
});

test("hidden places in the party report to whoever listens", { tag: "@realtime" }, async ({ page }) => {
  await startParty(page);
  await page.evaluate(async () => {
    const h: typeof import("../../src/features/party/hideouts") = await import("/src/features/party/hideouts.ts" as string);
    const w = window as unknown as { heard: string[] };
    w.heard = [];
    for (const id of h.HIDEOUTS) h.onHideout(id, (e) => w.heard.push(e.detail ? `${e.id}:${e.detail}` : e.id));
    h.addCombo({ id: "warm", steps: [{ tint: "berry" }, { tint: "gold" }] });
  });
  const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  const settle = async () => {
    const f = await party(page, (p) => p.frames());
    await expect.poll(() => party(page, (p) => p.frames())).toBeGreaterThanOrEqual(f + 2);
  };
  await page.evaluate(() => window.__party!.seekStage("drop", 0, 9));

  let spots = 0;
  const spot = async (i: number, z = 2) => {
    const sx = 160 + 90 * (spots++ % 4);
    const [x, y] = await page.evaluate((sx) => window.__party!.toWorld(sx, 440), sx);
    await page.evaluate(([i, x, y, z]) => window.__party!.hold(i, x, y, z), [i, x, y, z]);
  };

  const odd = await party(page, (p) => p.find({ odd: true }));
  expect(odd).toBeGreaterThanOrEqual(0);
  await spot(odd);
  await clickBall(page, odd);
  await expect.poll(heard).toContain("odd-ball");

  const plain = await party(page, (p) => p.find({ odd: false, tint: "crystal" }));
  for (let k = 0; k < 4; k++) {
    await spot(plain);
    await clickBall(page, plain);
  }
  await expect.poll(heard).toContain("juggle");

  for (const tint of ["berry", "gold"] as const) {
    const i = await page.evaluate((tint) => window.__party!.find({ odd: false, tint }), tint);
    await spot(i);
    await clickBall(page, i);
  }
  await expect.poll(heard).toContain("combo:warm");

  await page.evaluate(() => window.__party!.seekStage("breakout", 0, 0.6));
  await settle();
  const near = await party(page, (p) => p.find({ odd: false, tint: "go" }));
  await spot(near, 4.5);
  await clickBall(page, near);
  await expect.poll(heard).toContain("catch");

  await page.evaluate(() => window.__party!.seekStage("vortex", 0, 3));
  await settle();
  const eye = await page.evaluate(() => {
    const [w, h] = [window.innerWidth, window.innerHeight];
    return { x: w / 2, y: h / 2 };
  });
  await page.mouse.click(eye.x, eye.y);
  await expect.poll(heard).toContain("eye");

  await page.evaluate(() => window.__party!.seekStage("disco", 0, 4));
  await expect.poll(() => party(page, (p) => p.discos())).toBe(1);
  const ball = await party(page, (p) => p.find({ odd: false, front: false }));
  for (let k = 0; k < 3 && !(await heard()).includes("mirror"); k++) {
    const d = (await party(page, (p) => p.disco()))!;
    const r = await page.evaluate((i) => window.__party!.ball(i)!.r, ball);
    await page.evaluate(([i, x, y, z]) => window.__party!.hold(i, x, y, z), [ball, d.position[0], d.position[1] - d.r - r - 0.4, d.position[2]]);
    await clickBall(page, ball);
    await page.waitForTimeout(400);
  }
  await expect.poll(heard).toContain("mirror");

  await page.evaluate(() => window.__party!.seekStage("drop", 3, 1));
  await expect.poll(heard).toContain("encore");
  expect((await party(page, (p) => p.fired())).map((e) => e.id)).toEqual(expect.arrayContaining(["odd-ball", "juggle", "combo", "catch", "eye", "encore", "mirror"]));
});

for (const [width, height] of [[1280, 800], [1440, 900]]) {
  test(`at ${width}x${height} every control shown in party mode takes a real click, and the card's links do again once it is over`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startParty(page);
    await expect(blurb(page)).toBeHidden();
    await page.waitForTimeout(800);
    const covered = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("a[href], button")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).pointerEvents !== "none";
        })
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        })
        .map((el) => el.getAttribute("aria-label") || el.textContent?.trim()),
    );
    expect(covered, "controls on screen in party mode with something else on top").toEqual([]);
    const changelogButton = (await navButton(page, "changelog").boundingBox())!;
    await page.mouse.move(changelogButton.x + changelogButton.width / 2, changelogButton.y + changelogButton.height / 2, { steps: 6 });
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId("changelog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("changelog")).toHaveCount(0);

    await navButton(page, "party").click();
    await expect(blurb(page)).toBeVisible();
    const link = page.getByRole("button", { name: "past versions of the site", exact: true });
    const onTop = () => link.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const settling = el.closest(".blurb-container")!.getAnimations({ subtree: true }).some((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity);
      return !settling && r.width > 1 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    await expect.poll(onTop, { message: "past versions of the site is the top thing under the pointer", timeout: 10_000 }).toBe(true);
    const past = (await link.boundingBox())!;
    await page.mouse.move(past.x + past.width / 2, past.y + past.height / 2, { steps: 6 });
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId("changelog")).toBeVisible();
  });
}

test.describe("frame budget", () => {
test.use({ lite: false });
test("each party frame stays cheap: one style pass, no layout, a few DOM writes, and confetti that does not pile up when frames are slow", async ({ page }) => {
  await startParty(page);
  await page.waitForTimeout(1000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const counts = async () => {
    const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
    return { style: m.RecalcStyleCount, layout: m.LayoutCount, frames: await party(page, (p) => p.frames()) };
  };
  for (const [stage, at] of [["disco", 0.5], ["breakout", 0.4]] as const) {
    await page.evaluate(([s, p]) => window.__party!.seekStage(s, 0, p), [stage, at] as const);
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const w = window as unknown as { __writes: number; __writeWatch: MutationObserver };
      w.__writes = 0;
      w.__writeWatch = new MutationObserver((l) => (w.__writes += l.length));
      w.__writeWatch.observe(document.body, { attributes: true, childList: true, subtree: true, characterData: true });
    });
    const a = await counts();
    // waits in the page, since every Playwright call lays the page out itself; over 60 frames the two readings barely count
    await page.evaluate(
      (until) =>
        new Promise<void>((done) => {
          const look = () => (window.__party!.frames() >= until ? done() : void requestAnimationFrame(look));
          look();
        }),
      a.frames + 60,
    );
    const b = await counts();
    const writes = await page.evaluate(() => {
      const w = window as unknown as { __writes: number; __writeWatch: MutationObserver };
      w.__writeWatch.disconnect();
      return w.__writes;
    });
    const n = b.frames - a.frames;
    expect((b.style - a.style) / n, `${stage}: style recalcs per frame`).toBeLessThanOrEqual(1.5);
    expect((b.layout - a.layout) / n, `${stage}: layouts per frame`).toBeLessThanOrEqual(0.5);
    expect(writes / n, `${stage}: DOM writes per frame`).toBeLessThanOrEqual(6.5);
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.waitForTimeout(2000);
  expect(await party(page, (p) => p.sprinkles()), "confetti pieces in the air with slow frames").toBeLessThanOrEqual(900);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
});
});
