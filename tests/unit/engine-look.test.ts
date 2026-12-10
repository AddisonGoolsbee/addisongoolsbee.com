import { describe, expect, it } from "vitest";
import { LOOK, Look, bindLook, edgeStrength } from "../../src/engine/look";

const settle = (look: Look, seconds = 1) => {
  for (let i = 0; i < seconds * 60; i++) look.update(1 / 60);
};

describe("mouse look", () => {
  it("turns from movement deltas with no button held, right turns right and down looks down", () => {
    const look = new Look();
    look.move(100, 50, "mouse");
    settle(look);
    expect(look.yaw).toBeCloseTo(-100 * LOOK.mouse, 4);
    expect(look.pitch).toBeCloseTo(-50 * LOOK.mouse, 4);
  });

  it("smooths with a light springy overshoot, and reduced motion applies deltas directly", () => {
    const look = new Look();
    look.move(120, 0, "mouse");
    let beyond = 0;
    const target = -120 * LOOK.mouse;
    for (let i = 0; i < 60; i++) {
      look.update(1 / 60);
      beyond = Math.max(beyond, target - look.yaw);
    }
    expect(beyond).toBeGreaterThan(0);
    expect(beyond).toBeLessThan(Math.abs(target) * 0.1);
    const calm = new Look({ reduced: true });
    calm.move(120, 0, "mouse");
    calm.update(1 / 60);
    expect(calm.yaw).toBe(target);
  });

  it("keeps turning in the outer 12 percent, faster toward the edge, and stops on leave", () => {
    expect(edgeStrength(0.5)).toBe(0);
    expect(edgeStrength(0.13)).toBe(0);
    expect(edgeStrength(0.06)).toBeLessThan(0);
    expect(Math.abs(edgeStrength(0.01))).toBeGreaterThan(Math.abs(edgeStrength(0.06)));
    expect(edgeStrength(0.97)).toBeGreaterThan(0);
    const look = new Look();
    look.pointer(0.02, 0.5);
    settle(look, 1);
    const turned = look.yaw;
    expect(turned).toBeGreaterThan(1);
    look.leave();
    settle(look, 1);
    expect(look.yaw - turned).toBeLessThan(0.15);
    const calm = new Look({ reduced: true });
    calm.pointer(0.02, 0.5);
    settle(calm, 1);
    expect(calm.yaw).toBe(0);
  });

  it("clamps pitch, and orbit mode uses the same input inside its yaw range", () => {
    const look = new Look({ pitchRange: [-0.5, 0.4] });
    look.move(0, -5000, "mouse");
    for (let i = 0; i < 40; i++) look.move(0, -140, "mouse");
    settle(look);
    expect(look.pitch).toBeCloseTo(0.4, 3);
    const orbit = new Look({ mode: "orbit", yawRange: [-1, 1] });
    for (let i = 0; i < 20; i++) orbit.move(-140, 0, "mouse");
    settle(orbit);
    expect(orbit.yaw).toBeCloseTo(1, 3);
  });

  it("turns with arrow keys and one finger drags", () => {
    const look = new Look();
    expect(look.key("ArrowLeft", true)).toBe(true);
    settle(look, 0.5);
    expect(look.yaw).toBeGreaterThan(0.9);
    look.key("ArrowLeft", false);
    expect(look.key("KeyW", true)).toBe(false);
    const el = document.createElement("div");
    document.body.append(el);
    const touch = new Look();
    const off = bindLook(el, touch);
    const ev = (type: string, x: number) =>
      el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType: "touch", pointerId: 3, clientX: x, clientY: 10 }));
    ev("pointerdown", 100);
    ev("pointermove", 160);
    settle(touch);
    expect(touch.yaw).toBeCloseTo(-60 * LOOK.touch, 4);
    off();
    el.remove();
  });

  it("follows plain mouse movement over the element through the binding", () => {
    const el = document.createElement("div");
    document.body.append(el);
    const look = new Look();
    const off = bindLook(el, look);
    el.dispatchEvent(Object.assign(new Event("pointermove"), { pointerType: "mouse", movementX: 40, movementY: 0, clientX: 0, clientY: 0 }));
    el.dispatchEvent(Object.assign(new Event("pointerleave"), { pointerType: "mouse" }));
    settle(look);
    expect(look.yaw).toBeCloseTo(-40 * LOOK.mouse, 4);
    expect(look.input).toBe("mouse");
    off();
    el.remove();
  });
});
