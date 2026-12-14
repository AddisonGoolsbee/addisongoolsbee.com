import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { expect, readProbe, test } from "../support/fixtures";
import { OPEN, REWARDS } from "../../src/worlds/arcade/rewards";
import { LOCK_LINES } from "../../src/worlds/arcade/room/textures";

const dir = (...p: string[]) => resolve(__dirname, "../..", ...p);
const games = readdirSync(dir("src/worlds/arcade/games"), { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => {
    const meta = readFileSync(dir("src/worlds/arcade/games", e.name, "meta.ts"), "utf8");
    const built = existsSync(dir("public/arcade-games", e.name, "index.html"));
    return { id: e.name, title: /title: "([^"]+)"/.exec(meta)![1], present: built || !/optional: true/.test(meta), keyed: /^\s*key: "/m.test(meta) };
  })
  .filter((g) => g.present);
const ROTUNDA = ["forage", "juggle", "jugs"];
const open = games.filter((g) => OPEN.includes(g.id));
const hidden = games.filter((g) => g.id in REWARDS || g.keyed || ROTUNDA.includes(g.id));

type Probe = {
  stand(key: string, distance: number, side?: number): void;
  veils(): string[];
  standDock(distance: number): void;
  press(code: string, down: boolean): void;
  dock(): { ride: string; swing: number; locked: boolean };
};
const arcade = (page: Page) => page.getByTestId("arcade");
const room = (page: Page) => page.getByTestId("arcade-room");
const veils = (page: Page) => page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.veils());
const reachable = (page: Page) => page.getByRole("group", { name: "Things you can reach" }).getByRole("button");

async function standAt(page: Page, key: string, distance: number) {
  await page.evaluate(([k, d]) => (window as unknown as { __arcade: Probe }).__arcade.stand(k as string, d as number), [key, distance] as const);
  const box = (await room(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

const exactly = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

test.describe("a visitor with no finds", () => {
  test.use({ access: "none" });

  test("plays only the open cabinets, and the sheets give nothing away", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    expect((await veils(page)).sort()).toEqual(hidden.map((g) => g.id).sort());
    for (const g of open) {
      await standAt(page, g.id, 1.6);
      await expect(reachable(page), g.id).toHaveText([exactly(g.title)]);
    }
    for (const g of hidden) {
      await standAt(page, g.id, 1.6);
      await expect(reachable(page), g.id).toHaveText(["Locked"]);
      await expect(room(page)).not.toHaveAttribute("data-hover", g.id);
    }
    const table = page.getByRole("table", { name: /Your best run on every cabinet/ });
    await expect(table.getByRole("rowheader")).toHaveText(open.map((g) => g.title).sort((a, b) => a.localeCompare(b)));
    const dom = await page.evaluate(() => {
      const attrs = [...document.querySelectorAll("*")].flatMap((el) => [...el.attributes].map((a) => a.value));
      return [document.body.innerText, document.body.textContent ?? "", document.title, ...attrs].join("\n");
    });
    const drawn = (await readProbe(page)).canvasText.join("\n");
    for (const line of LOCK_LINES) expect(drawn, "the lock tag on every sheet").toContain(line);
    for (const g of hidden) {
      const word = new RegExp(`\\b${g.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      expect(word.test(dom), `${g.title} in the DOM`).toBe(false);
      expect(word.test(drawn), `${g.title} on a canvas`).toBe(false);
    }
    await page.goto(`/arcade?game=${hidden.find((g) => g.id in REWARDS)!.id}`);
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
  });

  test("clicking a locked cabinet rattles its sheet and padlock and plays nothing", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    const g = hidden.find((x) => x.id === "echo")!;
    await standAt(page, g.id, 1.6);
    await expect(reachable(page)).toHaveText(["Locked"]);
    await reachable(page).press("Enter");
    await page.waitForTimeout(400);
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    expect(await veils(page)).toContain(g.id);
  });

  test("setting a best and pressing the board pockets the token, and Flinch comes out from under its sheet", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:needle:best", "8"));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    expect(await veils(page)).toContain("flinch");
    await standAt(page, "board", 1.6);
    await expect(room(page)).toHaveAttribute("data-hover", "board");
    const box = (await room(page).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /\btoken\b/);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("arcade-board")).toHaveCount(0);
    await standAt(page, "flinch", 3);
    await expect.poll(() => veils(page)).not.toContain("flinch");
    await standAt(page, "flinch", 1.6);
    await expect(reachable(page)).toHaveText(["Flinch"]);
    await expect(page.getByRole("rowheader", { name: "Flinch", exact: true })).toHaveCount(1);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("arcade:unveiled")!))).toContain("flinch");
    expect(await veils(page)).toContain("hew");
    expect((await veils(page)).length).toBe(hidden.length - 1);
  });

  test("the LAUNCH door goes dark without the galaxy, and pressing it clunks and stays put", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "door", 1.6);
    await expect(reachable(page)).toHaveText(["Launch"]);
    await reachable(page).press("Enter");
    await reachable(page).press("Enter");
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired)).toContain("locked.clunk");
    await page.waitForTimeout(600);
    await expect(page).toHaveURL(/\/arcade$/);
  });

  test("the FREIGHT dock wears a padlock, rattles and stays shut until the vault is open", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    const dock = () => page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.dock());
    expect((await dock()).locked).toBe(true);
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.standDock(3.4));
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(2500);
    await page.keyboard.up("KeyW");
    const d = await dock();
    expect(d.ride).toBe("");
    expect(Math.abs(d.swing)).toBeLessThan(0.05);
    await expect(room(page)).not.toHaveAttribute("data-phase", "ride");
    await expect(page).toHaveURL(/\/arcade$/);
  });

  test("a find made elsewhere is unveiled the next time they walk in", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    expect(await veils(page)).toContain("echo");
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["home-backstage"], found: ["home-backstage"], held: null })));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    expect(await veils(page)).toContain("echo");
    await expect(page.getByRole("rowheader", { name: "Echo", exact: true })).toHaveCount(0);
    await standAt(page, "echo", 3);
    await expect.poll(() => veils(page)).not.toContain("echo");
    await standAt(page, "echo", 1.6);
    await expect(reachable(page)).toHaveText(["Echo"]);
    await expect(page.getByRole("rowheader", { name: "Echo", exact: true })).toHaveCount(1);
  });

  test("a first visit with finds already made opens their cabinets without a sheet", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["lint"], held: null })));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    expect(await veils(page)).not.toContain("hew");
    expect(await veils(page)).toContain("flinch");
  });
});

test("the default visitor holds every find in the map, so every cabinet plays", async ({ page }) => {
  await page.goto("/arcade");
  await expect(arcade(page)).toHaveAttribute("data-room", "ready");
  expect(await veils(page)).toEqual([]);
});
