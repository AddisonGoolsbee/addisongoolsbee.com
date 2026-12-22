// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoxGeometry, BufferGeometry, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, PerspectiveCamera, Points, PointsMaterial, Scene, Sprite, SpriteMaterial, Vector3, type Ray } from "three";
import { onHandUse } from "../../src/engine/hand";
import { createInteract, type Grip, type Interact, type InteractOptions } from "../../src/engine/interact";
import { Controls, Look, createTouchControls } from "../../src/engine/look";
import { REACH } from "../../src/engine/reach";

const SIZE = 400;
const made: Interact[] = [];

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
  made.push(interact);
  return { root, interact, look, surface, crate, camera };
}

const mouse = (target: EventTarget, type: string, init: Record<string, unknown> = {}) => {
  const { timeStamp = 0, ...rest } = init;
  const e = Object.assign(new Event(type, { bubbles: true }), { pointerType: "mouse", pointerId: 1, button: 0, movementX: 0, movementY: 0, clientX: 0, clientY: 0, ...rest });
  Object.defineProperty(e, "timeStamp", { value: timeStamp });
  return target.dispatchEvent(e);
};
const touch = (target: EventTarget, type: string, x: number, y: number, t = 0) => mouse(target, type, { pointerType: "touch", pointerId: 5, clientX: x, clientY: y, timeStamp: t });
const click = (target: EventTarget) => {
  mouse(target, "pointerdown");
  mouse(target, "pointerup");
};
const key = (code: string, target: EventTarget = window) => {
  const e = new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e.defaultPrevented;
};
const label = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-testid=interact-label]")!;
const crosshair = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-testid=crosshair]")!;

afterEach(() => {
  for (const i of made.splice(0)) i.dispose();
  document.body.replaceChildren();
});

describe("interact", () => {
  it("puts an assisted name under the thing as the view camera sees it, and a direct one under the crosshair", () => {
    const view = new PerspectiveCamera(70, 1, 0.05, 100);
    view.position.set(0, 0, 5);
    view.updateMatrixWorld();
    const { root, interact, crate } = scene({ view }, new Vector3(0.9, -0.9, -1.5));
    interact.register({ id: "jug", label: "Water jug", object: crate, assist: 1.5 });
    interact.update();
    expect(interact.hovered?.id).toBe("jug");
    const at = (el: HTMLElement) => el.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)!.slice(1).map(Number);
    const centre = crate.position.clone().project(view);
    const bottom = crate.position.clone().add(new Vector3(0, -0.15, 0)).project(view);
    const [x, y] = at(label(root));
    expect(x).toBeCloseTo(((centre.x + 1) / 2) * SIZE, 0);
    expect(y).toBeGreaterThan(((1 - bottom.y) / 2) * SIZE);
    expect(y).toBeLessThan(((1 - bottom.y) / 2) * SIZE + 12);
    expect(Math.abs(x - SIZE / 2)).toBeGreaterThan(10);
    const ahead = scene({ view }, new Vector3(0, 0, -2));
    ahead.interact.register({ id: "crate", label: "Crate", object: ahead.crate });
    ahead.interact.update();
    expect(at(label(ahead.root))).toEqual([SIZE / 2, SIZE / 2 + 18]);
  });

  it("puts a direct name under the thing when the target asks for it, as the view camera sees it", () => {
    const view = new PerspectiveCamera(70, 1, 0.05, 100);
    view.position.set(0, 0, 5);
    view.updateMatrixWorld();
    const { root, interact, crate } = scene({ view }, new Vector3(0, 0, -2));
    interact.register({ id: "plaque", label: "Plaque", object: crate, nameUnder: true });
    interact.update();
    expect(interact.hovered?.id).toBe("plaque");
    const at = (el: HTMLElement) => el.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)!.slice(1).map(Number);
    const centre = crate.position.clone().project(view);
    const bottom = crate.position.clone().add(new Vector3(0, -0.15, 0)).project(view);
    const [x, y] = at(label(root));
    expect(x).toBeCloseTo(((centre.x + 1) / 2) * SIZE, 0);
    expect(y).toBeGreaterThan(((1 - bottom.y) / 2) * SIZE);
    expect(y).toBeLessThan(((1 - bottom.y) / 2) * SIZE + 12);
    expect(y).not.toBe(SIZE / 2 + 18);
    expect(label(root).style.transform).toContain("translate(-50%, 0)");
  });

  it("puts that name above the thing instead when its bottom edge is below the screen and its top has room", () => {
    const { root, interact, crate, camera } = scene({}, new Vector3(0, -2.9, -2));
    crate.scale.set(1, 20, 1);
    crate.updateMatrixWorld();
    interact.register({ id: "plaque", label: "Plaque", object: crate, nameUnder: true });
    interact.update();
    expect(interact.hovered?.id).toBe("plaque");
    const top = new Vector3(0, 0.1, -1.85).project(camera);
    const [, y] = label(root).style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)!.slice(1).map(Number);
    expect(label(root).style.transform).toContain("translate(-50%, -100%)");
    expect(y).toBeCloseTo(((1 - top.y) / 2) * SIZE - 6, 0);
  });

  it("shows only the plain name under the crosshair, and a click acts on release over the same thing", () => {
    const { root, interact, crate, surface, camera } = scene();
    const acted: string[] = [];
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
    expect(label(root).textContent).toBe("Crate");
    expect(label(root).style.opacity).toBe("1");
    expect(root.querySelector("kbd")).toBeNull();
    expect(crosshair(root).style.opacity).toBe("1");
    mouse(surface, "pointerdown");
    expect(acted).toEqual([]);
    mouse(surface, "pointerup");
    expect(acted).toEqual(["crate"]);
    mouse(surface, "pointerdown");
    camera.rotation.y = 1;
    camera.updateMatrixWorld();
    mouse(surface, "pointerup");
    expect(acted).toEqual(["crate"]);
  });

  it("acts on E or Enter under the crosshair, but not while typing, unlocked, or on nothing", () => {
    const { root, interact, crate, look, camera } = scene();
    const acted: string[] = [];
    interact.register({ id: "crate", object: crate, act: () => acted.push("crate") });
    interact.update();
    expect(key("KeyE")).toBe(true);
    expect(key("Enter")).toBe(true);
    expect(acted).toEqual(["crate", "crate"]);
    const field = document.createElement("input");
    root.append(field);
    expect(key("KeyE", field)).toBe(false);
    look.locked = false;
    expect(key("KeyE")).toBe(false);
    look.locked = true;
    camera.rotation.y = 1;
    camera.updateMatrixWorld();
    interact.update();
    expect(key("KeyE")).toBe(false);
    expect(acted).toEqual(["crate", "crate"]);
  });

  it("lets the thing in hand take a click first, telling it whether the click is on a target", () => {
    const { interact, crate, surface } = scene();
    const acted: string[] = [];
    const seen: boolean[] = [];
    let take = false;
    const off = onHandUse((onTarget) => (seen.push(onTarget), take));
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    interact.update();
    click(surface);
    take = true;
    click(surface);
    expect(acted).toEqual(["crate"]);
    expect(seen).toEqual([true, true]);
    off();
    click(surface);
    expect(acted).toEqual(["crate", "crate"]);
  });

  it("does nothing beyond the one reach: no name, no act, and an intercept still sees the click", () => {
    const sources: string[] = [];
    const { root, interact, crate, surface } = scene({ intercept: (s) => (sources.push(s), false) }, new Vector3(0, 0, -(REACH + 0.3)));
    const acted: string[] = [];
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    interact.update();
    expect(interact.hovered).toBeNull();
    expect(label(root).style.opacity).toBe("0");
    click(surface);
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

  it("follows a changing name, and any solid thing in the scene hides what is behind it, but glass, hidden things and what the camera carries do not", () => {
    let open = false;
    const a = scene();
    a.interact.register({ id: "hatch", label: () => (open ? "Open hatch" : "Hatch"), object: a.crate, act: () => (open = !open) });
    a.interact.update();
    expect(label(a.root).textContent).toBe("Hatch");
    click(a.surface);
    a.interact.update();
    expect(label(a.root).textContent).toBe("Open hatch");
    a.interact.dispose();
    const b = scene();
    const room = new Scene();
    const pane = (z: number, material: MeshBasicMaterial) => {
      const m = new Mesh(new BoxGeometry(4, 4, 0.1), material);
      m.position.set(0, 0, z);
      room.add(m);
      return m;
    };
    room.add(b.crate, b.camera);
    const inHand = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshBasicMaterial());
    inHand.position.set(0, 0, -0.4);
    b.camera.add(inHand);
    pane(-1.2, new MeshBasicMaterial({ transparent: true, opacity: 0.3 }));
    pane(-1.4, new MeshBasicMaterial()).visible = false;
    room.updateMatrixWorld(true);
    b.interact.register({ id: "hatch", label: "Hatch", object: b.crate, act: () => undefined });
    b.interact.update();
    expect(b.interact.hovered?.id).toBe("hatch");
    const wall = pane(-1, new MeshBasicMaterial());
    wall.updateMatrixWorld();
    b.interact.update();
    expect(b.interact.hovered).toBeNull();
    const off = b.interact.register({ id: "wall", label: "Wall", object: wall, act: () => undefined, enabled: () => false });
    b.interact.update();
    expect(b.interact.hovered).toBeNull();
    off();
  });

  it("offers an enabled target only while its own reach check passes", () => {
    const { interact, crate } = scene();
    let near = false;
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => undefined, enabled: () => true, within: () => near });
    interact.update();
    expect(interact.hovered).toBeNull();
    near = true;
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
  });

  it("gives keyboards one button, for the named act under the crosshair, that shows when focused and acts only on it", () => {
    const { root, interact, crate, camera, look } = scene();
    const acted: string[] = [];
    let open = false;
    const off = interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate"), enabled: () => open });
    const far = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshBasicMaterial());
    far.position.set(2, 0, -2);
    far.updateMatrixWorld();
    interact.register({ id: "far", label: "Secret", object: far, act: () => acted.push("far") });
    interact.register({ id: "wheel", label: "Wheel", object: far, grip: { motion: { kind: "slide", axis: new Vector3(1, 0, 0) }, move: () => 0 } });
    const buttons = () => [...root.querySelectorAll("button")];
    interact.update();
    expect(buttons()).toHaveLength(0);
    open = true;
    interact.update();
    expect(buttons().map((b) => b.textContent)).toEqual(["Crate"]);
    const key = buttons()[0];
    expect(key.className).toContain("focus-visible:opacity-100");
    expect(key.className).toContain("focus-visible:ring-2");
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    window.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(key);
    const onward = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    window.dispatchEvent(onward);
    expect(onward.defaultPrevented).toBe(false);
    interact.update();
    expect(label(root).style.opacity).toBe("0");
    key.click();
    expect(acted).toEqual(["crate"]);
    camera.position.set(0, 0, 6);
    camera.updateMatrixWorld();
    key.click();
    expect(acted).toEqual(["crate"]);
    interact.update();
    expect(buttons()).toHaveLength(0);
    camera.position.set(0, 0, 0);
    camera.updateMatrixWorld();
    interact.update();
    open = false;
    key.click();
    expect(acted).toEqual(["crate"]);
    look.locked = false;
    const free = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    window.dispatchEvent(free);
    expect(free.defaultPrevented).toBe(false);
    off();
    interact.dispose();
    expect(root.querySelector("[data-testid=interact]")).toBeNull();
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

  it("rings the crosshair over a grip instead of the X, closes the ring while held, and keeps the X for a plain act", () => {
    const { root, interact, crate, surface } = scene();
    const mark = () => ({ hot: crosshair(root).dataset.hot, grip: crosshair(root).dataset.grip, turned: crosshair(root).style.transform });
    const off = interact.register({ id: "crate", label: "Crate", object: crate, act: () => {} });
    interact.update();
    expect(mark()).toEqual({ hot: "true", grip: "false", turned: "scale(1.35) rotate(45deg)" });
    off();
    interact.register({ id: "wheel", label: "Wheel", object: crate, grip: { motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(-0.5, 0, -2) }, move: () => 0 } });
    interact.update();
    expect(mark()).toEqual({ hot: "true", grip: "true", turned: "scale(1)" });
    mouse(surface, "pointerdown");
    interact.update();
    expect(mark()).toEqual({ hot: "true", grip: "true", turned: "scale(0.85)" });
    mouse(window, "pointerup");
    interact.update();
    expect(mark().grip).toBe("true");
    expect(mark().turned).toBe("scale(1)");
  });

  it("tells a grip its release was a tap by the pointer events' own times and travel, not when the handlers ran", () => {
    const { interact, crate, look, surface } = scene();
    const ends: boolean[] = [];
    interact.register({ id: "wheel", object: crate, grip: { motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(-0.5, 0, -2) }, move: () => {}, end: (tap) => void ends.push(tap) } });
    interact.update();
    const now = vi.spyOn(performance, "now");
    const press = (moves: Record<string, number>[], up = "pointerup", t = 100, free = false) => {
      now.mockReturnValue(0);
      look.locked = true;
      mouse(surface, "pointerdown", { timeStamp: 1_000, clientX: 200, clientY: 200 });
      look.locked = !free;
      for (const m of moves) mouse(surface, "pointermove", m);
      now.mockReturnValue(5_000);
      mouse(window, up, { timeStamp: 1_000 + t, clientX: 200, clientY: 200 });
    };
    press([]);
    press([{ movementX: 2, movementY: 1 }]);
    press([], "pointerup", 400);
    press([{ movementX: 20 }]);
    press([{ clientX: 202, clientY: 201 }], "pointerup", 100, true);
    press([{ clientX: 215, clientY: 200 }, { clientX: 200, clientY: 200 }], "pointerup", 100, true);
    press([], "pointercancel");
    look.locked = true;
    mouse(surface, "pointerdown", { timeStamp: 1_000 });
    window.dispatchEvent(new Event("blur"));
    vi.restoreAllMocks();
    expect(ends).toEqual([true, true, false, false, true, false, false, false]);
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

  it("turns a wheel seen from behind and above smoothly as the view swings through edge-on, the same for a locked or free mouse, and the same for the same drag near straight behind", () => {
    const center = new Vector3(0, -1.6, -2.2);
    const up = new Vector3(0, 1, 0);
    const drag = (deg: number, mode: string) => {
      const t = (deg * Math.PI) / 180;
      const axis = new Vector3(Math.cos(t), 0, Math.sin(t));
      const back = new Vector3().crossVectors(axis, up);
      const rim = (a: number) => center.clone().addScaledVector(up, 0.7 * Math.cos(a)).addScaledVector(back, 0.7 * Math.sin(a));
      const along = (a: number) => Math.abs(rim(a + 1e-4).sub(rim(a)).normalize().dot(rim(a).normalize()));
      let edge = 0;
      for (let a = 0; a < Math.PI / 2; a += 0.001) if (along(a) > along(edge)) edge = a;
      const grab = rim(edge + 0.08);
      const { interact, crate, camera, look, surface } = scene({}, grab);
      crate.scale.setScalar(0.01);
      crate.updateMatrixWorld();
      camera.lookAt(grab);
      camera.updateMatrixWorld();
      let turned = 0;
      interact.register({ id: "wheel", object: crate, grip: { motion: { kind: "turn", axis, center }, move: (a) => void (turned += a) } });
      interact.update();
      mouse(surface, "pointerdown", { clientX: SIZE / 2, clientY: SIZE / 2 });
      look.locked = mode === "locked";
      for (let i = 1; i <= 10; i++) mouse(surface, "pointermove", { movementY: 6, clientX: SIZE / 2, clientY: SIZE / 2 + 6 * i });
      mouse(window, "pointerup");
      interact.dispose();
      return turned;
    };
    for (const mode of ["locked", "free"]) {
      const sweep = Array.from({ length: 97 }, (_, i) => drag(-12 + i * 0.25, mode));
      const behind = sweep[48];
      expect(behind).toBeGreaterThan(0.6);
      expect(Math.min(...sweep)).toBeGreaterThan(0.3);
      for (let i = 44; i <= 52; i++) expect(sweep[i]).toBeCloseTo(behind, 2);
      for (let i = 1; i < sweep.length; i++) expect(Math.abs(sweep[i] - sweep[i - 1])).toBeLessThan(0.04);
      if (mode === "free") continue;
      sweep.forEach((locked, i) => expect(Math.abs(locked - drag(-12 + i * 0.25, "free"))).toBeLessThan(0.02));
    }
  });

  it.each(["locked", "free"])("turns a hub wheel a full turn for each circle of the hand wherever it was grabbed and whatever size the circle, mouse %s", (mode) => {
    const center = new Vector3(0, -1.2, -2);
    const axis = new Vector3(0, 1, 0);
    const circles = (grab: Vector3, size: number, around: "self" | "hub", rounds = 2) => {
      const { interact, crate, camera, look, surface } = scene({}, grab);
      crate.scale.setScalar(0.01);
      crate.updateMatrixWorld();
      camera.lookAt(grab);
      camera.updateMatrixWorld();
      let turned = 0;
      interact.register({ id: "wheel", object: crate, grip: { motion: { kind: "turn", axis, center, arm: 0.15 }, move: (a) => void (turned += a) } });
      interact.update();
      const px = (p: Vector3) => {
        const q = p.clone().project(camera);
        return { x: ((q.x + 1) / 2) * SIZE, y: ((1 - q.y) / 2) * SIZE };
      };
      const start = px(grab);
      const hub = px(center);
      const mid = around === "hub" ? hub : { x: start.x + size, y: start.y };
      const r = Math.hypot(start.x - mid.x, start.y - mid.y);
      const a0 = Math.atan2(start.y - mid.y, start.x - mid.x);
      mouse(surface, "pointerdown", { clientX: start.x, clientY: start.y });
      look.locked = mode === "locked";
      let last = start;
      const steps = 48 * rounds;
      for (let i = 1; i <= steps; i++) {
        const a = a0 - (i / 48) * Math.PI * 2;
        const next = { x: mid.x + r * Math.cos(a), y: mid.y + r * Math.sin(a) };
        mouse(surface, "pointermove", { movementX: next.x - last.x, movementY: next.y - last.y, clientX: next.x, clientY: next.y });
        last = next;
      }
      mouse(window, "pointerup");
      interact.dispose();
      return turned / rounds;
    };
    const rim = center.clone().add(new Vector3(0.45, 0, 0));
    const ways = [circles(rim, 0, "hub"), circles(center, 30, "self"), circles(center, 80, "self"), circles(center.clone().add(new Vector3(0.05, 0, 0.05)), 15, "self"), circles(rim, 40, "self")];
    for (const w of ways) expect(Math.abs(w) / (Math.PI * 2)).toBeGreaterThan(0.95);
    for (const w of ways) expect(Math.abs(w) / (Math.PI * 2)).toBeLessThan(1.05);
    expect(new Set(ways.map(Math.sign)).size).toBe(1);
  });

  it("stops a locked drag at the wheel's stop and turns back on the first move back, with nothing to unwind", () => {
    const { interact, crate, camera, surface } = scene({}, new Vector3(0, 0.4, -2));
    crate.scale.setScalar(0.01);
    crate.updateMatrixWorld();
    camera.lookAt(crate.position);
    camera.updateMatrixWorld();
    let angle = 0;
    const steps: number[] = [];
    interact.register({
      id: "dial",
      object: crate,
      grip: {
        motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(0, 0, -2) },
        move: (a) => {
          const took = Math.min(0.3, angle + a) - angle;
          steps.push(took);
          angle += took;
          return took;
        },
      },
    });
    interact.update();
    mouse(surface, "pointerdown");
    for (let i = 0; i < 20; i++) mouse(surface, "pointermove", { movementX: -10 });
    expect(angle).toBeCloseTo(0.3, 6);
    steps.length = 0;
    mouse(surface, "pointermove", { movementX: 10 });
    expect(steps[0]).toBeLessThan(-0.01);
    expect(angle).toBeLessThan(0.29);
  });

  it("ignores the moves Chrome sends at the corner while a first click takes the lock, so the grip and its drag are untouched", () => {
    const drag = (handover: boolean) => {
      const { interact, crate, camera, look, surface } = scene({}, new Vector3(0, 0.4, -2));
      crate.scale.setScalar(0.01);
      crate.updateMatrixWorld();
      camera.lookAt(crate.position);
      camera.updateMatrixWorld();
      let angle = 0;
      const steps: number[] = [];
      interact.register({ id: "dial", object: crate, grip: { motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(0, 0, -2) }, move: (a) => void (angle += a, steps.push(a)) } });
      look.locked = !handover;
      if (handover) look.pointer(0.5, 0.5);
      interact.update();
      mouse(surface, "pointerdown", { clientX: SIZE / 2, clientY: SIZE / 2 });
      if (handover) {
        look.locking = true;
        mouse(surface, "pointermove", { movementX: -720, movementY: -450, clientX: 0, clientY: 0 });
        Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => surface });
        mouse(surface, "pointermove", { movementX: 0, movementY: 0, clientX: 0, clientY: 0 });
        mouse(surface, "pointermove", { movementX: 0, movementY: 0, clientX: 0, clientY: 0 });
        look.locking = false;
        look.locked = true;
      }
      for (let i = 0; i < 10; i++) mouse(surface, "pointermove", { movementX: -10, clientX: 0, clientY: 0 });
      mouse(window, "pointerup");
      delete (document as { pointerLockElement?: unknown }).pointerLockElement;
      interact.dispose();
      return { angle, steps };
    };
    const clean = drag(false);
    const raced = drag(true);
    expect(clean.angle).toBeGreaterThan(0.3);
    expect(raced.angle).toBeCloseTo(clean.angle, 6);
    expect(raced.steps.filter((a) => a !== 0).map((a) => a.toFixed(6))).toEqual(clean.steps.map((a) => a.toFixed(6)));
    const { interact, crate, camera, look, surface } = scene({}, new Vector3(0, 0.4, -2));
    crate.scale.setScalar(0.01);
    crate.updateMatrixWorld();
    camera.lookAt(crate.position);
    camera.updateMatrixWorld();
    let flicked = 0;
    interact.register({ id: "dial", object: crate, grip: { motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(0, 0, -2) }, move: (a) => void (flicked += a) } });
    look.locked = false;
    look.pointer(0.5, 0.5);
    interact.update();
    mouse(surface, "pointerdown", { clientX: SIZE / 2, clientY: SIZE / 2 });
    mouse(surface, "pointermove", { movementX: -450, clientX: SIZE / 2 - 150, clientY: SIZE / 2 });
    expect(flicked).toBeGreaterThan(0.5);
  });

  it("throws what is held on release even when the aim drifted off the target pressed, but a plain act still needs the same target", () => {
    const sources: string[] = [];
    let holding = true;
    const { interact, crate, camera, surface } = scene({ intercept: (src) => (holding ? (sources.push(src), true) : false) });
    const acted: string[] = [];
    interact.register({ id: "crate", object: crate, act: () => acted.push("crate") });
    const away = () => {
      camera.rotation.y = 1;
      camera.updateMatrixWorld();
    };
    const back = () => {
      camera.rotation.y = 0;
      camera.updateMatrixWorld();
      interact.update();
    };
    interact.update();
    mouse(surface, "pointerdown");
    away();
    mouse(surface, "pointerup");
    expect(sources).toEqual(["click"]);
    back();
    holding = false;
    mouse(surface, "pointerdown");
    away();
    mouse(surface, "pointerup");
    expect(acted).toEqual([]);
    back();
    let taking = true;
    const off = onHandUse(() => taking);
    mouse(surface, "pointerdown");
    away();
    mouse(surface, "pointerup");
    expect(acted).toEqual([]);
    taking = false;
    off();
    expect(sources).toEqual(["click"]);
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
    touch(b.surface, "pointerdown", SIZE / 2 + 20, SIZE / 2 + 20);
    expect(b.interact.gripping).toBe(true);
    expect(b.look.aim.x).toBeGreaterThan(0);
    b.interact.release();
    expect(b.look.aim).toEqual({ x: 0, y: 0 });
  });

  it("on touch, a tap picks a thing beside the player and nearer than his eye, while the crosshair still starts at the eye", () => {
    const eye = new Vector3(0, 0, -3);
    const sight = (r: Ray) => Math.max(0, eye.clone().sub(r.origin).dot(r.direction));
    const { interact, crate, look, surface, camera } = scene({ sight }, new Vector3(0.8, 0, -1.5));
    look.locked = false;
    const acted: string[] = [];
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    const p = crate.position.clone().project(camera);
    const [x, y] = [((p.x + 1) / 2) * SIZE, ((1 - p.y) / 2) * SIZE];
    touch(surface, "pointerdown", x, y, 0);
    touch(window, "pointerup", x, y, 100);
    expect(acted).toEqual(["crate"]);
    const centred = scene({ sight }, new Vector3(0, 0, -2));
    centred.interact.register({ id: "near", object: centred.crate, act: () => undefined });
    centred.interact.update();
    expect(centred.interact.hovered).toBeNull();
  });

  it("on touch, shows an aim point and the name under it: at the finger while it is down, at the centre after", () => {
    const { root, interact, crate, look, surface } = scene();
    look.locked = false;
    const side = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), new MeshBasicMaterial());
    side.position.set(0.8, 0, -2);
    side.updateMatrixWorld();
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => undefined });
    interact.register({ id: "side", label: "Lamp", object: side, act: () => undefined });
    const x = (SIZE / 2) * (1 + 0.8 / (2 * Math.tan((35 * Math.PI) / 180)));
    touch(surface, "pointerdown", x, SIZE / 2, 0);
    interact.update();
    expect(interact.hovered?.id).toBe("side");
    expect(crosshair(root).style.opacity).toBe("1");
    expect(crosshair(root).style.translate).not.toBe("");
    expect(label(root).textContent).toBe("Lamp");
    expect(label(root).style.opacity).toBe("1");
    touch(window, "pointerup", x, SIZE / 2, 500);
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
    expect(crosshair(root).style.opacity).toBe("1");
    expect(label(root).textContent).toBe("Crate");
    expect(look.aim).toEqual({ x: 0, y: 0 });
  });

  it("makes a left half touch the stick only on empty space, and a touch that starts on something in reach grabs it", () => {
    const { root, interact, crate, look, surface } = scene({}, new Vector3(-0.8, 0, -2));
    look.locked = false;
    const controls = new Controls();
    window.matchMedia = ((q: string) => ({ matches: q === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
    const pad = createTouchControls(root, controls);
    Object.defineProperty(root, "clientWidth", { value: SIZE });
    root.getBoundingClientRect = surface.getBoundingClientRect;
    const turns: number[] = [];
    const acted: string[] = [];
    interact.register({ id: "valve", object: crate, act: () => acted.push("tap"), grip: { motion: { kind: "turn", axis: new Vector3(0, 0, 1), center: new Vector3(-0.8, 0, -2) }, move: (a) => void turns.push(a) } });
    crate.scale.set(3, 3, 1);
    crate.updateMatrixWorld();
    const onCrate = (SIZE / 2) * (1 - 0.8 / (2 * Math.tan((35 * Math.PI) / 180)));
    touch(surface, "pointerdown", 185, SIZE / 2, 0);
    expect(interact.gripping).toBe(false);
    touch(window, "pointermove", 160, SIZE / 2 - 30, 50);
    expect(controls.stick.x).toBeLessThan(0);
    touch(window, "pointerup", 160, SIZE / 2 - 30, 100);
    expect(turns).toEqual([]);
    expect(acted).toEqual([]);
    touch(surface, "pointerdown", onCrate, SIZE / 2 - 40, 200);
    expect(interact.gripping).toBe(true);
    expect(controls.stick.x).toBe(0);
    touch(window, "pointermove", onCrate + 30, SIZE / 2 - 40, 250);
    expect(turns.length).toBeGreaterThan(0);
    expect(controls.stick.x).toBe(0);
    touch(window, "pointerup", onCrate + 30, SIZE / 2 - 40, 300);
    expect(interact.gripping).toBe(false);
    pad.dispose();
  });

  it("lets go of a grip on a jump press, from the keyboard or the touch button", () => {
    const { interact, crate, surface } = scene();
    const controls = new Controls();
    const ended: string[] = [];
    interact.register({ id: "lever", object: crate, grip: { motion: { kind: "slide", axis: new Vector3(0, 1, 0) }, move: () => undefined, end: () => ended.push("end") } });
    interact.update();
    mouse(surface, "pointerdown");
    expect(interact.gripping).toBe(true);
    controls.press("Space", true);
    expect(interact.gripping).toBe(false);
    expect(controls.read().jump).toBe(true);
    controls.press("Space", false);
    interact.update();
    mouse(surface, "pointerdown");
    expect(interact.gripping).toBe(true);
    controls.touchJump = true;
    expect(interact.gripping).toBe(false);
    expect(ended).toEqual(["end", "end"]);
  });

  it("hides the crosshair and the name, and ignores clicks, while the look is paused", () => {
    const { root, interact, crate, look, surface } = scene();
    const acted: string[] = [];
    interact.register({ id: "crate", label: "Crate", object: crate, act: () => acted.push("crate") });
    look.paused = true;
    interact.update();
    expect(interact.hovered).toBeNull();
    expect(crosshair(root).style.opacity).toBe("0");
    expect(label(root).style.opacity).toBe("0");
    click(surface);
    expect(acted).toEqual([]);
    look.paused = false;
    interact.update();
    expect(crosshair(root).style.opacity).toBe("1");
    click(surface);
    expect(acted).toEqual(["crate"]);
  });

  it("does not pick a hidden mesh inside a target, but a proxy with a hidden material still works", () => {
    const { interact, crate } = scene();
    const blob = new Mesh(new BoxGeometry(3, 3, 0.1), new MeshBasicMaterial());
    blob.visible = false;
    blob.position.set(0, 0, 0.5);
    const lamp = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial());
    lamp.position.set(2, 0, -2);
    lamp.add(blob);
    lamp.updateMatrixWorld(true);
    interact.register({ id: "lamp", object: lamp, act: () => undefined });
    interact.update();
    expect(interact.hovered).toBeNull();
    const proxy = new Mesh(new BoxGeometry(1, 1, 0.1), new MeshBasicMaterial({ visible: false }));
    proxy.position.copy(crate.position);
    proxy.updateMatrixWorld();
    interact.register({ id: "dial", object: proxy, act: () => undefined });
    interact.update();
    expect(interact.hovered?.id).toBe("dial");
  });
});
