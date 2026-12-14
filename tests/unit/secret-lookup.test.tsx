import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";

vi.mock("../../src/utils/handlers", () => ({
  sandwich: vi.fn(),
  reset: vi.fn(),
  cremebrulee: vi.fn(),
  eggshell: vi.fn(),
  pancake: vi.fn(),
  kumquat: vi.fn(),
  gnocchi: vi.fn(),
  waffle: vi.fn(),
  cheesecake0: vi.fn(),
  cheesecake1: vi.fn(),
  cheesecake2: vi.fn(),
  cheesecake3: vi.fn(),
  cheesecake4: vi.fn(),
  giveHint: vi.fn(),
}));

import * as handlers from "../../src/utils/handlers";
import { secrets } from "../../src/utils/secrets";
import { currentDecoderSecret, setCurrentDecoderSecret } from "../../src/utils/state";
import SecretTypingOverlay from "../../src/components/SecretTypingOverlay";

const pancake = vi.mocked(handlers.pancake);
const reset = vi.mocked(handlers.reset);

let dispose: () => void;

beforeEach(() => {
  vi.clearAllMocks();
  setCurrentDecoderSecret(null);
  dispose = render(() => <SecretTypingOverlay />, document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

const press = (key: string, init: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true, ...init }));
const typeKeys = (text: string) => [...text].forEach((key) => press(key));

describe("secrets.ts", () => {
  it("holds unique salted sha256 hex hashes, each with an unlock handler", () => {
    const hashes = secrets.map((secret) => secret.hash);
    expect(hashes.length).toBeGreaterThan(0);
    expect(new Set(hashes).size).toBe(hashes.length);
    for (const secret of secrets) {
      expect(secret.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(typeof secret.onUnlock).toBe("function");
    }
  });
});

describe("typed secret lookup", () => {
  it("matches 'bicycle man' regardless of case and spaces and sets the decoder secret", async () => {
    typeKeys("Bicycle Man");
    await vi.waitFor(() => expect(pancake).toHaveBeenCalledTimes(1));
    expect(currentDecoderSecret()).toBe("addisongoolsbee-bicycleman");
  });

  it("matches without the space too", async () => {
    typeKeys("bicycleman");
    await vi.waitFor(() => expect(pancake).toHaveBeenCalledTimes(1));
  });

  it("only matches the whole buffer typed since it was last cleared", async () => {
    typeKeys("xyznormalize");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reset).not.toHaveBeenCalled();
    press("Enter");
    typeKeys("normalize");
    await vi.waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
    expect(currentDecoderSecret()).toBe("addisongoolsbee-normalize");
  });

  it("does not unlock anything for other words", async () => {
    typeKeys("normalizx");
    typeKeys("bicycle mat");
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (const mock of Object.values(handlers)) expect(mock).not.toHaveBeenCalled();
    expect(currentDecoderSecret()).toBeNull();
  });

  it("ignores ctrl and meta chords, named keys and a leading space", async () => {
    press(" ");
    press("n", { ctrlKey: true });
    press("n", { metaKey: true });
    press("Shift");
    typeKeys("ormalize");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reset).not.toHaveBeenCalled();
  });

  it("backspace removes the last character before matching", async () => {
    typeKeys("normalizxe");
    press("Backspace");
    press("Backspace");
    typeKeys("e");
    await vi.waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
  });

  it("escape clears what was typed", async () => {
    typeKeys("norm");
    press("Escape");
    typeKeys("alize");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reset).not.toHaveBeenCalled();
  });

  it("ignores keys typed into editable fields", async () => {
    const input = document.body.appendChild(document.createElement("input"));
    input.focus();
    [..."normalize"].forEach((key) =>
      input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reset).not.toHaveBeenCalled();
  });

  it("checks the mobile secret field with NFKC, lowercase and no whitespace", async () => {
    const input = document.body.appendChild(document.createElement("input"));
    input.id = "secret-input";
    input.value = " ＢＩＣＹＣＬＥ  ｍａｎ ";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(pancake).toHaveBeenCalledTimes(1));
    expect(currentDecoderSecret()).toBe("addisongoolsbee-bicycleman");
  });

  it("ignores input events from other fields", async () => {
    const input = document.body.appendChild(document.createElement("input"));
    input.value = "normalize";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reset).not.toHaveBeenCalled();
  });
});
