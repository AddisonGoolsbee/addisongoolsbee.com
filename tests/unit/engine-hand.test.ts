import { describe, expect, it, vi } from "vitest";
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from "three";
import { HAND, createHand } from "../../src/engine/hand";

const crate = (size = 2) => new Mesh(new BoxGeometry(size, size, size), new MeshBasicMaterial());

describe("hand", () => {
  it("carries a thing at arm's length in front of the camera, sized to fit, and disposes what it puts down", () => {
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const hand = createHand(scene, camera);
    expect(camera.parent).toBe(scene);
    const a = crate(3);
    hand.hold(a);
    hand.update(1);
    expect(a.getWorldScale(new Vector3()).x * 3).toBeCloseTo(HAND.size, 5);
    const at = a.getWorldPosition(new Vector3());
    expect(at.z).toBeCloseTo(-HAND.reach, 5);
    expect(at.x).toBeGreaterThan(0);
    expect(at.y).toBeLessThan(0);
    const gone = vi.spyOn(a.geometry, "dispose");
    hand.hold(null);
    expect(gone).toHaveBeenCalled();
    expect(a.parent?.parent).toBeFalsy();
    hand.dispose();
    expect(camera.children).toHaveLength(0);
  });

  it("lifts a find into view, hides what it carries meanwhile, then puts the find away", () => {
    const hand = createHand(new Scene(), new PerspectiveCamera());
    const held = crate();
    const found = crate();
    hand.hold(held);
    hand.lift(found);
    hand.update(HAND.raise);
    expect(held.parent!.visible).toBe(false);
    expect(found.getWorldPosition(new Vector3()).x).toBeCloseTo(0, 5);
    for (let t = 0; t < HAND.show + HAND.raise * 2; t += 0.05) hand.update(0.05);
    expect(found.parent?.parent).toBeFalsy();
    expect(held.parent!.visible).toBe(true);
    hand.dispose();
  });
});
