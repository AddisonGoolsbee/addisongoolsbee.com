// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createComponent } from "solid-js";
import { render } from "solid-js/web";
import { acquireStage, releaseStage } from "../../src/engine/physics2d/loop";
import { LAYERS } from "../../src/engine/physics2d/stage";
import Planets from "../../src/features/space/Planets";
import { lively, Toy } from "../../src/features/space/physics";
import { moonFree } from "../../src/secrets/spots/moonFree";

vi.mock("../../src/features/moon/renderer", async (real) => ({
  ...(await real<typeof import("../../src/features/moon/renderer")>()),
  createMoonRenderer: () => ({ resize() {}, draw() {}, destroy() {} }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("what the bell and the geese rely on from the moon", () => {
  it("the home moon is a body on the moon layer that hits cards and pieces, and its canvas shows the toy state", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const dispose = render(() => createComponent(Planets, {}), document.body);
    const stage = await acquireStage("moon-contract");
    try {
      const [moon, ...rest] = stage.owned("toy-moon");
      expect(rest).toEqual([]);
      expect(moon.layer).toBe("moon");
      expect(moon.body.collisionFilter.category).toBe(LAYERS.moon);
      expect(moon.body.collisionFilter.mask & LAYERS.card).toBe(LAYERS.card);
      expect(moon.body.collisionFilter.mask & LAYERS.piece).toBe(LAYERS.piece);

      const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-testid="moon"]')!;
      expect(canvas.dataset.state).toBe("home");
      vi.stubGlobal("innerWidth", innerWidth + 300);
      window.dispatchEvent(new Event("resize"));
      expect(canvas.dataset.state).toBe("gliding");
    } finally {
      dispose();
      releaseStage("moon-contract");
    }
  });

  it("a held or thrown moon reports held and flying, and only those count as free", () => {
    const toy = new Toy(lively);
    const canvas = document.createElement("canvas");
    canvas.dataset.testid = "moon";
    document.body.append(canvas);
    for (const [mode, free] of [["held", true], ["flying", true], ["home", false], ["gliding", false], ["rest", false]] as const) {
      toy.mode = mode;
      canvas.dataset.state = toy.state;
      expect(toy.state).toBe(mode);
      expect(moonFree()).toBe(free);
    }
    canvas.remove();
  });
});
