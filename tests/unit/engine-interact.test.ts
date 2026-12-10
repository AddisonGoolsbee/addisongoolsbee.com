import { afterEach, describe, expect, it } from "vitest";
import { BoxGeometry, BufferGeometry, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, PerspectiveCamera, Points, PointsMaterial, Sprite, SpriteMaterial, Vector3 } from "three";
import { onHandUse } from "../../src/engine/hand";
import { createInteract, type Grip, type InteractOptions } from "../../src/engine/interact";
import { Look } from "../../src/engine/look";

const SIZE = 400;

function scene(o: Partial<InteractOptions> = {}, at = new Vector3(0, 0, -2)) {
  const root = document.createElement("div");
  const surface = document.createElement("canvas");
  surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE, right: SIZE, bottom: SIZE, x: 0, y: 0, toJSON: () => ({}) });
  Object.defineProperty(surface, "clientWidth", { value: SIZE });
  Object.defineProperty(surface, "clientHeight", { value: SIZE });
  root.append(surface);
  document.body.append(root);
  const camera = new PerspectiveCamera(70, 1, 0.05, 100);
  camera.updateMatrixWorld();
  const look = new Look({});
  look.locked = true;
  const crate = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshBasicMaterial());
  crate.position.copy(at);
  crate.updateMatrixWorld();
  const interact = createInteract({ root, surface, camera, look, ...o });
  return { root, interact, look, surface, crate, camera };
}

const mouse = (target: EventTarget, type: string, init: Record<string, unknown> = {}) => {
  const { timeStamp = 0, ...rest } = init;
  const e = Object.assign(new Event(type, { bubbles: true }), { pointerType: "mouse", pointerId: 1, button: 0, movementX: 0, movementY: 0, clientX: 0, clientY: 0, ...rest });
  Object.defineProperty(e, "timeStamp", { value: timeStamp });
  return target.dispatchEvent(e);
};
const touch = (target: EventTarget, type: string, x: number, y: number, t = 0) => mouse(target, type, { pointerType: "touch", pointerId: 5, clientX: x, clientY: y, timeStamp: t });
const label = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-testid=interact-label]")!;
const crosshair = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-testid=crosshair]")!;

afterEach(() => document.body.replaceChildren());

describe("interact", () => {
  it("shows only the plain name under the crosshair and a click acts, with no key prompt", () => {
    const { root, interact, crate, surface } = scene();
    const acted: string[] = [];
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
    expect(label(root).textContent).toBe("Crate");
    expect(label(root).style.opacity).toBe("1");
    expect(root.querySelector("kbd")).toBeNull();
    expect(crosshair(root).style.opacity).toBe("1");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    expect(acted).toEqual([]);
    mouse(surface, "pointerdown");
    expect(acted).toEqual(["crate"]);
  });

  it("lets the thing in hand take a click first, telling it whether the click is on a target", () => {
    const { interact, crate, surface } = scene();
    const acted: string[] = [];
    const seen: boolean[] = [];
    let take = false;
    const off = onHandUse((onTarget) => (seen.push(onTarget), take));
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    interact.update();
    mouse(surface, "pointerdown");
    take = true;
    mouse(surface, "pointerdown");
    expect(acted).toEqual(["crate"]);
    expect(seen).toEqual([true, true]);
    off();
    mouse(surface, "pointerdown");
    expect(acted).toEqual(["crate", "crate"]);
  });

  it("does nothing out of reach: no name, no act, and an intercept still sees the click", () => {
    const sources: string[] = [];
    const { root, interact, crate, surface } = scene({ reach: 1.5, intercept: (s) => (sources.push(s), false) });
    const acted: string[] = [];
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    interact.update();
    expect(interact.hovered).toBeNull();
    expect(label(root).style.opacity).toBe("0");
    mouse(surface, "pointerdown");
    expect(acted).toEqual([]);
    expect(sources).toEqual(["click"]);
  });

  it("aims with the cursor and hides the crosshair when the mouse is free", () => {
    const { root, interact, look, crate } = scene();
    interact.register({ id: "crate", object: crate, act: () => undefined });
    look.locked = false;
    interact.update();
    expect(interact.hovered).toBeNull();
    look.pointer(0.5, 0.5);
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
    expect(label(root).style.opacity).toBe("0");
    expect(crosshair(root).style.opacity).toBe("0");
  });

  it("follows a changing name, and a wall in front hides what is behind it", () => {
    let open = false;
    const wall = new Mesh(new BoxGeometry(4, 4, 0.1), new MeshBasicMaterial());
    wall.position.set(0, 0, -1);
    wall.updateMatrixWorld();
    const a = scene();
    a.interact.register({ id: "hatch", label: () => (open ? "Open hatch" : "Hatch"), object: a.crate, act: () => (open = !open) });
    a.interact.update();
    expect(label(a.root).textContent).toBe("Hatch");
    mouse(a.surface, "pointerdown");
    a.interact.update();
    expect(label(a.root).textContent).toBe("Open hatch");
    a.interact.dispose();
    const b = scene({ occluders: [wall] });
    b.interact.register({ id: "hatch", label: "Hatch", object: b.crate, act: () => undefined });
    b.interact.update();
    expect(b.interact.hovered).toBeNull();
  });

  it("keeps a hidden button per named act for keyboards and removes everything on dispose", () => {
    const { root, interact, crate } = scene();
    const acted: string[] = [];
    const off = interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    interact.register({ id: "wheel", label: "Wheel", object: crate, grip: { motion: { kind: "slide", axis: new Vector3(1, 0, 0) }, move: () => 0 } });
    interact.update();
    const buttons = [...root.querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Crate"]);
    buttons[0].click();
    expect(acted).toEqual(["crate"]);
    off();
    expect(root.querySelectorAll("button")).toHaveLength(0);
    interact.dispose();
    expect(root.querySelector("[data-testid=interact]")).toBeNull();
  });

  it("lists only what is enabled and in reach right now, and a stale button does nothing", () => {
    const { root, interact, crate, camera } = scene();
    const acted: string[] = [];
    let open = false;
    const far = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshBasicMaterial());
    far.position.set(0, 0, -9);
    far.updateMatrixWorld();
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate"), enabled: () => open });
    interact.register({ id: "far", label: "Secret", object: far, act: () => acted.push("far") });
    const names = () => [...root.querySelectorAll("button")].map((b) => b.textContent);
    interact.update();
    expect(names()).toEqual([]);
    open = true;
    interact.update();
    expect(names()).toEqual(["Crate"]);
    const button = root.querySelector("button")!;
    camera.position.set(0, 0, 6);
    camera.updateMatrixWorld();
    button.click();
    expect(acted).toEqual([]);
    interact.update();
    expect(names()).toEqual([]);
    camera.position.set(0, 0, -7);
    camera.updateMatrixWorld();
    interact.update();
    expect(names()).toEqual(["Secret"]);
    open = false;
    camera.position.set(0, 0, 0);
    camera.updateMatrixWorld();
    button.click();
    expect(acted).toEqual([]);
  });

  it("looks past lines, points and sprites unless a target asks for them", () => {
    const { interact, crate } = scene();
    const wire = new Line(new BufferGeometry().setFromPoints([new Vector3(-1, 0.02, -1), new Vector3(1, 0.02, -1)]), new LineBasicMaterial());
    const dust = new Points(new BufferGeometry().setFromPoints([new Vector3(0, 0, -1.2)]), new PointsMaterial());
    const glow = new Sprite(new SpriteMaterial());
    glow.position.set(0, 0, -1.5);
    for (const thing of [wire, dust, glow]) thing.updateMatrixWorld();
    interact.register({ id: "crate", object: crate, act: () => undefined });
    interact.register({ id: "wire", object: wire, act: () => undefined });
    interact.register({ id: "dust", object: dust, act: () => undefined });
    interact.register({ id: "glow", object: glow, act: () => undefined });
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
    const off = interact.register({ id: "near-glow", object: (() => {
      const g = new Sprite(new SpriteMaterial());
      g.position.set(0, 0, -1);
      g.updateMatrixWorld();
      return g;
    })(), act: () => undefined, thin: true });
    interact.update();
    expect(interact.hovered?.id).toBe("near-glow");
    off();
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
  });

  it("turns a wheel from real mouse motion while held, ignores a lock spike, freezes the look, and lets go on release", () => {
    const { interact, crate, look, surface } = scene();
    const turns: number[] = [];
    const wheel: Grip = { motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(-0.5, 0, -2) }, move: (a) => void turns.push(a) };
    interact.register({ id: "wheel", label: "Wheel", object: crate, grip: wheel });
    interact.update();
    mouse(surface, "pointerdown");
    expect(interact.gripping).toBe(true);
    expect(look.enabled).toBe(false);
    for (let i = 0; i < 10; i++) mouse(surface, "pointermove", { movementY: -2 });
    mouse(surface, "pointermove", { movementX: 720, movementY: 464 });
    const total = turns.reduce((s, a) => s + a, 0);
    const perPx = (2 * 2 * Math.tan((35 * Math.PI) / 180)) / SIZE;
    expect(total).toBeGreaterThan(0);
    expect(total).toBeCloseTo((20 * perPx) / 0.5, 1);
    const before = look.yaw;
    look.move(50, 0);
    expect(look.yaw).toBe(before);
    mouse(window, "pointerup");
    expect(interact.gripping).toBe(false);
    expect(look.enabled).toBe(true);
    for (let i = 0; i < 3; i++) mouse(surface, "pointermove", { movementY: -2 });
    expect(turns.reduce((s, a) => s + a, 0)).toBe(total);
  });

  const angles = [0, 45, 55, 80];
  const cases = ["tilted", "to the side"].flatMap((how) => angles.flatMap((deg) => ["locked", "free"].map((mode) => ({ how, deg, mode }))));
  it.each(cases)("turns a wheel $deg degrees $how exactly as far as the hand goes around it, mouse $mode", ({ how, deg, mode }) => {
    const t = (deg * Math.PI) / 180;
    const center = new Vector3(0, 0, -2);
    const axis = how === "tilted" ? new Vector3(0, Math.sin(t), Math.cos(t)) : new Vector3(Math.sin(t), 0, Math.cos(t));
    const u = how === "tilted" ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const v = new Vector3().crossVectors(axis, u);
    const rim = (a: number) => center.clone().addScaledVector(u, 0.4 * Math.cos(a)).addScaledVector(v, 0.4 * Math.sin(a));
    const { interact, crate, camera, look, surface } = scene({}, rim(0));
    crate.scale.setScalar(0.01);
    crate.updateMatrixWorld();
    camera.lookAt(rim(0));
    camera.updateMatrixWorld();
    let turned = 0;
    interact.register({ id: "wheel", object: crate, grip: { motion: { kind: "turn", axis, center }, move: (a) => void (turned += a) } });
    interact.update();
    mouse(surface, "pointerdown");
    expect(interact.gripping).toBe(true);
    look.locked = mode === "locked";
    const px = (a: number) => {
      const p = rim(a).project(camera);
      return { x: ((p.x + 1) / 2) * SIZE, y: ((1 - p.y) / 2) * SIZE };
    };
    let last = px(0);
    for (let i = 1; i <= 6; i++) {
      const next = px((i / 6) * (Math.PI / 2));
      mouse(surface, "pointermove", { movementX: next.x - last.x, movementY: next.y - last.y, clientX: next.x, clientY: next.y });
      last = next;
    }
    expect(turned).toBeCloseTo(Math.PI / 2, 2);
  });

  it("slides a drawer toward you as the mouse pulls back, stops at its limit, and lets go when you walk away", () => {
    const at = new Vector3(0, -0.8, -1.8);
    const { interact, crate, camera, surface } = scene({}, at);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    let out = 0;
    interact.register({
      id: "drawer",
      object: crate,
      grip: { motion: { kind: "slide", axis: new Vector3(0, 0, 1) }, move: (d) => {
        const next = Math.max(0, Math.min(0.3, out + d));
        const applied = next - out;
        out = next;
        return applied;
      } },
    });
    interact.update();
    mouse(surface, "pointerdown");
    for (let i = 0; i < 8; i++) mouse(surface, "pointermove", { movementY: 4 });
    expect(out).toBeGreaterThan(0.05);
    for (let i = 0; i < 80; i++) mouse(surface, "pointermove", { movementY: 4 });
    expect(out).toBeCloseTo(0.3, 6);
    mouse(surface, "pointermove", { movementY: -4 });
    expect(out).toBeLessThan(0.3);
    camera.position.set(0, 0, 4);
    camera.updateMatrixWorld();
    interact.update();
    expect(interact.gripping).toBe(false);
  });

  it("on touch, a tap acts on what was tapped and a drag on a grip turns it without moving the stick", () => {
    const { root, interact, crate, look, surface } = scene();
    look.locked = false;
    const acted: string[] = [];
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("tap") });
    touch(surface, "pointerdown", SIZE / 2, SIZE / 2, 0);
    touch(window, "pointerup", SIZE / 2 + 3, SIZE / 2, 120);
    expect(acted).toEqual(["tap"]);
    touch(surface, "pointerdown", 20, 20, 300);
    touch(window, "pointerup", 20, 20, 320);
    expect(acted).toEqual(["tap"]);
    interact.dispose();
    const b = scene();
    b.look.locked = false;
    const turns: number[] = [];
    b.interact.register({ id: "valve", object: b.crate, grip: { motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(-0.5, 0, -2) }, move: (a) => void turns.push(a) } });
    let stick = 0;
    b.root.addEventListener("pointerdown", () => stick++);
    touch(b.surface, "pointerdown", SIZE / 2, SIZE / 2);
    expect(b.interact.gripping).toBe(true);
    expect(stick).toBe(0);
    touch(window, "pointermove", SIZE / 2, SIZE / 2 - 30);
    expect(turns.reduce((s, a) => s + a, 0)).toBeGreaterThan(0.2);
    touch(window, "pointerup", SIZE / 2, SIZE / 2 - 30);
    expect(b.interact.gripping).toBe(false);
  });
});
