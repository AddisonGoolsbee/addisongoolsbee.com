import { BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { faceted, toon, withOutline } from "../../engine/style";
import type { Ctx, Room, Sense } from "./context";
import { ATRIUM, EYE, HUB, LANDING, MIRROR_DOORS, PASSAGE, PERCH, PERCH_STAIR, SILL, TRIBAR, UPPER, WHITE, WING } from "./layout";
import { reflect } from "./mirror";
import { TONE } from "./shell";

const UP = new Vector3(0, 1, 0);
const SIN = 1 / Math.sqrt(3);
const COS = Math.sqrt(2 / 3);
const BRIDGE = { width: 1.0, depth: 0.25, grow: 1.1 };
const BOOTH = { height: 2.6 };
const ALIGN = { near: 0.3, high: 0.25, angle: (6 * Math.PI) / 180, hold: 0.4 };

export function tribar() {
  const { k, side: L } = TRIBAR;
  const h = TRIBAR.heading.clone();
  const u = h.clone().multiplyScalar(COS).setY(-SIN);
  const slope = u.clone().addScaledVector(UP, k / 2);
  const d1 = EYE / (SIN - k / 2);
  const d0 = d1 + L * Math.sqrt(3);
  const eye = TRIBAR.near.clone().addScaledVector(slope, -d1);
  const near = eye.clone().addScaledVector(u, d1);
  const far = eye.clone().addScaledVector(u, d0);
  const back = h.clone().negate();
  const bx = back.clone().applyAxisAngle(UP, Math.PI / 4);
  const bz = back.clone().applyAxisAngle(UP, -Math.PI / 4);
  const c1 = far.clone().addScaledVector(bx, L);
  const c2 = c1.clone().addScaledVector(UP, L);
  const width = (p: Vector3) => k * p.distanceTo(eye);
  const edge = eye.clone().addScaledVector(h, (PERCH.x1 - eye.x) / h.x).setY(PERCH.y);
  return { eye, u, near, far, c1, c2, bx, bz, width, edge, top: { near: TRIBAR.near.clone(), far: eye.clone().addScaledVector(slope, d0) } };
}

export type Tribar = ReturnType<typeof tribar>;

function beam(t: Tribar, a: Vector3, b: Vector3, c: Vector3, d: Vector3, grow: [boolean, boolean]) {
  const dir = b.clone().sub(a).normalize();
  const ends = [a.clone(), b.clone()];
  if (grow[0]) ends[0].addScaledVector(dir, -t.width(a) / 2);
  if (grow[1]) ends[1].addScaledVector(dir, t.width(b) / 2);
  const pts: Vector3[] = [];
  for (const e of ends) {
    const s = t.width(e) / 2;
    for (const i of [-1, 1]) for (const j of [-1, 1]) pts.push(e.clone().addScaledVector(c, i * s).addScaledVector(d, j * s));
  }
  return pts;
}

export function* buildAtrium(ctx: Ctx): Generator<unknown, Room> {
  const { kit, group, space, synth } = ctx;
  const { y } = WING;
  const top = ATRIUM.ceiling;
  const t = tribar();

  kit.wallX(ATRIUM.z1 - 0.05, ATRIUM.x0, ATRIUM.x1, y, top, 0.2, TONE.inner, [
    { a: PASSAGE.x0, b: PASSAGE.x1, c: y, d: y + WING.door + 0.3 },
  ]);
  kit.wallZ(ATRIUM.x1 + 0.1, ATRIUM.z0, ATRIUM.z1, y, top, 0.2, TONE.inner, [
    { a: reflect(MIRROR_DOORS.west.z1) - 0.2, b: reflect(MIRROR_DOORS.west.z0) + 0.2, c: y, d: WING.ceiling + 0.2 },
    { a: WHITE.door.z0, b: WHITE.door.z1, c: UPPER.y, d: UPPER.y + WHITE.door.h },
  ]);
  kit.floor(SILL.x0, SILL.x1, SILL.z0, SILL.z1, UPPER.y, 0.2, TONE.plank);
  kit.block([0.08, 0.55, SILL.z1 - SILL.z0], [SILL.x0 + 0.04, UPPER.y + 0.275, (SILL.z0 + SILL.z1) / 2], TONE.wood);
  for (const z of [SILL.z0 + 0.15, SILL.z1 - 0.15]) kit.block([SILL.x1 - SILL.x0, 0.12, 0.12], [(SILL.x0 + SILL.x1) / 2, UPPER.y - 0.32, z], TONE.wood, { solid: false });
  const wd = WHITE.door;
  for (const z of [wd.z0 - 0.06, wd.z1 + 0.06]) kit.block([0.08, wd.h + 0.12, 0.12], [ATRIUM.x1 - 0.04, UPPER.y + (wd.h + 0.12) / 2, z], TONE.trim, { solid: false });
  kit.block([0.08, 0.12, wd.z1 - wd.z0 + 0.24], [ATRIUM.x1 - 0.04, UPPER.y + wd.h + 0.06, (wd.z0 + wd.z1) / 2], TONE.trim, { solid: false });
  kit.floor(ATRIUM.x0, ATRIUM.x1 + 0.2, ATRIUM.z0, ATRIUM.z1, top + 0.2, 0.2, TONE.dark);
  kit.floor(ATRIUM.x0, ATRIUM.x1, ATRIUM.z0, ATRIUM.z1, y + 0.02, 0.02, "#30395e");
  for (let i = 0; i < 4; i++) kit.block([3.2 - i * 0.7, 0.03, 3.2 - i * 0.7], [-5.6, y + 0.04 + i * 0.005, -17.4], i % 2 ? "#3fb8a8" : "#c2445e", { solid: false, outline: false });

  kit.floor(PERCH.x0, PERCH.x1, PERCH.z0, PERCH.z1, PERCH.y, 0.3, TONE.plank);
  for (const [px, pz] of [[PERCH.x1 - 0.2, PERCH.z1 + 0.2], [PERCH.x1 - 0.2, PERCH.z0 + 0.3], [PERCH.x0 + 2.4, PERCH.z1 + 0.2]]) kit.block([0.3, PERCH.y - y - 0.3, 0.3], [px, (y + PERCH.y - 0.3) / 2, pz], TONE.wood);
  kit.block([PERCH.x1 - PERCH_STAIR.x1, 0.06, 0.06], [(PERCH.x1 + PERCH_STAIR.x1) / 2, PERCH.y + 1.0, PERCH.z1 + 0.05], TONE.trim);
  const rise = (PERCH.y - y) / PERCH_STAIR.steps;
  const run = (PERCH_STAIR.z0 - PERCH.z1) / PERCH_STAIR.steps;
  kit.stairs([(PERCH_STAIR.x0 + PERCH_STAIR.x1) / 2, y, PERCH_STAIR.z0], [0, 0, -1], PERCH_STAIR.steps, rise, run, PERCH_STAIR.x1 - PERCH_STAIR.x0, TONE.plank);
  yield;

  const landY = t.top.far.y;
  const hz = [reflect(HUB.z0), reflect(MIRROR_DOORS.west.z1) - 0.1];
  const steps = 7;
  const srun = (hz[1] - LANDING.z1) / steps;
  kit.stairs([(HUB.x0 + HUB.x1) / 2, y, hz[1]], [0, 0, -1], steps, (landY - y) / steps, srun, HUB.x1 - HUB.x0, TONE.plank);
  const roof = landY + BOOTH.height;
  const stairTop = reflect(HUB.z0) - 2.4;
  kit.wallZ(HUB.x0, LANDING.z1, stairTop, y, roof, 0.2, TONE.inner);
  kit.wallZ(HUB.x1, LANDING.z1, hz[1], y, WING.ceiling, 0.2, TONE.inner);
  kit.wallX(stairTop + 0.1, HUB.x0 - 0.1, HUB.x1 + 0.1, WING.ceiling, roof, 0.2, TONE.inner);
  kit.floor(LANDING.x0, LANDING.x1, LANDING.z0, LANDING.z1, landY, 0.3, TONE.plank);
  kit.floor(LANDING.x0 - 0.1, LANDING.x1 + 0.1, LANDING.z0 - 0.2, stairTop + 0.1, roof + 0.15, 0.15, TONE.dark);
  kit.block([0.3, landY - y - 0.3, 0.3], [LANDING.x0 + 0.2, (y + landY - 0.3) / 2, LANDING.z0 + 0.2], TONE.wood);
  kit.wallX(LANDING.z0 - 0.1, LANDING.x0 - 0.1, LANDING.x1 + 0.1, y, roof, 0.2, TONE.inner);
  kit.wallZ(HUB.x1 + 0.1, LANDING.z0, LANDING.z1, y, roof, 0.2, TONE.inner);
  kit.wallX(LANDING.z1 + 0.05, LANDING.x0 - 0.1, HUB.x0, landY - 0.3, roof, 0.1, TONE.inner);
  for (const pz of [LANDING.z0, LANDING.z1]) kit.block([0.1, BOOTH.height, 0.1], [LANDING.x0, landY + BOOTH.height / 2, pz], TONE.trim, { solid: false });
  kit.block([0.1, 0.1, LANDING.z1 - LANDING.z0], [LANDING.x0, roof - 0.05, (LANDING.z0 + LANDING.z1) / 2], TONE.trim, { solid: false });
  const glass = new Mesh(new PlaneGeometry(LANDING.z1 - LANDING.z0, BOOTH.height), new MeshBasicMaterial({ color: "#c8f2ff", transparent: true, opacity: 0.12, depthWrite: false, side: DoubleSide }));
  glass.rotation.y = Math.PI / 2;
  glass.position.set(LANDING.x0, landY + BOOTH.height / 2, (LANDING.z0 + LANDING.z1) / 2);
  group.add(glass);
  yield;
  const pane = kit.collider([0.06, BOOTH.height, LANDING.z1 - LANDING.z0], [LANDING.x0, landY + BOOTH.height / 2, (LANDING.z0 + LANDING.z1) / 2]);

  const bars = [
    beam(t, t.far, t.c1, UP, t.bz, [false, true]),
    beam(t, t.c1, t.c2, t.bx, t.bz, [true, true]),
    beam(t, t.c2, t.near, t.bx, UP, [true, false]),
  ];
  for (const pts of bars) kit.shape(new ConvexGeometry(pts), "#8fd4e8", true, 0);
  const wires: number[] = [];
  for (const p of [t.c2, t.c1.clone().lerp(t.far, 0.5), t.c2.clone().lerp(t.near, 0.6)]) wires.push(p.x, p.y, p.z, p.x, top, p.z);
  const wireGeometry = new BufferGeometry();
  wireGeometry.setAttribute("position", new Float32BufferAttribute(wires, 3));
  group.add(new LineSegments(wireGeometry, new LineBasicMaterial({ color: "#e8d4b0" })));

  const zAxis = t.top.near.clone().sub(t.top.far).normalize();
  const across = (p: Vector3) => Math.hypot(p.x - t.top.far.x, p.z - t.top.far.z);
  const length = (t.top.near.distanceTo(t.top.far) * across(t.edge)) / across(t.top.near);
  const xAxis = new Vector3().crossVectors(UP, zAxis).normalize();
  const yAxis = new Vector3().crossVectors(zAxis, xAxis);
  if (yAxis.y < 0) {
    xAxis.negate();
    yAxis.negate();
  }
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(xAxis, yAxis, zAxis));
  const bridge = withOutline(new Mesh(faceted(new BoxGeometry(BRIDGE.width, BRIDGE.depth, 1)), toon("#8fd4e8")));
  bridge.quaternion.copy(q);
  bridge.visible = false;
  group.add(bridge);
  const place = (k: number) => {
    const len = Math.max(0.01, length * k);
    bridge.scale.set(1, 1, len);
    bridge.position.copy(t.top.far).addScaledVector(zAxis, len / 2).addScaledVector(yAxis, -BRIDGE.depth / 2);
  };

  const state = { held: 0, grow: 0, made: false, solid: false, quality: 0 };
  const centre = [t.near, t.c1, t.c2].reduce((a, p) => a.add(p.clone().sub(t.eye).normalize()), new Vector3()).normalize();
  const hum = synth.drone(196, "triangle");
  ctx.own(() => hum.stop());

  return {
    frame(s: Sense) {
      const flat = Math.hypot(s.eye.x - t.eye.x, s.eye.z - t.eye.z);
      const dy = Math.abs(s.eye.y - t.eye.y);
      const angle = Math.acos(Math.min(1, centre.dot(s.gaze)));
      state.quality = flat < ALIGN.near * 3 && dy < ALIGN.high * 2 ? Math.max(0, 1 - angle / (ALIGN.angle * 3)) * (1 - flat / (ALIGN.near * 3)) : 0;
      const aligned = flat < ALIGN.near && dy < ALIGN.high && angle < ALIGN.angle;
      state.held = aligned ? state.held + s.dt : 0;
      if (!state.made && state.held > ALIGN.hold) {
        state.made = true;
        bridge.visible = true;
        glass.visible = false;
        kit.world.remove(pane);
        synth.tone(392, { dur: 0.9, type: "triangle", gain: 0.05, to: 523 });
        synth.noise({ dur: 0.5, freq: 3200, gain: 0.05, q: 3 });
      }
      if (state.made && state.grow < 1) {
        state.grow = ctx.reduced ? 1 : Math.min(1, state.grow + s.dt / BRIDGE.grow);
        place(state.grow);
        if (state.grow === 1 && !state.solid) {
          state.solid = true;
          const c = t.top.far.clone().addScaledVector(zAxis, length / 2).addScaledVector(yAxis, -BRIDGE.depth / 2);
          kit.collider([BRIDGE.width, BRIDGE.depth, length], [c.x, c.y, c.z], q, 0.9);
        }
      }
      hum.set(s.eye.y > PERCH.y && !state.made ? 0.01 * state.quality : 0, 196 + 98 * state.quality);
    },
    status: () => ({ bridge: state.solid ? 1 : 0, tribar: Math.round(state.quality * 100) }),
    probe: {
      tribarEye: () => space.point(t.eye.clone()).toArray(),
      tribarNear: () => space.point(t.near.clone()).toArray(),
      tribarLook: () => space.point(t.eye.clone().addScaledVector(centre, 5)).toArray(),
      bridgeTop: (k: number) => space.point(t.top.far.clone().lerp(t.top.near, k)).toArray(),
      landing: () => space.point(new Vector3((LANDING.x0 + LANDING.x1) / 2, landY, (LANDING.z0 + LANDING.z1) / 2)).toArray(),
    },
  };
}
