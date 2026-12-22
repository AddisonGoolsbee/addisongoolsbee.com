// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pocket } from "../../src/pocket";
import { RESET_EVENT } from "../../src/secrets/resetEvent";
import { bold, italic, shortcuts, undone, UNTYPE_MS } from "../../src/secrets/spots/shortcuts";

const press = (key: string, extra: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key, ctrlKey: true, cancelable: true, ...extra });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  pocket.reset();
  stop = shortcuts(() => 40);
});
afterEach(() => {
  stop();
  dispatchEvent(new Event(RESET_EVENT));
  vi.useRealTimers();
});

it("undo untypes the blurb and redo types it back, each a find", () => {
  expect(press("z")).toBe(true);
  vi.advanceTimersByTime(UNTYPE_MS * 50);
  expect(undone()).toBe(40);
  expect(pocket.found("shortcut-undo")).toBe(true);
  expect(press("z", { shiftKey: true })).toBe(true);
  vi.advanceTimersByTime(UNTYPE_MS * 50);
  expect(undone()).toBe(0);
  expect(pocket.found("shortcut-redo")).toBe(true);
});

it("bold, italic and save are finds; bookmark still bookmarks; copy is left alone", () => {
  press("b");
  press("i");
  expect(bold()).toBe(true);
  expect(italic()).toBe(true);
  expect(press("s")).toBe(true);
  expect(press("d")).toBe(false);
  expect(press("c")).toBe(false);
  for (const id of ["bold", "italic", "save", "bookmark"]) expect(pocket.found(`shortcut-${id}`)).toBe(true);
  dispatchEvent(new Event(RESET_EVENT));
  expect(bold()).toBe(false);
  expect(italic()).toBe(false);
});

it("leaves typing fields alone", () => {
  const input = document.body.appendChild(document.createElement("input"));
  input.focus();
  expect(press("z")).toBe(false);
  expect(pocket.found("shortcut-undo")).toBe(false);
  input.remove();
});
