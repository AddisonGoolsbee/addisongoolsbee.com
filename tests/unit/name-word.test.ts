// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { clearLooks, look, showMoves } from "../../src/secrets/look";
import { eggshell } from "../../src/utils/handlers";

beforeEach(() => clearLooks());

it("typing his name brings Addison back and turns the name rainbow", () => {
  showMoves([{ channel: "persona", id: "sandwich", data: { name: "Sandwich" } }]);
  eggshell();
  expect(look().persona.id).toBe("default");
  expect(look().nameStyles).toContain("rainbow");
});

it("as Addison it just flips the rainbow", () => {
  eggshell();
  expect(look().nameStyles).toContain("rainbow");
  eggshell();
  expect(look().nameStyles).not.toContain("rainbow");
});
