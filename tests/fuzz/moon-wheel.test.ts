// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { forget } from "./kit/capture";
import { walker } from "./kit/nav";
import { H, W } from "./kit/realm";
import { moon, nearMoon, openMoon } from "./places/moon";
import { SEEDS } from "./kit/driver";
import { unlockByHand } from "./kit/keys";

type MoonHook = { turned(): number; wheel(): number[]; screen(p: number[]): number[] };
const hook = () => (window as unknown as { __moon: MoonHook }).__moon;

const turnByMouse = (direction: 1 | -1, seconds: number, stroke: "circle" | "drag" = "circle") => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  const p = openMoon(0);
  const w = walker(moon, p);
  w.wait(0.3);
  const wheel = p.targets!().find((t) => t.id === "wheel")!;
  nearMoon(p)(w.point(wheel));
  w.walkTo(w.point(wheel), 1.6, 20);
  const unlocked = unlockByHand(p, w, "moon-hatch");
  w.hover(wheel);
  w.wait(0.5);
  const hovered = p.hovered!()?.id === "wheel";
  p.mouse!("down");
  w.tick(true);
  const centre = new Vector3(...hook().wheel());
  const [cx, cy] = hook().screen(centre.toArray());
  let x = W / 2;
  let y = H / 2;
  let a = Math.atan2(y - cy, x - cx);
  const r = Math.max(60, Math.hypot(x - cx, y - cy));
  const turned: number[] = [];
  const drags: number[] = [];
  const grabs: string[] = [];
  for (let i = 0; i < seconds * 60 && p.status!().hatch === "closed"; i++) {
    if (stroke === "drag") {
      const k = i % 40;
      if (k === 0) drags.push(hook().turned());
      if (k < 30) p.mouse!("move", direction * 8, 0);
      if (k === 30) p.mouse!("up");
      if (k === 39) {
        grabs.push(p.hovered!()?.id ?? "none");
        p.mouse!("down");
      }
      w.tick(true);
      turned.push(hook().turned());
      continue;
    }
    a += direction * ((Math.PI * 2) / 90);
    const nx = cx + Math.cos(a) * r;
    const ny = cy + Math.sin(a) * r;
    p.mouse!("move", nx - x, ny - y);
    x = nx;
    y = ny;
    w.tick(true);
    turned.push(hook().turned());
  }
  drags.push(hook().turned());
  p.mouse!("up");
  w.wait(2);
  const back = turned.reduce((worst, t, i) => (i ? Math.max(worst, Math.abs(turned[i - 1]) - Math.abs(t)) : 0), 0);
  const out = { unlocked, hovered, hatch: p.status!().hatch, final: turned.at(-1) ?? 0, back, steps: turned.length, violation: w.violation, grabs: grabs.join(" "), drags: drags.map((d, i) => (i ? d - drags[i - 1] : d).toFixed(2)).join(" ") };
  p.dispose();
  return out;
};

const signs = (drags: string) => drags.split(" ").slice(1).map(Number);

describe("moon hatch wheel by mouse", () => {
  for (const direction of [1, -1] as const)
    (direction > 0 || SEEDS ? it : it.skip)(`turning the wheel in steady ${direction > 0 ? "clockwise" : "anticlockwise"} circles opens the hatch without slipping back`, () => {
      const r = turnByMouse(direction, 14);
      console.log("wheel", direction, JSON.stringify(r));
      expect(r.unlocked).toBe(true);
      expect(r.hovered).toBe(true);
      expect(r.violation).toBeNull();
      expect(r.back).toBeLessThan(0.1);
      expect(r.hatch).not.toBe("closed");
    });

  // F2 (bugs-fuzz.md, Addison's M6): grabbed near its hub, the same drag turns the wheel one way, then not at all, then the other way.
  it("repeated rightward drags across the wheel all turn it the same way", () => {
    const r = turnByMouse(1, 20, "drag");
    console.log("wheel drags", JSON.stringify(r));
    expect(r.unlocked).toBe(true);
    expect(r.hovered).toBe(true);
    expect(r.violation).toBeNull();
    const d = signs(r.drags).slice(0, -1);
    expect(d.every((x) => x > 0.05) || d.every((x) => x < -0.05)).toBe(true);
  });
});
