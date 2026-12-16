import { test, expect } from "../support/fixtures";
import { openHome, secretMessage } from "../support/site";
import type { Page } from "@playwright/test";

type Point = [number, number, number];
interface Door {
  door: Point;
  front: Point;
  yard: Point;
  talk: string | null;
  line: number;
  text: string;
  skip(): void;
}
interface Probe {
  face(p: Point): void;
  stand(p: Point, toward: Point): void;
  neighbor(): Door;
}

const SHOTS = process.env.NEIGHBOR_SHOTS;
const world = (page: Page) => page.getByTestId("moon-world");
const door = (page: Page) => page.evaluate(() => (window as unknown as { __moon: Probe }).__moon.neighbor()) as Promise<Omit<Door, "skip">>;
const pocket = (page: Page, fn: "give" | "hold", id: string) => page.evaluate(([fn, id]) => (window as any).__pocket[fn](id), [fn, id] as const);
const centre = (page: Page) => [page.viewportSize()!.width / 2, page.viewportSize()!.height / 2] as const;
async function holdLetter(page: Page, id: string) {
  await pocket(page, "hold", id);
  await expect(page.getByTestId("neighbor-letter")).toHaveAttribute("data-opening", "read");
  await page.getByTestId("neighbor-letter-close").click();
  await expect(page.getByTestId("neighbor-letter")).toHaveCount(0, { timeout: 3_000 });
}
const shot = (page: Page, name: string) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : Promise.resolve());

async function talkThrough(page: Page) {
  for (let i = 0; i < 40; i++) {
    const d = await door(page);
    if (!d.talk) return;
    await page.evaluate(() => (window as unknown as { __moon: Probe }).__moon.neighbor().skip());
    await page.waitForTimeout(40);
  }
}

async function knock(page: Page, talk: string) {
  const d = await door(page);
  if (!(await page.evaluate(() => !!document.pointerLockElement))) await page.mouse.click(...centre(page));
  await page.evaluate((p) => (window as unknown as { __moon: Probe }).__moon.face(p), d.door);
  await page.mouse.move(...centre(page));
  await expect(world(page)).toHaveAttribute("data-hover", "neighbor-door");
  await page.mouse.click(...centre(page));
  await expect(world(page)).toHaveAttribute("data-neighbor-talk", talk, { timeout: 5_000 });
}

test.use({ viewport: { width: 1440, height: 900 } });

test("a hundred and two thousand four hundred high fives mail a noise complaint", { tag: "@realtime" }, async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "102399");
    localStorage.setItem("high-fives-seal", ((102399 + 1) * 7919).toString(36));
  });
  await openHome(page);
  await page.getByRole("button", { name: "Clap", exact: true }).click();
  const letter = page.getByTestId("neighbor-letter");
  await expect(letter).toHaveAttribute("data-letter", "complaint");
  await expect(secretMessage(page)).toHaveText("Something came in the mail.");
  await expect(letter).toHaveAttribute("data-phase", "open", { timeout: 6_000 });
  await expect(letter).toContainText("I'M PISSED.");
  await expect(secretMessage(page)).toHaveCSS("opacity", "0");
  await shot(page, "letter-complaint");
  await page.getByTestId("neighbor-letter-close").click();
  await expect(letter).toHaveCount(0, { timeout: 3_000 });
  expect(await page.evaluate(() => (window as any).__pocket.found("neighbor-noise-complaint"))).toBe(true);
});

test("a visitor already past both rungs gets the complaint on the next press and the cease and desist on the one after", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "500000");
    localStorage.setItem("high-fives-seal", ((500000 + 1) * 7919).toString(36));
  });
  await openHome(page);
  const letter = page.getByTestId("neighbor-letter");
  const press = page.getByRole("button", { name: "Clap", exact: true });
  await press.click();
  await expect(letter).toHaveAttribute("data-letter", "complaint");
  await expect(letter).toHaveAttribute("data-phase", "open", { timeout: 6_000 });
  await page.getByTestId("neighbor-letter-close").click();
  await expect(letter).toHaveCount(0, { timeout: 3_000 });
  expect(await page.evaluate(() => (window as any).__pocket.found("neighbor-cease-and-desist"))).toBe(false);
  await press.click();
  await expect(letter).toHaveAttribute("data-letter", "cease");
  await expect(secretMessage(page)).toHaveText("Something came in the mail. It looks official.");
  await expect(letter).toHaveAttribute("data-phase", "open", { timeout: 6_000 });
  await expect(secretMessage(page)).toHaveCSS("opacity", "0");
  await shot(page, "letter-cease");
});

test("the neighbor talks through the door, opens it for the cease and desist, and you walk in", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["neighbor-noise-complaint"], found: ["neighbor-noise-complaint"], held: null }));
    const h = { edge: "stage-door", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] };
    history.pushState({ handoff: h }, "", "/moon");
    dispatchEvent(new PopStateEvent("popstate", { state: { handoff: h } }));
  });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  const d = await door(page);
  const standAt = (p: Point) => page.evaluate(({ p, t }) => (window as unknown as { __moon: Probe }).__moon.stand(p, t), { p, t: d.door });
  await standAt(d.yard);
  await page.waitForTimeout(600);
  await expect(world(page)).toHaveAttribute("data-neighbor-door", "shut");
  await shot(page, "base-locked");
  await standAt(d.front);
  await page.waitForTimeout(300);

  await knock(page, "");
  await holdLetter(page, "neighbor-noise-complaint");
  await knock(page, "complaint");
  await expect.poll(async () => (await door(page)).line, { timeout: 6_000 }).toBeGreaterThan(0);
  await talkThrough(page);
  await expect(world(page)).toHaveAttribute("data-neighbor-door", "shut");

  await pocket(page, "give", "neighbor-cease-and-desist");
  await holdLetter(page, "neighbor-cease-and-desist");
  await page.waitForFunction(() => (window as any).__realm.stats().ready.includes("neighbor"), null, { timeout: 30_000 });
  await knock(page, "cease");
  for (let i = 0; i < 30 && (await door(page)).line < 5; i++) {
    await page.evaluate(() => (window as unknown as { __moon: Probe }).__moon.neighbor().skip());
    await page.waitForTimeout(60);
  }
  await expect(world(page)).toHaveAttribute("data-neighbor-door", "open", { timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => (window as any).__pocket.found("quiet-power-mittens")), { timeout: 15_000 }).toBe(true);
  await shot(page, "door-open");
  await talkThrough(page);

  await page.evaluate(() => (window as unknown as { __moon: Probe }).__moon.face((window as unknown as { __moon: Probe }).__moon.neighbor().door));
  await page.keyboard.down("KeyW");
  await expect(page).toHaveURL(/\/neighbor$/, { timeout: 15_000 });
  await page.keyboard.up("KeyW");
});

test("one million six hundred thirty eight thousand four hundred claps mail a postcard after the cease and desist", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "1638399");
    localStorage.setItem("high-fives-seal", ((1638399 + 1) * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["neighbor-noise-complaint", "neighbor-cease-and-desist"], found: ["neighbor-noise-complaint", "neighbor-cease-and-desist"], held: null }));
  });
  await openHome(page);
  await page.getByRole("button", { name: /^(High five|Clap)$/ }).click();
  const card = page.getByTestId("neighbor-postcard");
  await expect(card).toHaveAttribute("data-opening", "arrive");
  await expect(secretMessage(page)).toHaveText("Something came in the mail. A postcard.");
  await expect(card).toHaveAttribute("data-phase", "front", { timeout: 3_000 });
  await expect(page.getByTestId("neighbor-postcard-front").locator("path").first()).toBeVisible();
  await shot(page, "postcard-front");
  await expect(card).toHaveAttribute("data-side", "back", { timeout: 6_000 });
  await expect(page.getByTestId("neighbor-postcard-back")).toContainText("I MOVED. DON'T.");
  await expect(page.getByTestId("neighbor-postcard-back")).toContainText("Left the door open. Still don't.");
  await page.getByTestId("neighbor-postcard-close").click();
  await expect(card).toHaveCount(0, { timeout: 3_000 });
  expect(await page.evaluate(() => (window as any).__pocket.found("neighbor-postcard"))).toBe(true);
});

test("after the postcard the moon house is empty and its back door opens onto his new planet", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.evaluate(() => {
    const ids = ["neighbor-noise-complaint", "neighbor-cease-and-desist", "quiet-power-mittens", "neighbor-postcard"];
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ids, found: ids, held: null }));
  });
  await page.goto("/neighbor");
  const root = page.getByTestId("neighbor-house");
  await page.waitForFunction(() => !!(window as any).__house, null, { timeout: 30_000 });
  await expect(root).toHaveAttribute("data-house", "empty");
  await expect(root).toHaveAttribute("data-photos", "0");
  await page.evaluate(() => ((window as any).__sameDocument = true));
  await page.waitForFunction(() => (window as any).__realm.stats().ready.includes("hush"), null, { timeout: 40_000 });
  await page.mouse.click(...centre(page));
  await page.evaluate(() => {
    (window as any).__house.stand(0, 0, -5.6);
    (window as any).__house.face(0, 1.5, -12);
  });
  await shot(page, "empty-house");
  await page.keyboard.down("KeyW");
  await expect(page).toHaveURL(/\/hush$/, { timeout: 15_000 });
  await page.keyboard.up("KeyW");
  expect(await page.evaluate(() => (window as any).__sameDocument)).toBe(true);
  const far = page.getByTestId("hush");
  await page.waitForFunction(() => !!(window as any).__far, null, { timeout: 10_000 });
  await expect(far).toHaveAttribute("data-far", "1");
  expect((await page.evaluate(() => (window as any).__far.feet()))[2]).toBeLessThan(14);
  await page.evaluate(() => {
    (window as any).__far.stand(0.5, 0, 2.2);
    const [x, y, z] = (window as any).__far.neighbor();
    (window as any).__far.face(x, y, z);
  });
  await expect(far).toHaveAttribute("data-greeted", "1", { timeout: 5_000 });
  let heard = "";
  for (let i = 0; i < 40 && !heard.includes("LIGHT YEARS"); i++) {
    await page.evaluate(() => (window as any).__far.skip());
    heard = (await page.evaluate(() => (window as any).__far.state())).text;
  }
  expect(heard).toBe("Light years. LIGHT YEARS.");
  await expect(page.getByTestId("far-talk")).toHaveCSS("opacity", "1");
  await shot(page, "hush");
});
