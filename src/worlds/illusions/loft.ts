import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Quaternion, ShapeUtils, Vector3 } from "three";
import { box } from "../../engine/physics3d";
import { faceted, hash, toon, withOutline } from "../../engine/style";
import { hull2, jugOutline, lift, split, tilt, viewOf, type View } from "./anamorphic";
import type { Ctx, Room, Sense } from "./context";
import { EYE, IMAGE, LOFT, SPOT, TRAP } from "./layout";
import { TONE } from "./shell";

const ROWS = [-1.0, -0.25, 0.5, 1.0];
const COLS = [[-0.35, 0.4], [0.05], [-0.45, 0.25], [0], []];
const DEPTHS = [0.55, 1.4, 0.8, 1.55, 0.62, 1.2, 0.95, 1.48, 0.7, 1.3, 0.88, 1.1];
const PAD = 0.4;
const ALIGN = { near: 0.28, high: 0.2, angle: (5 * Math.PI) / 180, hold: 0.4, open: 1.7, wait: 3.2 };

export function anamorphView() {
  return viewOf(SPOT.clone().setY(SPOT.y + EYE), IMAGE.toward, IMAGE.distance);
}

const fits = (p: Vector3) => p.x > LOFT.x0 + PAD && p.x < LOFT.x1 - PAD && p.z > LOFT.z0 + PAD && p.z < LOFT.z1 - PAD && p.y > LOFT.y + 0.25 && p.y < LOFT.ceiling - 0.3;
const clearOfSpot = (p: Vector3) => Math.hypot(p.x - SPOT.x, p.z - SPOT.z) > 1.6;

export function placePieces(view: View) {
  const parts = split(jugOutline(IMAGE.height), ROWS, COLS);
  return parts.map((poly, i) => {
    let depth = DEPTHS[i % DEPTHS.length] * view.distance;
    for (let tries = 0; tries < 40; tries++) {
      const n = tilt(view, hash(i, tries, 3), hash(i, tries, 9), 0.85);
      const pts = lift(view, poly, depth, n);
      if (pts.every((p) => fits(p) && clearOfSpot(p))) return { poly, points: pts, normal: n, depth };
      depth *= 0.93;
    }
    throw new Error(`piece ${i} does not fit the loft`);
  });
}

export function* buildLoft(ctx: Ctx): Generator<unknown, Room> {
  const { kit, group, host, space, synth } = ctx;
  const h = TRAP / 2;
  kit.floor(LOFT.x0, LOFT.x1, LOFT.z0, LOFT.z1, LOFT.y, 0.25, TONE.wood, [{ a: SPOT.x - h, b: SPOT.x + h, c: SPOT.z - h, d: SPOT.z + h }]);
  yield;
  kit.wallX(LOFT.z0, LOFT.x0, LOFT.x1, LOFT.y, LOFT.ceiling, 0.25, TONE.inner);
  yield;
  kit.floor(LOFT.x0, LOFT.x1, LOFT.z0, LOFT.z1, LOFT.ceiling, 0.1, "#3b4677");
  yield;
  for (let x = LOFT.x0 + 1.5; x < LOFT.x1; x += 2.6) kit.block([0.22, 0.3, LOFT.z1 - LOFT.z0], [x, LOFT.ceiling - 0.25, (LOFT.z0 + LOFT.z1) / 2], TONE.dark, { solid: false });
  for (const l of [new Vector3(6.3, 14.75, -1.4), new Vector3(-8, 15.05, -9)]) {
    kit.block([0.5, 0.25, 0.5], [l.x, l.y + 0.2, l.z], TONE.dark, { solid: false });
    kit.block([0.3, 0.12, 0.3], [l.x, l.y + 0.02, l.z], "#fff5dc", { solid: false, outline: false });
  }
  kit.block([0.12, 0.12, 10], [LOFT.x1 - 0.25, LOFT.y + 1.1, -6.5], TONE.trim);
  for (let i = 0; i < 9; i++) {
    const z = -2 - i * 1.1;
    kit.block([0.04, 0.32, 0.04], [LOFT.x1 - 0.25, LOFT.y + 1.2, z], TONE.trim, { solid: false });
    kit.block([0.34, 0.4, 0.3], [LOFT.x1 - 0.5, LOFT.y + 0.2, z + 0.3 * hash(i, 2, 2)], "#7d6a52");
  }
  yield;

  const view = anamorphView();
  const pieces = placePieces(view);
  const shade = new MeshBasicMaterial({ color: new Color("#b98a00"), side: DoubleSide });
  const dim = new Color("#8a6a1c");
  const bright = new Color("#ffcf3f");
  const lines: number[] = [];
  for (const p of pieces) {
    const tris = ShapeUtils.triangulateShape(p.poly, []);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(p.points.flatMap((v) => v.toArray())), 3));
    g.setIndex(tris.flat());
    const mesh = new Mesh(g, shade);
    group.add(mesh);
    const thick = p.normal.clone().multiplyScalar(0.025);
    const rim = hull2(p.poly).map((i) => p.points[i]);
    kit.hull([...rim.map((v) => v.clone().add(thick)), ...rim.map((v) => v.clone().sub(thick))]);
    const topmost = p.points.reduce((a, b) => (b.y > a.y ? b : a));
    lines.push(...topmost.toArray(), topmost.x, LOFT.ceiling, topmost.z);
    yield;
  }
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute("position", new Float32BufferAttribute(lines, 3));
  group.add(new LineSegments(lineGeometry, new LineBasicMaterial({ color: "#e8d4b0" })));

  const hinge = new Vector3(SPOT.x - h, LOFT.y - 0.06, SPOT.z);
  const panel = withOutline(new Mesh(faceted(new BoxGeometry(TRAP - 0.02, 0.1, TRAP - 0.02)), toon("#d9b27a")));
  group.add(panel);
  const trapBody = host.world.add({ shape: box(TRAP - 0.02, 0.1, TRAP - 0.02), kind: "kinematic", position: space.point(hinge.clone().add(new Vector3(h, 0, 0))), friction: 0.8 });
  host.world.keepAwake(trapBody);
  ctx.own(() => host.world.remove(trapBody));

  const state = { held: 0, angle: 0, speed: 0, open: 0, aligned: false, fired: 0, quality: 0 };
  const local = new Vector3();
  const q = new Quaternion();
  const Z = new Vector3(0, 0, 1);
  const pose = (angle: number) => {
    q.setFromAxisAngle(Z, -angle);
    local.set(h, 0, 0).applyQuaternion(q).add(hinge);
    return local;
  };
  ctx.own(
    host.world.onStep((dt) => {
      if (state.open > 0) {
        state.speed = Math.min(7, state.speed + dt * 18);
        state.angle = Math.min(ALIGN.open, state.angle + state.speed * dt);
        state.open -= dt;
      } else if (state.angle > 0) state.angle = Math.max(0, state.angle - dt * 0.9);
      const at = pose(state.angle);
      trapBody.drive(space.point(at), space.turn(q), dt);
    }),
  );
  const hum = synth.drone(110, "triangle", 0.3);
  ctx.own(() => hum.stop());

  const spotEye = view.eye;
  return {
    frame(s: Sense) {
      const near = Math.hypot(s.eye.x - spotEye.x, s.eye.z - spotEye.z);
      const high = Math.abs(s.eye.y - spotEye.y);
      const angle = s.gaze.angleTo(view.forward);
      state.quality = Math.max(0, 1 - Math.max(near / 0.6, angle / (ALIGN.angle * 3), high / 0.5));
      state.aligned = near < ALIGN.near && high < ALIGN.high && angle < ALIGN.angle;
      state.held = state.aligned && state.open <= 0 && state.angle === 0 ? state.held + s.dt : 0;
      if (state.held > ALIGN.hold) {
        state.open = ALIGN.wait;
        state.speed = 0;
        state.fired++;
        synth.tone(392, { dur: 1.2, gain: 0.06, type: "triangle" });
        synth.tone(587, { dur: 1.4, gain: 0.05, at: 0.08, type: "triangle" });
        synth.noise({ dur: 0.25, freq: 300, gain: 0.08, at: 0.05 });
      }
      shade.color.copy(dim).lerp(bright, state.quality * state.quality);
      hum.set(Math.abs(s.eye.y - LOFT.y - EYE) < 2 && s.eye.z > LOFT.z0 ? 0.012 * state.quality : 0, 110 + state.quality * 110);
      panel.position.copy(pose(state.angle));
      panel.quaternion.copy(q);
    },
    status: () => ({ align: Math.round(state.quality * 100), trap: state.fired, trapOpen: state.angle > 0.3 ? 1 : 0 }),
    probe: {
      spot: () => space.point(spotEye.clone()).toArray(),
      aimPoint: () => space.point(spotEye.clone().addScaledVector(view.forward, 6)).toArray(),
      feet: () => space.point(SPOT.clone()).toArray(),
    },
  };
}
