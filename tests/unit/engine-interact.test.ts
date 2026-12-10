import { afterEach, describe, expect, it } from "vitest";
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera } from "three";
import { createInteract, keyFor } from "../../src/engine/interact";
import { Look } from "../../src/engine/look";

function scene(reach?: number, intercept?: Parameters<typeof createInteract>[0]["intercept"]) {
  const root = document.createElement("div");
  const surface = document.createElement("canvas");
  root.append(surface);
  document.body.append(root);
  const camera = new PerspectiveCamera(70, 1, 0.05, 100);
  camera.updateMatrixWorld();
  const look = new Look({});
  look.locked = true;
  const crate = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  crate.position.set(0, 0, -3);
  crate.updateMatrixWorld();
  const acted: string[] = [];
  const interact = createInteract({ root, surface, camera, look, reach, intercept });
  const off = interact.register({ id: "crate", label: "Crate", verb: "Pick up", object: crate, act: () => acted.push("crate") });
  return { root, interact, off, acted, look };
}

const press = (code: string) => window.dispatchEvent(new KeyboardEvent("keydown", { code }));

afterEach(() => document.body.replaceChildren());

describe("interact", () => {
  it("names the right key for each input", () => {
    expect([keyFor("mouse"), keyFor("touch")]).toEqual(["Click", "Tap"]);
  });

  it("hovers the object under the crosshair while locked, labels it and acts on E", () => {
    const { root, interact, acted } = scene();
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
    expect(root.querySelector<HTMLElement>("[data-testid=interact]")!.dataset.hover).toBe("crate");
    expect(root.querySelector("[data-testid=interact-label]")!.textContent).toContain("Pick up crate");
    expect(root.querySelector<HTMLElement>("[data-testid=crosshair]")!.style.opacity).toBe("1");
    press("KeyE");
    expect(acted).toEqual(["crate"]);
  });

  it("aims with the cursor and hides the crosshair when the mouse is free", () => {
    const { root, interact, look } = scene();
    look.locked = false;
    interact.update();
    expect(interact.hovered).toBeNull();
    look.pointer(0.5, 0.5);
    interact.update();
    expect(interact.hovered?.id).toBe("crate");
    look.pointer(0.05, 0.05);
    interact.update();
    expect(interact.hovered).toBeNull();
    expect(root.querySelector<HTMLElement>("[data-testid=crosshair]")!.style.opacity).toBe("0");
  });

  it("ignores objects beyond reach and lets an intercept take the input", () => {
    const far = scene(2);
    far.interact.update();
    expect(far.interact.hovered).toBeNull();
    far.interact.dispose();
    const sources: string[] = [];
    const held = scene(undefined, (s) => (sources.push(s), true));
    held.interact.update();
    press("KeyE");
    expect(sources).toEqual(["key"]);
    expect(held.acted).toEqual([]);
  });

  it("offers a focusable button per target and removes everything on dispose", () => {
    const { root, interact, off, acted } = scene();
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "Pick up crate")!;
    button.click();
    expect(acted).toEqual(["crate"]);
    off();
    expect(document.body.textContent).not.toContain("Pick up crate");
    interact.dispose();
    expect(root.querySelector("[data-testid=interact]")).toBeNull();
  });
});
