// @vitest-environment jsdom
import { expect, it } from "vitest";
import { flyBlooms, touchBlooms } from "./galaxy-layout-kit";

it("flies every open bloom to where it says, part 1 of 4", () => {
  expect(flyBlooms(0, 4)).toEqual([]);
});

it("first touches down within half a metre of where each open bloom touched down before flights were steered by refinement, part 1 of 4", () => {
  expect(touchBlooms(0, 4)).toEqual([]);
});
