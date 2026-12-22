import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { openHome, waitForEntrance } from "../support/site";

type Hook = { award(id: string): boolean; won(): string[]; reset(): void };
type Room = { colors(): number; stand(x: number, y: number, z: number): void; facePoint(x: number, y: number, z: number): void; pedestal(id: string): number[] };

declare global {
  interface Window {
    __trophies: Hook;
  }
}

const moment = (page: Page) => page.getByTestId("trophy-moment");
const room = (page: Page) => page.getByTestId("trophy-room");
const roomProbe = <T>(page: Page, fn: string) => page.evaluate((f) => new Function("p", `return (${f})(p)`)((window as unknown as { __trophyRoom: Room }).__trophyRoom) as T, fn);

async function fresh(page: Page) {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.goto("/");
  await page.evaluate(() => localStorage.removeItem("trophies"));
  await page.goto("/");
  await page.waitForFunction(() => !!window.__trophies);
}

test.describe("trophies", () => {
  test("a won trophy flies in, says where it went and stands in the trophy room", { tag: "@draw" }, async ({ page }) => {
    await fresh(page);
    expect(await page.evaluate(() => window.__trophies.award("ten-million"))).toBe(true);
    await expect(moment(page)).toHaveAttribute("data-trophy", "ten-million");
    await expect(page.getByTestId("trophy-moment-name")).toHaveText("Ten Million Claps");
    await expect(moment(page)).toHaveAttribute("data-phase", "hold", { timeout: 10_000 });
    await expect(moment(page)).toHaveAttribute("data-phase", "out", { timeout: 10_000 });
    await expect(page.getByRole("status").filter({ hasText: "Added to trophy room" })).toBeVisible();
    await expect(moment(page)).toHaveCount(0, { timeout: 10_000 });
    expect(await page.evaluate(() => window.__trophies.award("ten-million"))).toBe(false);
    await page.waitForTimeout(300);
    await expect(moment(page)).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("trophies")!).won.map((w: { id: string }) => w.id))).toEqual(["ten-million"]);

    await page.goto("/trophies");
    await expect(room(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(room(page)).toHaveAttribute("data-earned", "ten-million");
    await expect(room(page)).toHaveAttribute("data-shown", "ten-million", { timeout: 20_000 });
    const [x, , z] = await roomProbe<number[]>(page, "(p) => p.pedestal('ten-million')");
    await page.evaluate(([x, z]) => {
      const p = (window as unknown as { __trophyRoom: Room }).__trophyRoom;
      p.stand(x * 0.55, 0, z * 0.55);
      p.facePoint(x, 1.4, z);
    }, [x, z]);
    expect(await roomProbe<number>(page, "(p) => p.colors()")).toBeGreaterThan(12);
    await page.getByTestId("trophy-room-home").click();
    await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
    await expect(room(page)).toHaveCount(0);
    expect(await page.evaluate(() => "__trophyRoom" in window)).toBe(false);
  });

  test("with reduced motion the trophy fades in and out without flying", { tag: "@realtime" }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fresh(page);
    await page.evaluate(() => window.__trophies.award("faster-than-addison"));
    await expect(moment(page)).toHaveAttribute("data-trophy", "faster-than-addison");
    await expect(moment(page)).toHaveAttribute("data-phase", "out", { timeout: 10_000 });
    await expect(page.getByRole("status").filter({ hasText: "Added to trophy room" })).toBeVisible();
    await expect(moment(page)).toHaveCount(0, { timeout: 10_000 });
  });

  test("once there is a trophy the ring bloom lands in the trophy room", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fresh(page);
    await page.evaluate(() => localStorage.setItem("trophies", JSON.stringify({ v: 1, won: [{ id: "every-beacon", at: 1 }] })));
    await page.goto("/galaxy");
    await expect(page.getByTestId("galaxy-world")).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(page.getByTestId("galaxy-world")).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
    await expect(page.getByTestId("galaxy-world")).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
    await page.waitForFunction(() => !!window.__galaxy);
    await page.evaluate(() => window.__galaxy!.pad("wick-ring"));
    await page.waitForTimeout(300);
    await page.keyboard.down("Space");
    await expect(page).toHaveURL(/\/trophies$/, { timeout: 10_000 });
    await page.keyboard.up("Space");
    await expect(room(page)).toHaveAttribute("data-arrived", "hall");
    await expect(room(page)).toHaveAttribute("data-shown", "every-beacon", { timeout: 20_000 });
  });

  test("once there is a trophy the home ring planet leads to the trophy room", async ({ page }) => {
    await fresh(page);
    await page.evaluate(() => localStorage.setItem("trophies", JSON.stringify({ v: 1, won: [{ id: "every-beacon", at: 1 }] })));
    await openHome(page);
    await waitForEntrance(page);
    await expect(page.getByTestId("destination-ring")).toHaveAttribute("aria-label", "Trophy room");
    await expect(page.getByTestId("destination-ring")).toHaveAttribute("href", "/trophies");
    await page.getByTestId("destination-ring").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/trophies$/, { timeout: 15_000 });
    await expect(room(page)).toHaveAttribute("data-arrived", "home-hall");
    await expect(room(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  });

  test("a trophy puts the trophy planet on the home page even before the projects planet is found", async ({ page }) => {
    await fresh(page);
    await page.evaluate(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon"] })));
    await openHome(page);
    await waitForEntrance(page);
    await expect(page.getByTestId("planet-ring")).toHaveCount(0);
    await page.evaluate(() => window.__trophies.award("ten-million"));
    await expect(moment(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("destination-ring")).toHaveAttribute("href", "/trophies");
    await page.getByTestId("destination-ring").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/trophies$/, { timeout: 15_000 });
    await expect(room(page)).toHaveAttribute("data-shown", "ten-million", { timeout: 20_000 });
  });

  test("the well in the floor drops into the projects sphere", async ({ page }) => {
    await fresh(page);
    await page.evaluate(() => localStorage.setItem("trophies", JSON.stringify({ v: 1, won: [{ id: "last-secret", at: 1 }] })));
    await page.goto("/trophies");
    await expect(room(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(room(page)).toHaveAttribute("data-well", "open");
    await page.evaluate(() => (window as unknown as { __trophyRoom: Room }).__trophyRoom.stand(0, -0.5, -3.6));
    await expect(page).toHaveURL(/\/projects$/, { timeout: 10_000 });
    await expect(page.getByTestId("projects")).toHaveAttribute("data-arrived", "hall-well", { timeout: 20_000 });
  });
});
