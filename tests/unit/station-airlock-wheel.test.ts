// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createInteract, type Interact } from "../../src/engine/interact";
import { Look } from "../../src/engine/look";
import { SHUT, TURNS } from "../../src/worlds/station/airlock";
import { createAirlockView } from "../../src/worlds/station/airlockView";
import type { Cue } from "../../src/worlds/station/sound";

beforeAll(() => {
  const ctx: unknown = new Proxy(function () {}, { get: () => ctx, apply: () => ctx, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as RenderingContext);
});

const made: Interact[] = [];
afterEach(() => {
  for (const i of made.splice(0)) i.dispose();
  document.body.replaceChildren();
});

function room(calm = false) {
  const scene = new THREE.Scene();
  const played: Cue[] = [];
  const view = createAirlockView(scene, false, { play: (c) => played.push(c), aimed: () => false, near: () => false, hiss: () => {}, note: () => {}, calm, opened: () => {}, relieved: () => {} });
  const wheel = view.targets.find((t) => t.id === "airlock-wheel")!;
  let t = 0;
  const run = (seconds: number, each: () => void = () => {}) => {
    for (const end = t + seconds; t < end; t += 1 / 60) {
      view.update(1 / 60, t);
      each();
    }
  };
  const turn = (from: number, to: number) => {
    view.model.wheel = from;
    run(0.1);
    played.length = 0;
    wheel.grip!.start!(new THREE.Vector3());
    wheel.grip!.move((to - from) * Math.PI * 2);
    wheel.grip!.end!(false);
  };
  return { scene, view, played, wheel, run, turn, mesh: wheel.meshes[0] };
}

describe("the valve wheel seats shut", () => {
  it("a turn toward shut released near shut settles at 0 with a click and a bump into its seat, and the room goes equal and stays", () => {
    const r = room();
    r.view.model.pressure = 1.0;
    r.turn(1, 0.28);
    expect(r.played[0]).toBe("click");
    const rest = r.mesh.position.x;
    let deepest = 0;
    r.run(3, () => (deepest = Math.min(deepest, r.mesh.position.x - rest)));
    expect(deepest).toBeLessThan(-0.008);
    expect(Math.abs(r.mesh.position.x - rest)).toBeLessThan(1e-3);
    expect(r.view.model.wheel).toBeLessThan(0.005);
    expect(r.view.model.state).toBe("equal");
    const held = r.view.model.pressure;
    r.run(20);
    expect(r.view.model.wheel).toBeLessThan(0.005);
    expect(r.view.model.pressure).toBe(held);
  });

  it("with reduced motion it still seats and clicks, without the bump", () => {
    const r = room(true);
    const rest = r.mesh.position.x;
    r.turn(1, 0.2);
    expect(r.played[0]).toBe("click");
    r.run(3, () => expect(r.mesh.position.x).toBe(rest));
    expect(r.view.model.wheel).toBeLessThan(0.005);
  });

  it("a turn toward shut released further out stays where it was let go", () => {
    const r = room();
    r.turn(1, 0.4);
    expect(r.played).not.toContain("click");
    r.run(20);
    expect(r.view.model.wheel).toBeCloseTo(0.4, 2);
  });

  it("a small turn open from shut stays open and does not snap back", () => {
    const r = room();
    r.turn(0, 0.2);
    r.run(20);
    expect(r.view.model.wheel).toBeCloseTo(0.2, 2);
  });
});

describe("the valve wheel under a locked mouse", () => {
  const W = 1280;
  const H = 800;
  const circle = (grabDeg: number, r: number, offDeg: number, cw: boolean) => {
    const room0 = room();
    room0.scene.updateMatrixWorld(true);
    const hub = room0.mesh.position.clone();
    const root = document.createElement("div");
    const surface = document.createElement("canvas");
    surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
    root.append(surface);
    document.body.append(root);
    const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 100);
    camera.position.set(0, 1.62, 2.5);
    const g = (grabDeg * Math.PI) / 180;
    camera.lookAt(hub.clone().add(new THREE.Vector3(0, 0.38 * Math.cos(g), 0.38 * Math.sin(g))));
    camera.updateMatrixWorld();
    const look = new Look({});
    look.locked = true;
    const interact = createInteract({ root, surface, camera, look });
    made.push(interact);
    interact.register({ id: "airlock-wheel", object: room0.mesh, grip: room0.wheel.grip });
    interact.update();
    expect(interact.hovered?.id).toBe("airlock-wheel");
    room0.view.model.wheel = 1;
    room0.run(0.1);
    const send = (type: string, init: Record<string, number> = {}) =>
      (type === "pointerup" ? window : surface).dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType: "mouse", pointerId: 1, button: 0, movementX: 0, movementY: 0, clientX: 0, clientY: 0, ...init }));
    send("pointerdown");
    const o = (offDeg * Math.PI) / 180;
    let sent = { x: 0, y: 0 };
    for (let i = 1; i <= 60; i++) {
      const a = o + Math.PI + (cw ? 1 : -1) * (i / 60) * Math.PI * 2;
      const at = { x: Math.round(r * Math.cos(o) + r * Math.cos(a)), y: Math.round(r * Math.sin(o) + r * Math.sin(a)) };
      send("pointermove", { movementX: at.x - sent.x, movementY: at.y - sent.y });
      sent = at;
      room0.run(1 / 60);
    }
    send("pointerup");
    room0.run(4);
    return room0.view.model.wheel;
  };

  it.each([0, 90, 180, 270])("one clockwise circle of the hand from a rim grab at %i degrees shuts the valve from a turn open, wherever the circle sits", (grab) => {
    for (const r of [60, 70, 90]) for (const off of [0, 90, 180, 270]) expect(circle(grab, r, off, true)).toBeLessThanOrEqual(SHUT * TURNS);
  });

  it("one counterclockwise circle opens it about a turn further", () => {
    expect(circle(0, 70, 0, false)).toBeGreaterThan(1.9);
  });
});
