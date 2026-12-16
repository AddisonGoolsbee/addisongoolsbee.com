// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Mesh, PerspectiveCamera, Raycaster, Vector3, type Material } from "three";
import { Look } from "../../src/engine/look";
import { GHOST, createAvatar } from "../../src/worlds/galaxy/avatar";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRig } from "../../src/worlds/galaxy/rig";
import { TOWER } from "../../src/worlds/galaxy/planets/tick";
import { setup, stand } from "./galaxy-c-kit";

function scene(reduced = false) {
  const s = setup();
  stand(s, "tick", TOWER.frame.spot(1.1, 1.4), 0.6);
  const kit = createKit();
  const avatar = createAvatar(kit, s.character, s.moves, reduced);
  const camera = new PerspectiveCamera(62, 1.6, 0.05, 50);
  const look = new Look();
  look.pitchRange = [-1.2, 1.0];
  const rig = createRig(camera, s.character, s.world, look);
  const centre = new Vector3();
  const ahead = (d: number) => s.character.feet.clone().addScaledVector(s.character.heading(), d);
  const frame = (pitch: number, target: Vector3 | null, o: { shoulder?: boolean; dt?: number } = {}) => {
    look.set(0, pitch);
    rig.update(o.dt ?? 1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced, snap: true, shoulder: o.shoulder });
    avatar.update(o.dt ?? 1 / 60, 1);
    avatar.fade(o.dt ?? 1 / 60, camera.position, [centre.copy(camera.position).addScaledVector(camera.getWorldDirection(new Vector3()), 50), target], false);
    return avatar.opacity;
  };
  const hold = (seconds: number, pitch: number, target: Vector3 | null, o: { shoulder?: boolean } = {}) => {
    let v = 1;
    for (let i = 0; i < Math.round(seconds * 60); i++) v = frame(pitch, target, o);
    return v;
  };
  return { s, kit, avatar, camera, ahead, frame, hold };
}

const materials = (root: Mesh | { traverse: Mesh["traverse"] }) => {
  const out: Material[] = [];
  root.traverse((o) => {
    const m = (o as Mesh).material;
    if (m && !Array.isArray(m)) out.push(m);
  });
  return out;
};

describe("the gnome turns see-through over what you aim at", () => {
  it("stays solid looking level with nothing behind him", () => {
    const g = scene();
    expect(g.hold(0.5, 0, null)).toBe(1);
    expect(materials(g.avatar.root).every((m) => m.opacity === 1 || m.transparent)).toBe(true);
  });

  it("fades over about 0.15 s while he covers the screen centre, looking down at a pickup at his feet, and comes back once he doesn't", () => {
    const g = scene();
    g.hold(0.3, 0, null);
    expect(g.frame(-1.0, null, { dt: GHOST.ease / 2 })).toBeGreaterThan(GHOST.opacity + 0.05);
    expect(g.avatar.opacity).toBeLessThan(1);
    expect(g.frame(-1.0, null, { dt: GHOST.ease / 2 + 0.001 })).toBeCloseTo(GHOST.opacity, 5);
    expect(materials(g.avatar.root).every((m) => m.transparent)).toBe(true);
    expect(g.hold(GHOST.ease + 0.05, 0, null)).toBe(1);
  });

  it("fades while he covers the target under the crosshair even with the centre clear", () => {
    const g = scene();
    const behind = g.ahead(1.0);
    expect(g.hold(0.5, 0, null)).toBe(1);
    expect(g.hold(0.3, 0, behind)).toBeCloseTo(GHOST.opacity, 5);
    expect(g.hold(0.3, 0, g.ahead(1.0).addScaledVector(g.s.character.up, 3))).toBe(1);
  });

  it("works with the over the shoulder camera while holding", () => {
    const g = scene();
    expect(g.hold(0.5, 0, null, { shoulder: true })).toBe(1);
    const body = g.s.character.feet.clone().addScaledVector(g.s.character.up, 0.62);
    const past = body.clone().sub(g.camera.position).multiplyScalar(1.6).add(g.camera.position);
    expect(g.hold(0.3, 0, past, { shoulder: true })).toBeCloseTo(GHOST.opacity, 5);
  });

  it("eases back from the putt line's deeper fade instead of popping when the line goes", () => {
    const { avatar, camera, ahead } = scene();
    const step = (force: boolean) => {
      avatar.update(1 / 60, 1);
      avatar.fade(1 / 60, camera.position, [ahead(30)], force);
      return avatar.opacity;
    };
    for (let i = 0; i < 60; i++) step(true);
    expect(avatar.opacity).toBeCloseTo(GHOST.line, 2);
    const steps = [avatar.opacity];
    for (let i = 0; i < 60; i++) steps.push(step(false));
    const jumps = steps.slice(1).map((x, i) => x - steps[i]);
    expect(steps[60]).toBeCloseTo(1, 2);
    expect(jumps[0], "the first frame after the line goes").toBeLessThan(0.08);
    expect(Math.max(...jumps), "no frame steps faster than the 0.15 s ease").toBeLessThan(0.16);
  });

  it("snaps under reduced motion", () => {
    const g = scene(true);
    g.hold(0.2, 0, null);
    expect(g.frame(-1.0, null)).toBeCloseTo(GHOST.opacity, 5);
    expect(g.frame(0, null)).toBe(1);
  });

  it("fades only his own materials, never the world's shared ones, and the aim passes through him", () => {
    const g = scene();
    const shared = [g.kit.lit, g.kit.glow("gold")];
    g.hold(0.3, -1.0, null);
    for (const m of shared) {
      expect(m.opacity).toBe(1);
      expect(m.transparent).toBe(false);
    }
    expect(materials(g.avatar.root).some((m) => shared.includes(m))).toBe(false);
    const body = g.s.character.feet.clone().addScaledVector(g.s.character.up, 0.62);
    const ray = new Raycaster(g.camera.position.clone(), body.clone().sub(g.camera.position).normalize());
    expect(ray.intersectObject(g.avatar.root, true)).toEqual([]);
  });
});
