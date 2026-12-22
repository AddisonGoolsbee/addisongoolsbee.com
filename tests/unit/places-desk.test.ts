// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Scene, Vector3 } from "three";
import { CharacterController } from "../../src/engine/physics3d";
import { createJug } from "../../src/engine/props/jug";
import { G_MAX, G_MIN, KEYS, PAD, SLIDER, cursorFor, follow, gAt, knobU, press, release, type Ui } from "../../src/worlds/desk/layout";
import { buttonPressure, createPhysics, mouseLoad, pushFrom, setGravity, stepMouse, type DeskPhysics } from "../../src/worlds/desk/physics";

const run = (seconds: number, step: (h: number) => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) step(1 / 60);
};

const push = new Vector3();
const deskStep = (p: DeskPhysics, c: CharacterController, h: number) => {
  pushFrom(p, c, push);
  stepMouse(p, push, c.body.position, mouseLoad(p, c.ground?.body ?? null, c.o.mass), h);
  p.world.step(h);
};

const ui = (): Ui => ({ g: G_MAX, lamp: true, scroll: 0, cursor: { u: 0.5, v: 0.5 }, drag: null });

describe("the giant's screen", () => {
  it("maps the slider knob both ways", () => {
    expect(gAt(knobU(4.2))).toBeCloseTo(4.2, 6);
    expect(gAt(0)).toBe(G_MIN);
    expect(gAt(1)).toBe(G_MAX);
  });

  it("drags the knob only when the button went down on it", () => {
    const s = ui();
    s.cursor = { u: 0.5, v: SLIDER.v };
    press(s);
    s.cursor.u = 0.2;
    follow(s);
    expect(s.g).toBe(G_MAX);
    release(s);
    s.cursor = { u: knobU(G_MAX), v: SLIDER.v };
    press(s);
    s.cursor.u = SLIDER.u0;
    follow(s);
    release(s);
    expect(s.g).toBeCloseTo(G_MIN, 6);
  });

  it("ticks the lamp only once it is scrolled into view, and only on a click", () => {
    const s = ui();
    s.cursor = { u: 0.2, v: 1.18 - 0.6 };
    press(s);
    expect(release(s)).toBeNull();
    s.scroll = 0.6;
    press(s);
    expect(release(s)).toBe("lamp");
    expect(s.lamp).toBe(false);
    press(s);
    s.cursor.v += 0.2;
    expect(release(s)).toBeNull();
  });

  it("puts the cursor at the centre when the mouse is centred on the pad", () => {
    expect(cursorFor(0, 0)).toEqual({ u: 0.5, v: 0.5 });
    expect(cursorFor(-99, 99)).toEqual({ u: 0, v: 1 });
  });
});

describe("the desk", () => {
  it("lets you shove the giant's mouse across the pad", () => {
    const p = createPhysics();
    const c = new CharacterController(p.world, { position: new Vector3(PAD.x + 7, PAD.h, PAD.z) });
    c.yaw = Math.PI / 2;
    run(0.5, (h) => deskStep(p, c, h));
    const before = p.mouse.position.clone();
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(3, (h) => deskStep(p, c, h));
    expect(before.x - p.mouse.position.x).toBeGreaterThan(1.5);
    const pushed = p.mouse.position.clone();
    c.input = { x: 0, z: 0, run: false, jump: false };
    run(2, (h) => deskStep(p, c, h));
    const coast = pushed.x - p.mouse.position.x;
    expect(coast).toBeGreaterThan(0.05);
    expect(coast).toBeLessThan(1.5);
  });

  it("lets you walk up the gentle back of the giant's mouse", () => {
    const p = createPhysics();
    const c = new CharacterController(p.world, { position: new Vector3(PAD.x, PAD.h, PAD.z + 9) });
    run(0.5, (h) => deskStep(p, c, h));
    c.input = { x: 0, z: 1, run: false, jump: false };
    let top = 0;
    run(6, (h) => {
      deskStep(p, c, h);
      top = Math.max(top, c.feet.y);
    });
    expect(top).toBeGreaterThan(2.6);
  });

  it("feels a full jug on the left button but not an empty one", () => {
    const p = createPhysics();
    const scene = new Scene();
    run(0.3, (h) => p.world.step(h));
    const hit = p.world.raycast(new Vector3(PAD.x - 1.4, 20, PAD.z - 2.2), new Vector3(0, -1, 0), 40)!;
    expect(hit.body).toBe(p.mouse);
    const top = hit.point.clone().setY(hit.point.y + 0.02);
    const empty = createJug(p.world, scene, { position: top, fill: 0 });
    run(1, (h) => p.world.step(h));
    expect(buttonPressure(p, null, null, 60)).toBeLessThan(2);
    empty.dispose();
    const full = createJug(p.world, scene, { position: top, fill: 1 });
    run(1, (h) => p.world.step(h));
    expect(buttonPressure(p, null, null, 60)).toBeGreaterThan(15);
    full.dispose();
  });

  it("lets things float when the gravity is turned down", () => {
    const p = createPhysics();
    setGravity(p, 1);
    const c = new CharacterController(p.world, { position: new Vector3(KEYS.x, KEYS.base + KEYS.cap, KEYS.z) });
    run(0.5, (h) => p.world.step(h));
    c.input = { x: 0, z: 0, run: false, jump: true };
    let top = 0;
    run(4, (h) => {
      p.world.step(h);
      top = Math.max(top, c.feet.y);
    });
    expect(top).toBeGreaterThan(9.5);
  });
});
