import { test, expect } from "../support/fixtures";
import { blurb, nameEl, DEFAULT_NAME } from "../support/site";

test("going home from projects shrinks to a black point, then the stars come in, then the page springs up", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByTestId("projects")).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __trip: string[] }).__trip = seen;
    const note = (s: string) => seen[seen.length - 1] !== s && seen.push(s);
    const watch = () => {
      const sky = document.querySelector<HTMLElement>(".sky[data-enter]");
      const card = document.querySelector<HTMLElement>("[data-testid=blurb]");
      const colored = [...document.querySelectorAll<HTMLElement>("body > div[class~=fixed] *, body > div > div[class~=fixed] *")].some((el) =>
        getComputedStyle(el).backgroundImage.includes("radial-gradient(circle at 50% 50%"),
      );
      if (colored) note("colored");
      else if (document.querySelector("[data-testid=projects]")) note("projects");
      else if (sky) note(`black stars:${getComputedStyle(sky.querySelector("[data-testid=starfield]")!).opacity !== "0" ? "in" : "out"}${card ? ` card:${getComputedStyle(card).visibility}` : ""}`);
      else if (card) note(`home card:${getComputedStyle(card).visibility}`);
      if (seen[seen.length - 1] !== "home card:visible") requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  await page.getByTestId("projects-home").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(page.locator(".sky[data-enter]")).toHaveCount(0, { timeout: 5_000 });
  await expect(blurb(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __trip: string[] }).__trip.at(-1))).toBe("home card:visible");
  const trip = await page.evaluate(() => (window as unknown as { __trip: string[] }).__trip);
  expect(trip).not.toContain("colored");
  expect(trip[0]).toBe("projects");
  expect(trip).toContain("black stars:out");
  expect(trip.at(-1)).toBe("home card:visible");
  const black = trip.indexOf("black stars:out");
  const stars = trip.findIndex((s) => s.startsWith("black stars:in"));
  expect(stars).toBeGreaterThan(black);
  expect(trip.slice(black, -1).every((s) => !s.includes("card:visible"))).toBe(true);
});

test("a plain visit to home has no black entrance", async ({ page }) => {
  await page.goto("/");
  await expect(blurb(page)).toBeVisible();
  await expect(page.locator(".sky[data-enter]")).toHaveCount(0);
});
