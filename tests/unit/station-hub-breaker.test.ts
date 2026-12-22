// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createHubView } from "../../src/worlds/station/hubView";
import { createGrid } from "../../src/worlds/station/power";
import type { Cue } from "../../src/worlds/station/sound";

beforeAll(() => {
  const ctx: unknown = new Proxy(function () {}, { get: (_, k) => (k === "canvas" ? { width: 256, height: 64 } : ctx), apply: () => ctx, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as RenderingContext);
});

function hub({ fuse = false, calm = false } = {}) {
  const grid = createGrid(fuse);
  const played: Cue[] = [];
  const view = createHubView(new THREE.Scene(), grid, false, { play: (c) => played.push(c), calm, changed: () => {}, lockerOpened: () => {}, takeFinder: () => {}, hasFinder: () => false });
  const breaker = view.targets.find((t) => t.id === "breaker-uv")!;
  const tap = () => {
    breaker.grip!.start!(new THREE.Vector3());
    breaker.grip!.end!(true);
  };
  const drag = () => {
    breaker.grip!.start!(new THREE.Vector3());
    for (let i = 0; i < 10; i++) breaker.grip!.move(-0.1);
    breaker.grip!.end!(false);
  };
  let t = 0;
  const run = (seconds: number, each: () => void = () => {}) => {
    for (const end = t + seconds; t < end; t += 1 / 60) {
      view.update(1 / 60, t);
      each();
    }
  };
  return { grid, played, view, breaker, tap, drag, run, pivot: breaker.meshes[0].parent! };
}

describe("the DO NOT breaker without a fuse", () => {
  for (const [how, act] of [
    ["click", (h: ReturnType<typeof hub>) => h.tap()],
    ["E", (h: ReturnType<typeof hub>) => h.breaker.press!()],
    ["drag", (h: ReturnType<typeof hub>) => h.drag()],
  ] as const) {
    it(`a ${how} is refused with the deny sound, a rattle and the empty fuse socket lit, then all of it settles`, () => {
      const h = hub();
      h.run(1);
      expect(h.view.asking).toBe(0);
      act(h);
      expect(h.played).toEqual(["deny"]);
      expect(h.grid.on.uv).toBe(false);
      let shake = 0;
      let last = h.pivot.rotation.x;
      let lit = 0;
      h.run(0.5, () => {
        shake = Math.max(shake, Math.abs(h.pivot.rotation.x - last));
        last = h.pivot.rotation.x;
        lit = Math.max(lit, h.view.asking);
      });
      expect(shake).toBeGreaterThan(0.02);
      expect(lit).toBeGreaterThan(0.3);
      h.run(3);
      expect(h.view.asking).toBe(0);
    });
  }

  it("with reduced motion the socket holds a steady glow and the handle does not rattle", () => {
    const h = hub({ calm: true });
    h.run(0.5);
    const rest = h.pivot.rotation.x;
    h.tap();
    const glow: number[] = [];
    h.run(1, () => {
      expect(h.pivot.rotation.x).toBe(rest);
      glow.push(h.view.asking);
    });
    expect(Math.min(...glow)).toBeGreaterThan(0);
    expect(new Set(glow).size).toBe(1);
  });

  it("with the fuse in, a click turns it on with no refusal", () => {
    const h = hub({ fuse: true });
    h.tap();
    expect(h.grid.on.uv).toBe(true);
    expect(h.played).not.toContain("deny");
    h.run(1);
    expect(h.view.asking).toBe(0);
  });

  it("the rattle reads on a desktop screen from 2 m", () => {
    const h = hub();
    h.run(1);
    const handle = h.breaker.meshes[0];
    const centre = () => new THREE.Box3().setFromObject(handle).getCenter(new THREE.Vector3());
    handle.updateWorldMatrix(true, false);
    const rest = centre();
    const cam = new THREE.PerspectiveCamera(70, 1280 / 800, 0.05, 100);
    cam.position.copy(rest).add(new THREE.Vector3(0.707, 0, -0.707).multiplyScalar(2));
    cam.lookAt(rest);
    cam.updateMatrixWorld();
    const screen = (p: THREE.Vector3) => {
      const v = p.clone().project(cam);
      return new THREE.Vector2((v.x * 0.5 + 0.5) * 1280, (0.5 - v.y * 0.5) * 800);
    };
    const home = screen(rest);
    h.tap();
    let moved = 0;
    h.run(1, () => {
      handle.updateWorldMatrix(true, false);
      if (screen(centre()).distanceTo(home) > 10) moved++;
    });
    expect(moved).toBeGreaterThanOrEqual(6);
  });
});
