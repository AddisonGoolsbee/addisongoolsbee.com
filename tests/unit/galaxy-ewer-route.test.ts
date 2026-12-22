// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Raycaster, Vector3, type Object3D } from "three";
import { Look } from "../../src/engine/look";
import { REACH } from "../../src/engine/reach";
import { createRig } from "../../src/worlds/galaxy/rig";
import { AXIS, COLUMN, RISE, SHELF_LAMP, SHELF_STEP, SHELF_TOP, SLOSH, around, ground, onHandle, sloshAt } from "../../src/worlds/galaxy/planets/ewer";
import { EWER } from "../../src/worlds/galaxy/layout";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { face, run, setup, stand, tick, wish, type S } from "./galaxy-c-kit";

const C = EWER.center;
const H = 800;
const FOV = 62;
const MIN_PX = 20;
const ARRIVAL_PITCH = (-20 * Math.PI) / 180;
const JUG_TALL = 0.54;
const px = (size: number, d: number) => (size * H) / (2 * Math.tan((FOV * Math.PI) / 360) * d);

function look(s: S, spot: Spot, at?: Vector3, pitch = 0) {
  stand(s, "ewer", spot, 0.3);
  if (at) face(s, at);
  run(s, 0.05);
  const cam = new PerspectiveCamera(FOV, 1280 / H, 0.05, 500);
  const view = new Look();
  view.yaw = s.character.yaw;
  view.pitch = pitch;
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
const named = (s: S, name: string) => {
  const out: Object3D[] = [];
  s.scene.traverse((o) => {
    if (o.name === name) out.push(o);
  });
  return out;
};
const beside = (p: Vector3, metres: number) => {
  const d = p.clone().sub(C).normalize();
  return ground(d.applyAxisAngle(AXIS, metres / p.clone().sub(C).projectOnPlane(AXIS).length()).normalize());
};

const floodAt = (p: Vector3) => {
  let low = Infinity;
  for (let i = 0; i < 240; i++) {
    const w = sloshAt((i / 240) * SLOSH.period, false);
    low = Math.min(low, p.distanceTo(w.center) - (w.radius - SLOSH.sunk));
  }
  return low;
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
  it("shows what stands under each ring column: from the arrival and every lid or handle checkpoint a lit jug mark rides each column in clear sight, and near the column the jug itself is", () => {
    const s = setup();
    run(s, 0.2);
    const all = jugs(s);
    expect(all.length).toBe(2);
    const respawns: [string, Spot][] = [["arrival", s.runtime.spotOf("ewer")], ...s.runtime.checkpoints.filter((c) => c.planet === "ewer" && c.spot.at.distanceTo(C) < EWER.radius + 4).map((c): [string, Spot] => [c.id, c.spot])];
    for (const [name, spot] of respawns) {
      for (const [k, jug] of all.entries()) {
        const mark = marks(s).find((m) => m.userData.body === jug.body);
        expect(mark, `a mark rides the column over jug ${k}`).toBeDefined();
        const v = look(s, spot, undefined, ARRIVAL_PITCH);
        const at = mark!.getWorldPosition(new Vector3());
        const d = v.eye.distanceTo(at);
        const size = px(mark!.userData.size, d);
        console.log(`ewer ${name}: mark over jug ${k} ${d.toFixed(1)} m away, ${size.toFixed(0)} px tall, ${v.clear(at, mark!) ? "clear" : "blocked"}`);
        expect(v.clear(at, mark!), `${name}: mark over jug ${k} in clear sight`).toBe(true);
        expect(size, `${name}: mark over jug ${k} size`).toBeGreaterThan(MIN_PX);
      }
    }
    const sea = all.find((j) => j !== shelfJug(s))!;
    const near: Spot[] = [beside(sea.body.position, 3), onHandle(0.28)];
    for (const [k, jug] of [sea, shelfJug(s)].entries()) {
      const dry = (t: number) => {
        const w = sloshAt(t, false);
        return near[k].at.distanceTo(w.center) > w.radius - SLOSH.sunk + 0.3;
      };
      while (![0, 0.5, 1, 1.5, 2].every((dt) => dry(s.runtime.t + dt))) tick(s);
      const top = jug.body.position.clone().addScaledVector(jug.body.position.clone().sub(C).normalize(), 0.25);
      const v = look(s, near[k], top);
      top.copy(jug.body.position).addScaledVector(jug.body.position.clone().sub(C).normalize(), 0.25);
      expect(s.character.feet.distanceTo(near[k].at), "standing beside the jug").toBeLessThan(1);
      const d = v.eye.distanceTo(top);
      console.log(`ewer near ${k ? "shelf" : "sea"} jug: ${d.toFixed(1)} m, ${px(JUG_TALL, d).toFixed(0)} px, ${v.clear(top, jug.object) ? "clear" : "blocked"}`);
      expect(v.clear(top, jug.object), `near ${k ? "shelf" : "sea"} jug: in clear sight`).toBe(true);
      expect(px(JUG_TALL, d)).toBeGreaterThan(MIN_PX);
    }
  });
  it("runs a falling line of seafoam marks down every jug's ring column onto the jug, and a seafoam glow round the jug", () => {
    const s = setup();
    const all = jugs(s);
    for (const at of [0.2, 1.7, 4.1]) {
      run(s, at - s.runtime.t);
      s.runtime.frame(1 / 60, new Vector3());
      s.scene.updateMatrixWorld(true);
      for (const [k, jug] of all.entries()) {
        const col = named(s, "jug-column").find((o) => o.userData.body === jug.body) as InstancedMesh;
        const glow = named(s, "jug-glow").find((o) => o.userData.body === jug.body)!;
        expect(col.visible && glow.visible, `jug ${k} column and glow show`).toBe(true);
        expect(glow.position.distanceTo(jug.body.position)).toBeLessThan(1e-6);
        const up = s.world.gravityAt(jug.body.position).negate().normalize();
        const m = new Matrix4();
        const p = new Vector3();
        const heights: number[] = [];
        for (let i = 0; i < col.count; i++) {
          col.getMatrixAt(i, m);
          p.setFromMatrixPosition(m).sub(jug.body.position);
          const along = p.dot(up);
          expect(p.addScaledVector(up, -along).length(), `jug ${k} mark ${i} on the column`).toBeLessThan(1e-4);
          heights.push(along);
        }
        heights.sort((a, b) => a - b);
        const gaps = heights.slice(1).map((h, i) => h - heights[i]);
        console.log(`ewer jug ${k} column at ${at} s: ${col.count} marks from ${heights[0].toFixed(1)} to ${heights[heights.length - 1].toFixed(1)} m, widest gap ${Math.max(...gaps).toFixed(2)} m`);
        expect(col.count).toBe(COLUMN.marks);
        expect(heights[0]).toBeGreaterThanOrEqual(COLUMN.from - 1e-6);
        expect(heights[0]).toBeLessThan(COLUMN.from + (RISE - COLUMN.from) / COLUMN.marks + 1e-6);
        expect(heights[heights.length - 1]).toBeLessThanOrEqual(RISE + 1e-6);
        expect(Math.max(...gaps)).toBeLessThan(((RISE - COLUMN.from) / COLUMN.marks) * 1.01);
      }
    }
  });
  it("warns a jumper off the rim from take off: ripples show where they will meet the sea and around their own feet for the whole fall, at least 1 s before it takes them", () => {
    let falls = 0;
    let tries = 0;
    for (const az of [0, 30, 120, 160, 225, 290, 320])
      for (const sprint of [false, true])
        for (const delay of [0, 2.5, 5, 7.5]) {
          tries++;
          const name = `az ${az}${sprint ? " sprinting" : ""} after ${delay} s`;
          const s = setup();
          run(s, delay);
          stand(s, "ewer", ground(around(16, az)), 0.2);
          const goal = ground(around(50, az)).at;
          face(s, goal);
          const warn = named(s, "ewer-tide-warn")[0];
          const aloft = named(s, "ewer-tide-feet")[0];
          let off = -1;
          let warned = -1;
          let died = -1;
          let bare = 0;
          const ripple = new Vector3();
          for (let i = 0; i < 60 * 8 && died < 0; i++) {
            tick(s, { ...wish(s, goal), run: sprint, jump: i > 5 && i < 20 });
            s.runtime.frame(1 / 60, s.character.feet);
            if (off < 0 && !s.character.grounded) off = s.runtime.t;
            if (warned < 0 && warn.visible) warned = s.runtime.t;
            if (warn.visible) ripple.copy(warn.position);
            if (warn.visible && !s.character.grounded && !(aloft.visible && aloft.position.distanceTo(s.character.feet) < 0.3)) bare++;
            if (s.runtime.dying) died = s.runtime.t;
          }
          expect(died, `${name}: the sea takes the jumper`).toBeGreaterThan(0);
          expect(bare, `${name}: frames in the air warned without ripples at the feet`).toBe(0);
          expect(warned, `${name}: ripples show`).toBeGreaterThan(0);
          expect(died - warned, `${name}: warned in time`).toBeGreaterThanOrEqual(1);
          expect(ripple.distanceTo(s.character.feet), `${name}: ripples where the sea takes them`).toBeLessThan(2.5);
          if (died - off < 2.5) {
            falls++;
            expect(warned - off, `${name}: ripples from take off`).toBeLessThan(0.25);
          }
        }
    console.log(`ewer rim jumps: ${falls} of ${tries} fall straight into the sea, every one warned from take off`);
    expect(falls).toBeGreaterThan(tries / 3);
  });
  it("warns a jumper off the side of the walkway who keeps steering: every straight fall into the sea shows ripples from take off, at least 1 s before it takes them", () => {
    let falls = 0;
    for (const side of [-1, 1])
      for (let delay = 0; delay < 10; delay += 0.5) {
        const name = `side ${side} after ${delay} s`;
        const s = setup();
        run(s, delay);
        stand(s, "ewer", onHandle(0.12), 0.2);
        face(s, onHandle(0.25).at);
        run(s, 0.1);
        const up = s.character.up.clone();
        const fwd = onHandle(0.25).at.clone().sub(s.character.feet).projectOnPlane(up).normalize();
        const goal = s.character.feet.clone().addScaledVector(new Vector3().crossVectors(up, fwd), 8 * side);
        const warn = named(s, "ewer-tide-warn")[0];
        let off = -1;
        let land = -1;
        let warned = -1;
        let died = -1;
        for (let i = 0; i < 60 * 6 && died < 0; i++) {
          tick(s, { ...wish(s, goal), jump: i > 3 && i < 20 });
          s.runtime.frame(1 / 60, s.character.feet);
          const air = !s.character.grounded;
          if (off < 0 && air) off = s.runtime.t;
          if (land < 0 && off > 0 && !air) land = s.runtime.t;
          if (warned < 0 && air && warn.visible) warned = s.runtime.t;
          if (s.runtime.dying) died = s.runtime.t;
        }
        if (died < 0 || (land > 0 && died - land >= 1)) continue;
        falls++;
        expect(warned, `${name}: ripples show in the air`).toBeGreaterThan(0);
        expect(warned - off, `${name}: ripples from take off`).toBeLessThan(0.3);
        expect(died - warned, `${name}: warned in time`).toBeGreaterThanOrEqual(1);
      }
    console.log(`ewer walkway side jumps: ${falls} of 40 fall straight into the sea, every one warned from take off`);
    expect(falls).toBeGreaterThan(10);
  });
  it("keeps a walker on the lid: walking straight off its edge anywhere but the handle and spout gaps runs into the lid rail, not the sea", () => {
    let tried = 0;
    for (let az = 0; az < 360; az += 15) {
      if (Math.abs(((az - 255 + 540) % 360) - 180) < 30 || Math.abs(((az - 75 + 540) % 360) - 180) < 25) continue;
      const s = setup();
      stand(s, "ewer", ground(around(10, az)), 0.3);
      const goal = ground(around(45, az)).at;
      run(s, 0);
      for (let i = 0; i < 60 * 4 && !s.runtime.dying; i++) tick(s, { ...wish(s, goal), run: true });
      const polar = (Math.acos(s.character.feet.clone().sub(C).normalize().dot(AXIS)) * 180) / Math.PI;
      tried++;
      expect(s.runtime.dying, `walking off the lid at ${az} deg`).toBe(false);
      expect(polar, `still on the lid at ${az} deg`).toBeLessThan(23);
    }
    expect(tried).toBeGreaterThan(15);
  });
  it("paints every patch of the jug and handle the sea ever reaches as wet ground with a foam line at high water, and the sea never reaches a patch painted dry", () => {
    const s = setup();
    s.scene.updateMatrixWorld(true);
    const meshes: Mesh[] = [];
    s.scene.traverse((o) => {
      if (o.name === "ewer-body" || o.name === "ewer-handle") meshes.push(o as Mesh);
    });
    expect(meshes.length).toBe(2);
    const ray = new Raycaster();
    let samples = 0;
    let floods = 0;
    let dryButFloods = 0;
    let wetButDry = 0;
    for (let polar = 0; polar <= 180; polar += 2)
      for (let az = 0; az < 360; az += 6) {
        const d = around(polar, az);
        ray.set(C.clone().addScaledVector(d, 25), d.clone().negate());
        const hit = ray.intersectObjects(meshes, false)[0];
        if (!hit) continue;
        const painted = ((hit.object as Mesh).geometry.userData.tide as Uint8Array)[hit.faceIndex!];
        const margin = floodAt(hit.point);
        samples++;
        if (margin < 0) floods++;
        if (!painted && margin < 0) dryButFloods++;
        if (painted && margin > 1) wetButDry++;
      }
    console.log(`ewer tide paint: ${samples} surface samples, ${floods} the sea reaches, ${dryButFloods} of those painted dry, ${wetButDry} painted wet over 1 m clear of the sea`);
    expect(samples).toBeGreaterThan(1500);
    expect(floods).toBeGreaterThan(300);
    expect(dryButFloods).toBe(0);
    expect(wetButDry).toBe(0);
  });

  it("warns a walker standing still on the wet ground beside the handle's foot at least 2.5 s before the sea reaches them, with ripples at their feet", () => {
    const spot = ground(around(82, 245));
    expect(floodAt(spot.at), "the spot the round 16 tester stood on floods").toBeLessThan(0);
    for (const reduced of [false, true]) {
      const period = reduced ? SLOSH.calm : SLOSH.period;
      const under = (t: number) => {
        const w = sloshAt(t, reduced);
        return spot.at.distanceTo(w.center) < w.radius - SLOSH.sunk;
      };
      let start = 0;
      while (!(under(start) && !under(start + 0.05))) start += 0.05;
      for (const lag of [0.3, 1.5]) {
        const s = setup(reduced);
        run(s, start + lag);
        stand(s, "ewer", spot, 0.05);
        let warned = -1;
        let rings = false;
        let died = -1;
        for (let i = 0; i < period * 60 && died < 0; i++) {
          tick(s);
          s.runtime.frame(1 / 60, s.character.feet);
          const left = Number(s.runtime.status().ewerTide);
          if (warned < 0 && left > 0) {
            warned = s.runtime.t;
            s.scene.traverse((o) => {
              if (o.name === "ewer-tide-warn") rings = o.visible;
            });
          }
          if (s.runtime.dying) died = s.runtime.t;
        }
        console.log(`ewer tide ${reduced ? "reduced" : "full"} motion, stood ${lag} s into the ebb: warned ${(died - warned).toFixed(1)} s before the sea came`);
        expect(died, "the sea does come back").toBeGreaterThan(0);
        expect(warned).toBeGreaterThan(0);
        expect(rings, "ripples show at the feet").toBe(true);
        expect(died - warned).toBeGreaterThanOrEqual(2.5);
      }
    }
  });
  it("walks the intended route from the arrival to the shelf jug in a few seconds and a handful of steps, whenever you arrive in the slosh", () => {
    for (const delay of [0, 2.5, 5, 7.5]) {
      const s = setup();
      run(s, delay);
      stand(s, "ewer", s.runtime.spotOf("ewer"), 0.2);
      const jug = shelfJug(s);
      const steps: [string, Vector3][] = [["lid rail gap", s.runtime.checkpoints.find((c) => c.id === "ewer:c0")!.spot.at], ...[0.04, 0.12, 0.2, 0.28].map((t): [string, Vector3] => [`walkway ${t}`, onHandle(t).at])];
      const t0 = s.runtime.t;
      let metres = 0;
      let last = s.character.feet;
      for (const [name, at] of steps) {
        let ok = false;
        for (let i = 0; i < 60 * 6 && !ok; i++) {
          ok = s.character.grounded && s.character.feet.distanceTo(at) < 0.8;
          tick(s, wish(s, at));
          metres += s.character.feet.distanceTo(last);
          last = s.character.feet;
        }
        expect(ok, `${name} after ${delay} s`).toBe(true);
      }
      const eye = new Vector3();
      const reach = () => s.character.eye(1, eye).distanceTo(jug.body.position) - jug.body.radius <= REACH;
      for (let i = 0; i < 60 * 4 && !reach(); i++) {
        tick(s, wish(s, jug.body.position));
        metres += s.character.feet.distanceTo(last);
        last = s.character.feet;
      }
      const seconds = s.runtime.t - t0;
      console.log(`ewer route after ${delay} s: arrival to within reach of the shelf jug in ${seconds.toFixed(1)} s, ${metres.toFixed(1)} m walked, ${steps.length + 1} steps, deaths ${s.runtime.dying ? 1 : 0}`);
      expect(reach()).toBe(true);
      expect(s.runtime.dying).toBe(false);
      expect(seconds).toBeLessThan(10);
    }
  });
});
