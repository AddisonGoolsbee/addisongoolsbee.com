import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, changelog, expectPortrait, SANDWICH_PORTRAIT, nameEl, navButton, openHome, portraits, typeSecret, waitForEntrance } from "../support/site";

const emojiDrawn = (page: import("@playwright/test").Page) =>
  page.evaluate(() => [...new Set([...document.querySelectorAll("[data-testid=starfield] .star[data-sprite]")].map((e) => e.textContent ?? ""))]);

for (const spelling of ["bicycle man", "BICYCLE MAN", "bicycleman"]) {
  test(`typing '${spelling}' turns the stars into emoji`, { tag: "@realtime" }, async ({ page }) => {
    await openHome(page);
    expect(await emojiDrawn(page)).toEqual([]);
    await typeSecret(page, spelling);
    await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
    await expect.poll(() => emojiDrawn(page)).toHaveLength(1);
    expect((await emojiDrawn(page))[0].trim()).not.toBe("");
    await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 2_000 });
  });
}

for (const [word, id] of [["tidy", "normalize"]]) {
  test(`typing '${word}' puts the page back to normal and keeps every find`, async ({ page }) => {
    await openHome(page, "/?recursion=2#somewhere");
    await typeSecret(page, "bicycle man");
    await expect.poll(() => emojiDrawn(page)).toHaveLength(1);
    await nameEl(page).click();
    await expect(nameEl(page)).toHaveText("Sandwich");
    await expectPortrait(page, SANDWICH_PORTRAIT);
    await navButton(page, "party").click();
    await expect(page.getByTestId("party-container")).toBeAttached();
    await page.evaluate(() => {
      document.title = "changed";
    });
    await navButton(page, "changelog").click();
    await expect(changelog(page)).toBeVisible();
    const kept = await page.evaluate(() => [localStorage.getItem("keys"), localStorage.getItem("pocket")]);

    await typeSecret(page, word);
    await expect(page.getByTestId("party-container")).toHaveCount(0);
    await expect(changelog(page)).toHaveCount(0);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expectPortrait(page, "/images/profile.webp");
    await expect(portraits(page)).toHaveCount(1);
    await expect(page).toHaveTitle(DEFAULT_NAME);
    expect(new URL(page.url()).hash).toBe("");

    await expect(page.getByTestId("pocket")).toHaveCount(1);
    const now = await page.evaluate(() => [localStorage.getItem("keys"), JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []]);
    expect(now[0]).toBe(kept[0]);
    expect(now[1]).toEqual(expect.arrayContaining([...(JSON.parse(kept[1] ?? "{}").found ?? []), `word:${id}`]));

    const drawsBefore = await page.evaluate(() => window.__probe.arcs);
    await expect.poll(() => page.evaluate(() => window.__probe.arcs)).toBeGreaterThan(drawsBefore + 50);
  });
}

const faceShot = async (page: import("@playwright/test").Page) => {
  const box = (await portraits(page).first().boundingBox())!;
  const clip = { x: box.x + box.width * 0.25, y: box.y + box.height * 0.15, width: box.width * 0.5, height: box.height * 0.5 };
  return (await page.screenshot({ clip, animations: "disabled" })).toString("base64");
};
const faceDiff = (page: import("@playwright/test").Page, a: string, b: string) =>
  page.evaluate(async ([a, b]) => {
    const read = async (src: string) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, img.width, img.height).data;
    };
    const [x, y] = await Promise.all([read(a), read(b)]);
    let sum = 0;
    for (let i = 0; i < x.length; i += 4) sum += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
    return sum / (x.length / 4) / 3;
  }, [a, b] as const);

test("twelve High fives leave the face in pieces, and typing 'tidy' brings the photo back", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const photo = await faceShot(page);
  const five = page.getByRole("button", { name: "Clap", exact: true });
  for (let i = 0; i < 12; i++) await five.click();
  const canvas = page.getByTestId("particle-portrait");
  await expect(canvas).toHaveAttribute("data-portrait", "particles", { timeout: 10_000 });
  await expect(canvas).toHaveAttribute("data-motion", "still", { timeout: 20_000 });
  const pieces = await faceDiff(page, photo, await faceShot(page));
  await page.mouse.click(10, 790);
  await typeSecret(page, "tidy");
  await expect(canvas).toHaveAttribute("data-portrait", "plain");
  await expect.poll(async () => faceDiff(page, photo, await faceShot(page)), { message: "the face still looks like pieces" }).toBeLessThan(pieces / 4);
  await expect(page.getByTestId("pocket")).toHaveCount(1);
});

test("typing 'tidy' turns a turned page back to the front", async ({ page }) => {
  await openHome(page);
  const corner = page.getByTestId("backstage-corner");
  await corner.focus();
  await page.keyboard.press("Enter");
  await expect(corner).toHaveAttribute("data-state", "back", { timeout: 10_000 });
  await typeSecret(page, "tidy");
  await expect(corner).toHaveAttribute("data-state", "front", { timeout: 10_000 });
});

test("reset sends a thrown moon home", async ({ page }) => {
  await openHome(page);
  const moon = page.getByTestId("moon");
  const center = async () => {
    const b = (await moon.boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const settled = async () => {
    const a = await center();
    await page.waitForTimeout(400);
    return JSON.stringify(a) === JSON.stringify(await center());
  };
  await expect.poll(settled).toBe(true);
  const home = await center();
  await page.mouse.move(home.x, home.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(home.x - i * 40, home.y + i * 10);
  await page.mouse.up();
  await expect.poll(async () => Math.hypot((await center()).x - home.x, (await center()).y - home.y)).toBeGreaterThan(100);
  await typeSecret(page, "tidy");
  await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
  await expect.poll(async () => Math.hypot((await center()).x - home.x, (await center()).y - home.y), { timeout: 15_000 }).toBeLessThan(3);
});
