// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { pocket } from "../../src/pocket";
import { SCREENSHOT, screenshots } from "../../src/secrets/spots/screenshot";

const send = (type: "keydown" | "keyup", code: string, extra: KeyboardEventInit = {}) => dispatchEvent(new KeyboardEvent(type, { code, ...extra }));

let stop: () => void;
beforeEach(() => {
  pocket.reset();
  stop = screenshots();
});
afterEach(() => stop());

it("Print Screen fires on its keyup, the one half Windows lets through", () => {
  send("keydown", "PrintScreen");
  expect(pocket.found(SCREENSHOT)).toBe(false);
  send("keyup", "PrintScreen");
  expect(pocket.found(SCREENSHOT)).toBe(true);
});

it("the Mac screenshot chords fire when they reach the page", () => {
  for (const code of ["Digit3", "Digit4", "Digit5", "Digit6"]) {
    pocket.reset();
    send("keydown", code, { metaKey: true, shiftKey: true });
    expect(pocket.found(SCREENSHOT), code).toBe(true);
  }
});

it("plain keys and other chords do not", () => {
  send("keydown", "Digit4", { shiftKey: true });
  send("keydown", "Digit4", { metaKey: true });
  send("keydown", "KeyS", { metaKey: true, shiftKey: true });
  send("keyup", "KeyP");
  expect(pocket.found(SCREENSHOT)).toBe(false);
});
