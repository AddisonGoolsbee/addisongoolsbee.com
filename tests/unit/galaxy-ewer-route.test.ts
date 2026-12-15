import { describe, expect, it } from "vitest";
import { Mesh, PerspectiveCamera, Raycaster, Vector3, type Object3D } from "three";
import { Look } from "../../src/engine/look";
import { createRig } from "../../src/worlds/galaxy/rig";
import { AXIS, SHELF_LAMP, SHELF_STEP, SHELF_TOP, ground, onHandle } from "../../src/worlds/galaxy/planets/ewer";
import { EWER } from "../../src/worlds/galaxy/layout";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { face, run, setup, stand, tick, wish, type S } from "./galaxy-c-kit";

const C = EWER.center;
const H = 800;
const FOV = 62;
const MIN_PX = 20;
const JUG_TALL = 0.54;
const px = (size: number, d: number) => (size * H) / (2 * Math.tan((FOV * Math.PI) / 360) * d);

function look(s: S, spot: Spot, at?: Vector3) {
  stand(s, "ewer", spot, 0.3);
  if (at) face(s, at);
  run(s, 0.05);
  const cam = new PerspectiveCamera(FOV, 1280 / H, 0.05, 500);
  const view = new Look();
  view.yaw = s.character.yaw;
  createRig(cam, s.character, s.world, view).update(1 / 60, { alpha: 1, fov: FOV, flying: false, sprinting: false, reduced: false, snap: true });
  cam.updateMatrixWorld(true);
  s.runtime.frame(1 / 60, cam.position);
  s.scene.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  s.scene.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && m.visible && m.name !== "ewer-sea") meshes.push(m);
  });
  const ray = new Raycaster();
  const eye = cam.position.clone();
  const feet = s.character.feet;
  const mine = (o: Object3D | null, root: Object3D) => {
    for (; o; o = o.parent) if (o === root) return true;
    return false;
  };
  return {
    eye,
    clear(to: Vector3, target: Object3D) {
      const d = to.clone().sub(eye);
      ray.set(eye, d.clone().normalize());
      ray.far = d.length();
      return !ray.intersectObjects(meshes, false).some((h) => !mine(h.object, target) && h.point.distanceTo(feet) > 2);
    },
    framed(to: Vector3) {
      const p = to.clone().project(cam);
      return p.z < 1 && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95;
    },
  };
}

const jugs = (s: S) => s.runtime.jugs.filter((j) => j.home.distanceTo(C) < EWER.radius + 4).map((j) => j.jug);
const shelfJug = (s: S) => [...jugs(s)].sort((a, b) => a.body.position.distanceTo(SHELF_TOP.at) - b.body.position.distanceTo(SHELF_TOP.at))[0];
const marks = (s: S) => {
  const out: Object3D[] = [];
  s.scene.traverse((o) => {
    if (o.name === "jug-mark") out.push(o);
  });
  return out;
};
const upslope = (p: Vector3, metres: number) => {
  const d = p.clone().sub(C).normalize();
  const axis = new Vector3().crossVectors(d, AXIS).normalize();
  return ground(d.applyAxisAngle(axis, metres / p.distanceTo(C)).normalize());
};

const spine = (p: Vector3) => Math.min(...Array.from({ length: 201 }, (_, i) => onHandle(i / 200).at.distanceTo(p)));

describe("Ewer route", () => {


  it("keeps a walker on the handle: shoving the stick hard sideways while walking down, or standing and strafing into either edge, never slips off", () => {
    for (const push of [-1, 1]) {
      const s = setup();
      const start = s.runtime.checkpoints.find((c) => c.id === "ewer:c0")!.spot;
      stand(s, "ewer", start, 0.3);
      for (const t of [0.04, 0.1, 0.16, 0.22, 0.28]) {
        const goal = onHandle(t).at;
        let ok = false;
        for (let i = 0; i < 60 * 5 && !ok && !s.runtime.dying; i++) {
          ok = s.character.grounded && s.character.feet.distanceTo(goal) < 1;
          tick(s, { ...wish(s, goal), x: push });
        }
        expect(s.runtime.dying, `push ${push}: drowned on the way to ${t}`).toBe(false);
        expect(ok, `push ${push}: reached ${t} on the handle`).toBe(true);
      }
    }
    for (const t of [0.08, 0.16, 0.26])
      for (const push of [-1, 1]) {
        const s = setup();
        const at = onHandle(t);
        stand(s, "ewer", at, 0.3);
        face(s, onHandle(t + 0.1).at);
        run(s, 2.5, { x: push, run: true });
        expect(s.runtime.dying, `strafe ${push} at ${t}`).toBe(false);
        const off = spine(s.character.feet);
        expect(s.character.grounded && off < 1.2, `strafe ${push} at ${t}: still on the handle, ${off.toFixed(2)} m from its spine`).toBe(true);
      }
  });
  it("marks the shelf from the start of the walkway: its two tall gold lamps are in clear sight all along it, then its lit gold lip, then its jug", () => {
    const s = setup();
    run(s, 0.2);
    const jug = shelfJug(s);
    expect(jug.body.position.distanceTo(SHELF_TOP.at)).toBeLessThan(1);
    const [a, b] = SHELF_STEP.map((m) => m.at.clone().addScaledVector(SHELF_TOP.up, 0.05));
    const lip = Array.from({ length: 9 }, (_, i) => a.clone().lerp(b, i / 8));
    const lipWide = a.distanceTo(b);
    const caps = SHELF_STEP.map((m) => m.at.clone().addScaledVector(m.up, SHELF_LAMP.cap));
    const up = SHELF_TOP.up;
    const side = new Vector3().subVectors(b, a).normalize();
    const body = [0.1, 0.25, 0.4].flatMap((h) => [-0.08, 0, 0.08].map((x) => jug.body.position.clone().addScaledVector(up, h).addScaledVector(side, x)));
    for (const t of [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]) {
      const v = look(s, onHandle(t), onHandle(t + 0.15).at);
      const seen = (ps: Vector3[]) => ps.filter((p) => v.framed(p) && v.clear(p, jug.object)).length;
      const d = v.eye.distanceTo(lip[4]);
      const j = v.eye.distanceTo(jug.body.position);
      console.log(`ewer walkway ${t}: shelf lamps ${seen(caps)} of 2, lip ${seen(lip)} of 9 (${d.toFixed(1)} m, ${px(lipWide, d).toFixed(0)} px wide), jug ${seen(body)} of 9 (${j.toFixed(1)} m, ${px(JUG_TALL, j).toFixed(0)} px)`);
      expect(seen(caps), `walkway ${t}: both shelf lamps in clear sight`).toBe(2);
      if (t >= 0.2) expect(seen(lip), `walkway ${t}: most of the lit lip in clear sight`).toBeGreaterThanOrEqual(6);
      if (t >= 0.25) expect(seen(body), `walkway ${t}: most of the jug in clear sight`).toBeGreaterThanOrEqual(6);
      expect(px(lipWide, d)).toBeGreaterThan(MIN_PX * 2);
      expect(px(JUG_TALL, j)).toBeGreaterThan(MIN_PX);
    }
  });
});
