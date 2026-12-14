import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { lively, Toy } from "../../src/features/space/physics";
import { moonFree } from "../../src/secrets/spots/moonFree";

const src = (p: string) => readFileSync(resolve(__dirname, "../../src", p), "utf8");

describe("what the bell and the geese rely on from the moon", () => {
  it("the moon is a body on the moon layer that hits cards and pieces", () => {
    expect(src("features/moon/Moon.tsx")).toMatch(/layer: "moon"/);
    expect(src("features/moon/Moon.tsx")).toMatch(/data-testid="moon"/);
    const hits = /const HITS: Layer\[\] = \[([^\]]*)\]/.exec(src("features/space/toy.ts"))?.[1] ?? "";
    expect(hits).toContain('"card"');
    expect(hits).toContain('"piece"');
    expect(src("features/space/toy.ts")).toMatch(/canvas\.dataset\.state = state/);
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
