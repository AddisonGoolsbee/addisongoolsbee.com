// @vitest-environment jsdom
import { expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { RESET_EVENT } from "../../src/secrets/resetEvent";
import { stealMoon, TINY_MOON } from "../../src/secrets/spots/stealMoon";
import { MOON_RESTAURANT } from "../../src/secrets/spots/cast";

const stolen = () => document.documentElement.dataset.moonStolen === "1";

it("the shrink ray pockets the moon, and saying it again or normalizing gives it back", () => {
  stealMoon();
  expect(stolen()).toBe(true);
  expect(pocket.has(TINY_MOON)).toBe(true);
  stealMoon();
  expect(stolen()).toBe(false);
  stealMoon();
  dispatchEvent(new Event(RESET_EVENT));
  expect(stolen()).toBe(false);
});

it("the dad persona's restaurant is a find the moon can look up", () => {
  expect(pocket.item(MOON_RESTAURANT)?.name).toBe("A Table for Two");
});
