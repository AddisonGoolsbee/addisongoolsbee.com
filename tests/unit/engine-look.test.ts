// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { Controls, LOOK, Look, bindLook, borrowLook, carrier, carryLock, createTouchControls, looking, takeTouch } from "../../src/engine/look";

const pointer = (el: EventTarget, type: string, init: Record<string, unknown>) =>
  el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType: "mouse", pointerId: 1, button: 0, movementX: 0, movementY: 0, clientX: 0, clientY: 0, ...init }));
const key = (type: "keydown" | "keyup", code: string, repeat = false) => window.dispatchEvent(new KeyboardEvent(type, { code, repeat, cancelable: true }));

function lockable() {
  const el = document.createElement("canvas");
  document.body.append(el);
  let lockedTo: Element | null = null;
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => lockedTo });
  const requests = vi.fn((): Promise<void> => {
    lockedTo = el;
    document.dispatchEvent(new Event("pointerlockchange"));
    return Promise.resolve();
  });
  el.requestPointerLock = requests as unknown as typeof el.requestPointerLock;
  HTMLElement.prototype.requestPointerLock = function (this: HTMLElement) {
    lockedTo = this;
    document.dispatchEvent(new Event("pointerlockchange"));
    return Promise.resolve();
  } as typeof HTMLElement.prototype.requestPointerLock;
  const activation = { isActive: false };
  Object.defineProperty(navigator, "userActivation", { configurable: true, value: activation });
  document.exitPointerLock = () => {
    lockedTo = null;
    document.dispatchEvent(new Event("pointerlockchange"));
  };
  return { el, requests, activation, escape: () => document.exitPointerLock() };
}

afterEach(() => {
  delete (HTMLElement.prototype as { requestPointerLock?: unknown }).requestPointerLock;
  document.body.replaceChildren();
  delete (document as { pointerLockElement?: unknown }).pointerLockElement;
});

describe("look", () => {
  it("turns 1:1 from raw deltas with no smoothing: right turns right, down looks down", () => {
    const look = new Look();
    look.move(100, 50);
    expect(look.yaw).toBeCloseTo(-100 * LOOK.mouse, 10);
    expect(look.pitch).toBeCloseTo(-50 * LOOK.mouse, 10);
    look.update(1 / 60);
    expect(look.yaw).toBeCloseTo(-100 * LOOK.mouse, 10);
    expect(LOOK.mouse).toBe(0.0022);
  });

  it("turns slower when zoomed in and follows a changed sensitivity", () => {
    const look = new Look();
    look.zoom = 4;
    look.move(100, 0);
    expect(look.yaw).toBeCloseTo((-100 * LOOK.mouse) / 4, 10);
    look.zoom = 1;
    look.sensitivity = 0.001;
    look.move(100, 0);
    expect(look.yaw).toBeCloseTo((-100 * LOOK.mouse) / 4 - 0.1, 10);
  });

  it("clamps pitch to 89 degrees and never rolls", () => {
    const look = new Look();
    look.move(0, -100000);
    expect(look.pitch).toBeCloseTo((89 * Math.PI) / 180, 10);
    look.move(0, 200000);
    expect(look.pitch).toBeCloseTo((-89 * Math.PI) / 180, 10);
  });

  it("orbits only while dragging, then coasts on a little inertia and settles", () => {
    const look = new Look({ mode: "orbit" });
    look.grab();
    look.move(-30, 0);
    look.update(1 / 60);
    const dragged = look.yaw;
    expect(dragged).toBeCloseTo(30 * LOOK.mouse, 10);
    look.release();
    look.update(1 / 60);
    expect(look.yaw).toBeGreaterThan(dragged);
    for (let i = 0; i < 120; i++) look.update(1 / 60);
    expect(look.coasting).toBe(false);
    expect(look.yaw - dragged).toBeLessThan(0.5);
  });
});

describe("controls", () => {
  it("maps WASD and arrows to movement, Shift to sprint and Space to jump, never Ctrl", () => {
    const c = new Controls();
    expect(c.press("KeyW", true)).toBe(true);
    expect(c.press("ArrowRight", true)).toBe(true);
    expect(c.press("ShiftLeft", true)).toBe(true);
    expect(c.press("ControlLeft", true)).toBe(false);
    const input = c.read();
    expect(input.z).toBeCloseTo(Math.SQRT1_2, 6);
    expect(input.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(input.run).toBe(true);
    expect(input.jump).toBe(false);
    c.press("Space", true);
    expect(c.read().jump).toBe(true);
    c.clear();
    c.press("KeyC", true);
    expect(c.read().crouch).toBe(true);
    c.clear();
    expect(c.read()).toEqual({ x: 0, z: 0, run: false, jump: false, crouch: false });
  });

  it("counts a key or Jump button tapped and let go between two reads, once", () => {
    const c = new Controls();
    c.press("Space", true);
    c.press("Space", false);
    c.press("KeyW", true);
    c.press("KeyW", false);
    expect(c.moving).toBe(true);
    expect(c.moving).toBe(true);
    const tapped = c.read();
    expect(c.moving).toBe(false);
    expect(tapped.jump).toBe(true);
    expect(tapped.z).toBe(1);
    expect(c.read()).toEqual({ x: 0, z: 0, run: false, jump: false, crouch: false });
    c.touchJump = true;
    c.touchJump = false;
    expect(c.read().jump).toBe(true);
    expect(c.read().jump).toBe(false);
    c.press("Space", true);
    c.read();
    expect(c.read().jump).toBe(true);
    c.press("Space", false);
    expect(c.read().jump).toBe(false);
  });

  it("reports a let go before a second press that both land between two reads, so a double jump at a low frame rate still counts", () => {
    const c = new Controls();
    c.press("Space", true);
    expect(c.read().jump).toBe(true);
    c.press("Space", false);
    c.press("Space", true);
    expect(c.read().jump).toBe(false);
    expect(c.read().jump).toBe(true);
    c.press("Space", false);
    c.press("Space", true);
    c.press("Space", false);
    expect(c.read().jump).toBe(false);
    expect(c.read().jump).toBe(true);
    expect(c.read().jump).toBe(false);
    c.touchJump = true;
    expect(c.read().jump).toBe(true);
    c.touchJump = false;
    c.touchJump = true;
    expect(c.read().jump).toBe(false);
    expect(c.read().jump).toBe(true);
  });
});

describe("binding", () => {
  it("never turns the view while the mouse is free, before the first lock or after Esc, and the cursor only aims", () => {
    const { el, escape } = lockable();
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    pointer(el, "pointermove", { movementX: 40, clientX: 1, clientY: 1 });
    expect(look.yaw).toBe(0);
    expect(look.locked).toBe(false);
    pointer(el, "pointerdown", {});
    pointer(el, "pointermove", { movementX: 40 });
    expect(look.yaw).toBeCloseTo(-40 * LOOK.mouse, 10);
    escape();
    pointer(el, "pointermove", { movementX: 40, movementY: 30, clientX: 5, clientY: 5 });
    expect(look.yaw).toBeCloseTo(-40 * LOOK.mouse, 10);
    expect(look.pitch).toBe(0);
    b.dispose();
  });

  it("reads Space held through key repeat and let go on a repeat's frame as one press, never a second jump", () => {
    const { el } = lockable();
    const controls = new Controls();
    const b = bindLook(el, new Look(), { controls });
    const reads: boolean[] = [];
    key("keydown", "Space");
    reads.push(controls.read().jump);
    key("keydown", "Space", true);
    reads.push(controls.read().jump);
    key("keydown", "Space", true);
    reads.push(controls.read().jump);
    key("keydown", "Space", true);
    key("keyup", "Space");
    reads.push(controls.read().jump);
    reads.push(controls.read().jump);
    reads.push(controls.read().jump);
    expect(reads).toEqual([true, true, true, false, false, false]);
    key("keydown", "Space");
    reads.length = 0;
    reads.push(controls.read().jump);
    key("keyup", "Space");
    key("keydown", "Space");
    reads.push(controls.read().jump);
    reads.push(controls.read().jump);
    expect(reads, "a let go and a fresh press between two reads still reads as a release then a press").toEqual([true, false, true]);
    b.dispose();
  });

  it("locks on the first click or movement key, aims at the centre, and Esc frees it until the next input", () => {
    const { el, requests, escape } = lockable();
    const look = new Look();
    const controls = new Controls();
    const b = bindLook(el, look, { controls });
    key("keydown", "KeyW");
    expect(requests).toHaveBeenCalledTimes(1);
    expect(look.locked).toBe(true);
    expect(look.centered).toBe(true);
    expect(controls.read().z).toBe(1);
    pointer(el, "pointermove", { movementX: 10 });
    expect(look.yaw).toBeCloseTo(-10 * LOOK.mouse, 10);
    escape();
    expect(look.locked).toBe(false);
    expect(controls.read().z).toBe(0);
    key("keyup", "KeyW");
    pointer(el, "pointerdown", {});
    expect(requests).toHaveBeenCalledTimes(2);
    expect(look.locked).toBe(true);
    b.dispose();
    expect(look.locked).toBe(false);
  });

  it("keeps the aim and the view through the moves Chrome sends at the corner while a click takes the lock, but follows a free flick of any size", () => {
    const { el } = lockable();
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0, toJSON: () => ({}) });
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    pointer(el, "pointermove", { movementX: 500, clientX: 380, clientY: 100 });
    expect(look.aim.x).toBeCloseTo(0.9, 6);
    pointer(el, "pointermove", { clientX: 300, clientY: 100 });
    const aim = { ...look.aim };
    const yaw = look.yaw;
    let grant = () => undefined as void;
    el.requestPointerLock = (() =>
      new Promise<void>((done) => {
        grant = () => {
          Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => el });
          done();
        };
      })) as unknown as typeof el.requestPointerLock;
    pointer(el, "pointerdown", { clientX: 300, clientY: 100 });
    expect(look.locking).toBe(true);
    pointer(el, "pointermove", { movementX: -720, movementY: -450, clientX: 0, clientY: 0 });
    expect(look.aim).toEqual(aim);
    expect(look.yaw).toBe(yaw);
    grant();
    pointer(el, "pointermove", { movementX: 5, clientX: 0, clientY: 0 });
    expect(look.locked).toBe(false);
    expect(look.aim).toEqual(aim);
    expect(look.yaw).toBeCloseTo(yaw - 5 * LOOK.mouse, 10);
    document.dispatchEvent(new Event("pointerlockchange"));
    expect(look.locked).toBe(true);
    expect(look.locking).toBe(false);
    b.dispose();
  });

  it("swallows a refused relock and asks again only on the next input", async () => {
    const { el, requests } = lockable();
    requests.mockImplementationOnce((): Promise<void> => Promise.reject(new DOMException("cooldown", "SecurityError")));
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    key("keydown", "KeyA");
    await Promise.resolve();
    expect(look.locked).toBe(false);
    expect(requests).toHaveBeenCalledTimes(1);
    key("keydown", "KeyA");
    expect(requests).toHaveBeenCalledTimes(2);
    expect(look.locked).toBe(true);
    b.dispose();
  });

  it("drops held keys on blur and stays unlocked while suspended", () => {
    const { el, requests } = lockable();
    const look = new Look();
    const controls = new Controls();
    const b = bindLook(el, look, { controls });
    key("keydown", "KeyD");
    window.dispatchEvent(new Event("blur"));
    expect(controls.read().x).toBe(0);
    b.suspend(true);
    expect(look.locked).toBe(false);
    key("keydown", "KeyD");
    pointer(el, "pointerdown", {});
    expect(requests).toHaveBeenCalledTimes(1);
    expect(controls.read().x).toBe(0);
    b.suspend(false);
    key("keydown", "KeyD");
    expect(look.locked).toBe(true);
    b.dispose();
  });

  it("takes the lock when a pause lifts right after the click that lifted it, and shows the pause on the look", () => {
    const { el, requests, activation } = lockable();
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    b.suspend(true);
    expect(look.paused).toBe(true);
    pointer(el, "pointerdown", {});
    expect(requests).not.toHaveBeenCalled();
    activation.isActive = true;
    b.suspend(false);
    expect(look.paused).toBe(false);
    expect(requests).toHaveBeenCalledTimes(1);
    expect(look.locked).toBe(true);
    document.exitPointerLock();
    b.suspend(true);
    pointer(el, "pointerdown", {});
    activation.isActive = false;
    b.suspend(false);
    expect(requests).toHaveBeenCalledTimes(1);
    b.suspend(true);
    b.suspend(false);
    expect(requests).toHaveBeenCalledTimes(1);
    b.dispose();
  });

  it("gives back a lock that lands after a dialog suspended the look", () => {
    const { el, requests } = lockable();
    let grant = () => undefined as void;
    const real = requests.getMockImplementation()!;
    requests.mockImplementationOnce((): Promise<void> => {
      grant = () => void real();
      return Promise.resolve();
    });
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    key("keydown", "KeyW");
    b.suspend(true);
    grant();
    expect(document.pointerLockElement).toBeNull();
    expect(look.locked).toBe(false);
    b.dispose();
  });

  it("lends the look to a dialog, freeing the mouse and keys, then hands a held lock back", () => {
    const { el, requests } = lockable();
    const look = new Look();
    const controls = new Controls();
    const b = bindLook(el, look, { controls });
    expect(looking()).toBe(true);
    key("keydown", "KeyW");
    expect(look.locked).toBe(true);
    const giveBack = borrowLook();
    expect(look.locked).toBe(false);
    expect(controls.read().z).toBe(0);
    key("keydown", "KeyD");
    pointer(el, "pointerdown", {});
    expect(requests).toHaveBeenCalledTimes(1);
    expect(controls.read().x).toBe(0);
    giveBack();
    giveBack();
    expect(requests).toHaveBeenCalledTimes(2);
    expect(look.locked).toBe(true);
    b.dispose();
    expect(looking()).toBe(false);
  });

  it("leaves a held lock off when the dialog closes toward a link", () => {
    const { el, requests } = lockable();
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    key("keydown", "KeyW");
    expect(requests).toHaveBeenCalledTimes(1);
    borrowLook()(false);
    expect(requests).toHaveBeenCalledTimes(1);
    expect(look.locked).toBe(false);
    b.dispose();
  });

  it("hands a free mouse back free", () => {
    const { el, requests } = lockable();
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    borrowLook()();
    expect(requests).not.toHaveBeenCalled();
    expect(look.locked).toBe(false);
    b.dispose();
  });

  it("leaves the pointer free for a movement key pressed after a touch, and lets a held lock go at the next touch", () => {
    const { el, requests } = lockable();
    const look = new Look();
    const controls = new Controls();
    const b = bindLook(el, look, { controls });
    pointer(el, "pointerdown", { pointerType: "touch", pointerId: 3, clientX: 300, clientY: 200 });
    pointer(el, "pointerup", { pointerType: "touch", pointerId: 3, clientX: 300, clientY: 200 });
    key("keydown", "KeyW");
    expect(requests).not.toHaveBeenCalled();
    expect(look.locked).toBe(false);
    expect(controls.read().z).toBe(1);
    key("keyup", "KeyW");
    pointer(el, "pointerdown", { pointerType: "touch", pointerId: 4, clientX: 320, clientY: 180 });
    expect(look.input).toBe("touch");
    pointer(el, "pointerup", { pointerType: "touch", pointerId: 4 });
    pointer(el, "pointerdown", {});
    expect(look.locked).toBe(true);
    pointer(el, "pointerdown", { pointerType: "touch", pointerId: 5, clientX: 0, clientY: 0 });
    expect(look.locked).toBe(false);
    expect(document.pointerLockElement).toBe(null);
    pointer(el, "pointerup", { pointerType: "touch", pointerId: 5 });
    key("keydown", "KeyD");
    expect(look.locked).toBe(false);
    key("keyup", "KeyD");
    pointer(el, "pointerdown", {});
    key("keydown", "KeyW");
    expect(look.locked).toBe(true);
    b.dispose();
  });

  it("ignores keys typed into a text field", () => {
    const { el, requests } = lockable();
    const controls = new Controls();
    const b = bindLook(el, new Look(), { controls });
    const input = document.createElement("input");
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true }));
    expect(requests).not.toHaveBeenCalled();
    expect(controls.read().z).toBe(0);
    b.dispose();
  });

  it("looks with a finger on the right half, slowed by zoom like the mouse, and moves with a stick on the left half", () => {
    window.matchMedia = ((q: string) => ({ matches: q === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
    const root = document.createElement("div");
    Object.defineProperty(root, "clientWidth", { value: 400 });
    const el = document.createElement("canvas");
    Object.defineProperty(el, "clientWidth", { value: 400 });
    root.append(el);
    document.body.append(root);
    const look = new Look();
    const controls = new Controls();
    const touch = createTouchControls(root, controls);
    const b = bindLook(el, look, { controls, claim: touch.claim });
    const t = (type: string, id: number, x: number, y: number, target: EventTarget = el) => pointer(target, type, { pointerType: "touch", pointerId: id, clientX: x, clientY: y });
    t("pointerdown", 7, 300, 200);
    t("pointermove", 7, 340, 200);
    expect(look.yaw).toBeCloseTo((-40 * LOOK.touchSpan) / 400, 10);
    look.zoom = 5;
    t("pointermove", 7, 380, 200);
    expect(look.yaw).toBeCloseTo((-40 * LOOK.touchSpan) / 400 - (40 * LOOK.touchSpan) / 400 / 5, 10);
    look.zoom = 1;
    look.set(0, 0);
    t("pointermove", 7, 420, 200);
    expect(look.yaw).toBeCloseTo((-40 * LOOK.touchSpan) / 400, 10);
    t("pointerdown", 8, 80, 300);
    t("pointermove", 8, 80, 244, window);
    expect(controls.read().z).toBeCloseTo(1, 6);
    expect(look.yaw).toBeCloseTo((-40 * LOOK.touchSpan) / 400, 10);
    t("pointerup", 8, 80, 244, window);
    expect(controls.read().z).toBe(0);
    const jump = root.querySelector<HTMLButtonElement>("[data-testid=touch-jump]")!;
    pointer(jump, "pointerdown", { pointerType: "touch", pointerId: 9 });
    expect(controls.read().jump).toBe(true);
    b.dispose();
    touch.dispose();
    expect(root.querySelector("[data-testid=touch-controls]")).toBeNull();
  });

  it("walks with a thumb put down on the stick even over something the finger could pick up, and lets a touch elsewhere pick it", () => {
    window.matchMedia = ((q: string) => ({ matches: q === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
    const root = document.createElement("div");
    Object.defineProperty(root, "clientWidth", { value: 400 });
    const el = document.createElement("canvas");
    Object.defineProperty(el, "clientWidth", { value: 400 });
    root.append(el);
    document.body.append(root);
    const look = new Look();
    const controls = new Controls();
    const touch = createTouchControls(root, controls);
    const b = bindLook(el, look, { controls, claim: touch.claim });
    const off = takeTouch(() => true);
    const stick = root.querySelector<HTMLElement>("[data-testid=touch-stick]")!;
    stick.getBoundingClientRect = () => ({ left: 40, top: 260, width: 80, height: 80, right: 120, bottom: 340, x: 40, y: 260 }) as DOMRect;
    const t = (type: string, id: number, x: number, y: number, target: EventTarget = el) => pointer(target, type, { pointerType: "touch", pointerId: id, clientX: x, clientY: y });
    t("pointerdown", 8, 85, 305);
    t("pointermove", 8, 85, 249, window);
    expect(controls.read().z).toBeCloseTo(1, 6);
    t("pointerup", 8, 85, 249, window);
    t("pointerdown", 9, 150, 100);
    t("pointermove", 9, 150, 44, window);
    expect(controls.read().z).toBe(0);
    t("pointerup", 9, 150, 44, window);
    off();
    b.dispose();
    touch.dispose();
  });

  it("ignores a pinch and all look while paused, fades the touch controls while paused or hidden, and draws jump as an icon", () => {
    window.matchMedia = ((q: string) => ({ matches: q === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
    const root = document.createElement("div");
    Object.defineProperty(root, "clientWidth", { value: 320 });
    const el = document.createElement("canvas");
    Object.defineProperty(el, "clientWidth", { value: 320 });
    root.append(el);
    document.body.append(root);
    const look = new Look();
    const controls = new Controls();
    const touch = createTouchControls(root, controls);
    const b = bindLook(el, look, { controls, claim: touch.claim });
    const layer = root.querySelector<HTMLElement>("[data-testid=touch-controls]")!;
    const jump = root.querySelector<HTMLButtonElement>("[data-testid=touch-jump]")!;
    expect(jump.textContent).toBe("");
    expect(jump.getAttribute("aria-label")).toBe("Jump");
    expect(jump.querySelector("svg")).not.toBeNull();
    const base = layer.firstElementChild as HTMLElement;
    expect(parseFloat(base.style.width)).toBeLessThan(96);
    expect(parseFloat(base.style.left) + parseFloat(base.style.width) / 2).toBeLessThan(320 * 0.33);
    const t = (type: string, id: number, x: number, y: number, target: EventTarget = el) => pointer(target, type, { pointerType: "touch", pointerId: id, clientX: x, clientY: y });
    t("pointerdown", 1, 200, 100);
    t("pointerdown", 2, 280, 200);
    t("pointermove", 1, 180, 80);
    t("pointermove", 2, 300, 220);
    expect(look.yaw).toBe(0);
    t("pointerup", 2, 300, 220, window);
    t("pointermove", 1, 200, 80);
    expect(look.yaw).toBeLessThan(0);
    t("pointerup", 1, 200, 80, window);
    look.set(0, 0);
    expect(layer.style.opacity).toBe("1");
    b.suspend(true);
    expect(layer.style.opacity).toBe("0");
    t("pointerdown", 3, 200, 100);
    t("pointermove", 3, 240, 100);
    t("pointerdown", 4, 60, 200);
    t("pointermove", 4, 60, 150, window);
    expect(look.yaw).toBe(0);
    expect(controls.stick.y).toBe(0);
    t("pointerup", 3, 240, 100, window);
    t("pointerup", 4, 60, 150, window);
    b.suspend(false);
    expect(layer.style.opacity).toBe("1");
    touch.show(false);
    expect(layer.style.opacity).toBe("0");
    expect(touch.claim(Object.assign(new Event("pointerdown"), { pointerType: "touch", clientX: 40, clientY: 200 }) as PointerEvent)).toBe(false);
    touch.show(true);
    expect(layer.style.opacity).toBe("1");
    b.dispose();
    touch.dispose();
  });
});

function chrome() {
  let lockedTo: Element | null = null;
  const activation = { isActive: false };
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => lockedTo });
  Object.defineProperty(navigator, "userActivation", { configurable: true, value: activation });
  const change = () => document.dispatchEvent(new Event("pointerlockchange"));
  const grants: Element[] = [];
  HTMLElement.prototype.requestPointerLock = function (this: HTMLElement) {
    if (!lockedTo && !activation.isActive) return Promise.reject(new DOMException("needs a gesture", "NotAllowedError"));
    lockedTo = this;
    grants.push(this);
    change();
    return Promise.resolve();
  } as typeof HTMLElement.prototype.requestPointerLock;
  document.exitPointerLock = () => {
    lockedTo = null;
    change();
  };
  const canvas = () => document.body.appendChild(document.createElement("canvas"));
  const gesture = (fn: () => void) => {
    activation.isActive = true;
    fn();
    activation.isActive = false;
  };
  return { canvas, gesture, grants, locked: () => lockedTo };
}

describe("arrival capture", () => {
  afterEach(() => history.replaceState(null, "", "/"));

  it("starts still and free on a cold load: no gesture, no lock, and the mouse never turns", () => {
    const c = chrome();
    history.replaceState(null, "", "/moon");
    const el = c.canvas();
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    pointer(el, "pointermove", { movementX: 80, movementY: 20, clientX: 9, clientY: 9 });
    expect(c.locked()).toBe(null);
    expect([look.yaw, look.pitch]).toEqual([0, 0]);
    b.dispose();
  });

  it("carries a held lock across a crossing into the next space with no gesture there", async () => {
    const c = chrome();
    history.replaceState(null, "", "/moon");
    const from = c.canvas();
    const a = bindLook(from, new Look(), { controls: new Controls() });
    c.gesture(() => pointer(from, "pointerdown", {}));
    expect(c.locked()).toBe(from);
    a.dispose();
    from.remove();
    history.pushState(null, "", "/vault");
    await new Promise((r) => setTimeout(r));
    const to = c.canvas();
    const look = new Look();
    const b = bindLook(to, look, { controls: new Controls() });
    expect(c.locked()).toBe(to);
    expect(look.locked).toBe(true);
    pointer(to, "pointermove", { movementX: 50 });
    expect(look.yaw).toBeCloseTo(-50 * LOOK.mouse, 10);
    b.dispose();
  });

  it("lets go when the crossing leads out of the spaces, home or a page", async () => {
    const c = chrome();
    history.replaceState(null, "", "/moon");
    const el = c.canvas();
    const b = bindLook(el, new Look(), { controls: new Controls() });
    c.gesture(() => key("keydown", "KeyW"));
    key("keyup", "KeyW");
    expect(c.locked()).toBe(el);
    b.dispose();
    history.pushState(null, "", "/");
    await new Promise((r) => setTimeout(r));
    expect(c.locked()).toBe(null);
  });

  it("takes the lock at the click on a home entrance and hands it to the space that mounts later", async () => {
    const c = chrome();
    c.gesture(() => carryLock("/moon"));
    expect(c.locked()).toBe(carrier());
    history.pushState(null, "", "/moon");
    const el = c.canvas();
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    expect(look.locked).toBe(true);
    b.dispose();
    await new Promise((r) => setTimeout(r));
    expect(c.locked()).toBe(null);
    carryLock("/");
    carryLock("/moon");
    expect(c.locked()).toBe(null);
  });

  it("never takes the lock for a tap on a home entrance, so touches in the space keep their place", () => {
    const c = chrome();
    pointer(document.body, "pointerdown", { pointerType: "touch", pointerId: 4, clientX: 120, clientY: 300 });
    c.gesture(() => carryLock("/moon"));
    expect(c.locked()).toBe(null);
    pointer(document.body, "pointerdown", { pointerType: "mouse", pointerId: 1, clientX: 120, clientY: 300 });
    c.gesture(() => carryLock("/moon"));
    expect(c.locked()).toBe(carrier());
    document.exitPointerLock();
  });

  it("keeps a carried lock parked through an intro that suspends the look, then takes it when the look resumes", () => {
    const c = chrome();
    c.gesture(() => carryLock("/moon"));
    history.pushState(null, "", "/moon");
    const el = c.canvas();
    const look = new Look();
    const b = bindLook(el, look, { controls: new Controls() });
    b.suspend(true);
    document.exitPointerLock();
    c.gesture(() => carryLock("/moon"));
    const parked = bindLook(c.canvas(), new Look({ mode: "orbit" }));
    expect(c.locked()).toBe(null);
    parked.dispose();
    c.gesture(() => carryLock("/moon"));
    expect(c.locked()).toBe(carrier());
    b.suspend(false);
    expect(c.locked()).toBe(el);
    expect(look.locked).toBe(true);
    b.dispose();
  });
});
