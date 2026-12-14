import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { nameEl, openHome, waitForEntrance } from "../support/site";

const canvas = (page: Page) => page.getByTestId("particle-portrait");
const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const pocketHost = (page: Page) => page.getByTestId("pocket");

const wear = (page: Page, props: string[]) =>
  page.addInitScript((p) => {
    if (sessionStorage.getItem("looks")) return;
    sessionStorage.setItem("looks", JSON.stringify({ v: 1, persona: [], particles: [], backdrop: [], filter: [], name: [], marks: [], props: p, scene: [] }));
  }, props);

const seedPocket = (page: Page, items: string[], found: string[]) =>
  page.addInitScript(([i, f]) => {
    if (sessionStorage.getItem("__pocketSeeded") || (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload") return;
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: i, found: f, held: null }));
    sessionStorage.setItem("__pocketSeeded", "1");
  }, [items, found]);

const storedFinds = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []) as string[]);

const setProps = (page: Page, props: string[]) =>
  page.evaluate(`import("/src/secrets/look.ts").then((m) => m.setLooks({ ...m.currentLooks(), props: ${JSON.stringify(props)} }))`);

const diff = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async ([a, b]) => {
      const read = async (b64: string) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const g = new OffscreenCanvas(img.width, img.height).getContext("2d")!;
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, img.width, img.height).data;
      };
      const [x, y] = await Promise.all([read(a), read(b)]);
      let sum = 0;
      for (let i = 0; i < x.length; i += 4) sum += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
      return sum / (x.length / 4) / 3;
    },
    [a.toString("base64"), b.toString("base64")] as const,
  );

async function highFives(page: Page, n: number) {
  for (let i = 0; i < n; i++) await highFive(page).click();
}

test.describe("the ten high five face", () => {
  test.slow();

  test("the hat turns into facets with the face, flies with it, and comes off and back on without breaking the face", async ({ page }) => {
    await wear(page, ["hat"]);
    await openHome(page);
    await waitForEntrance(page);
    await expect(page.getByTestId("prop-hat")).toBeVisible();
    const box = (await page.getByTestId("prop-hat").boundingBox())!;
    const clip = { x: box.x + box.width * 0.25, y: box.y + box.height * 0.1, width: box.width * 0.5, height: box.height * 0.6 };
    const plain = await page.screenshot({ clip });
    await highFives(page, 10);
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
    await expect(page.getByTestId("prop-hat")).toHaveCount(0);
    await expect(canvas(page)).toHaveAttribute("data-motion", "moving");
    await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 20_000 });
    const dressed = await page.evaluate(() => window.__portrait!.count());
    const faceted = await page.screenshot({ clip });

    await setProps(page, []);
    await expect.poll(() => page.evaluate(() => window.__portrait!.count())).toBeLessThan(dressed);
    await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 20_000 });
    const bare = await page.screenshot({ clip });
    expect(await diff(page, plain, faceted)).toBeLessThan((await diff(page, plain, bare)) * 0.6);

    await setProps(page, ["hat"]);
    await expect.poll(() => page.evaluate(() => window.__portrait!.count())).toBe(dressed);
    await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 20_000 });
    expect((await page.evaluate(() => window.__portrait!.modes()))[1]).toBe(dressed);
    await expect(page.getByTestId("prop-hat")).toHaveCount(0);
  });
});

test("printing lays out the printer, not his face, before the print is taken", async ({ page }) => {
  await openHome(page);
  await page.emulateMedia({ media: "print" });
  const printed = await page.evaluate(() => {
    dispatchEvent(new Event("beforeprint"));
    const img = document.querySelector<HTMLImageElement>('img[alt="Addison"]')!;
    return { src: img.getAttribute("src"), shown: getComputedStyle(img).display !== "none" && getComputedStyle(img).opacity === "1", name: document.querySelector("[data-testid=name]")!.textContent };
  });
  expect(printed).toEqual({ src: "/images/printer.png", shown: true, name: "Printer" });
  expect((await page.pdf()).byteLength).toBeGreaterThan(1000);
});

test("loading the home page prints only the blurry face line to the console", async ({ page }) => {
  const lines: string[] = [];
  page.on("console", (m) => {
    if (!m.text().startsWith("[vite]")) lines.push(`${m.type()}: ${m.text()}`);
  });
  await openHome(page);
  await waitForEntrance(page);
  await page.waitForTimeout(1500);
  expect(lines).toEqual(["log: blurry face"]);
});

test.describe("with a clean profile", () => {
  test.use({ access: "none" });

  for (const path of ["/", "/moon", "/vault", "/arcade", "/projects", "/lab", "/station", "/galaxy", "/garden", "/desk", "/lost", "/inside", "/lighthouse", "/ringline", "/drive-in", "/hyperbolic", "/illusions", "/impossible"])
    test(`no pocket shows on ${path} before anything is found`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("load");
      await page.waitForTimeout(2500);
      await expect(pocketHost(page)).toHaveCount(0);
    });

  test("reset entire website asks first, then wipes everything and reloads", async ({ page }) => {
    await seedPocket(page, ["lint"], ["lint"]);
    await openHome(page);
    await page.getByTestId("pocket-pouch").click();
    const panel = page.getByTestId("pocket-panel");
    await panel.getByRole("button", { name: "Reset entire website" }).click();
    await expect(panel).toContainText("Are you sure? This will lose all your progress.");
    await panel.getByRole("button", { name: "No" }).click();
    await expect(panel.getByRole("button", { name: "Reset entire website" })).toBeVisible();
    expect(await storedFinds(page)).toEqual(["lint"]);
    await panel.getByRole("button", { name: "Reset entire website" }).click();
    await Promise.all([page.waitForEvent("load"), panel.getByRole("button", { name: "Yes, reset" }).click()]);
    await expect(nameEl(page)).toHaveText("Addison Goolsbee");
    expect(await storedFinds(page)).toEqual([]);
    await page.waitForTimeout(1000);
    await expect(pocketHost(page)).toHaveCount(0);
  });
});

test("finds survive a walk from home to the moon and back", async ({ page }) => {
  test.slow();
  const finds = ["lint", "moon-dust", "word:moon", "big-man"];
  await seedPocket(page, ["lint", "moon-dust"], finds);
  await openHome(page);
  await waitForEntrance(page);
  const moon = page.getByTestId("moon");
  await expect(moon).toHaveAttribute("data-state", "home");
  const box = (await moon.boundingBox())!;
  for (let i = 0; i < 4; i++) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(250);
  }
  await expect(page).toHaveURL(/\/moon$/, { timeout: 15_000 });
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  expect(await storedFinds(page)).toEqual(expect.arrayContaining(finds));
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await page.evaluate(() => document.exitPointerLock());
  await page.getByTestId("moon-home").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nameEl(page)).toHaveText("Addison Goolsbee");
  await page.waitForTimeout(1000);
  expect(await storedFinds(page)).toEqual(expect.arrayContaining(finds));
  await expect(pocketHost(page)).toHaveAttribute("data-count", String(finds.length));
});
