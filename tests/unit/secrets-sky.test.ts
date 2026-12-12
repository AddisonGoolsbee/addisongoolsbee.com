import { expect, it } from "vitest";
import { lunarAge, nearFullMoon, nearNewMoon } from "../../src/secrets/sky";

it("tracks the real lunar phase", () => {
  expect(nearNewMoon(new Date(Date.UTC(2024, 3, 8, 18, 21)))).toBe(true);
  expect(nearFullMoon(new Date(Date.UTC(2024, 3, 23, 23, 49)))).toBe(true);
  expect(nearNewMoon(new Date(Date.UTC(2024, 3, 23, 23, 49)))).toBe(false);
  expect(nearFullMoon(new Date(Date.UTC(2025, 0, 13, 22, 27)))).toBe(true);
  expect(nearNewMoon(new Date(Date.UTC(2025, 0, 29, 12, 36)))).toBe(true);
  expect(lunarAge(new Date(Date.UTC(1999, 0, 1)))).toBeGreaterThanOrEqual(0);
});
