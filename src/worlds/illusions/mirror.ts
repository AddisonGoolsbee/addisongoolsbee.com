import { CapsuleGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector3 } from "three";
import { faceted, toon, withOutline } from "../../engine/style";
import type { Ctx, Room, Sense } from "./context";
import type { Kit, V3 } from "./kit";
import { EYE, HUB, MIRROR, MIRROR_DOORS, WING } from "./layout";
import { TONE } from "./shell";

const PLANE = MIRROR.z0;
const WALL = "#3d4f7a";
const FLOOR = "#2b3a5c";
const STRIP_END = 6.7;

export const reflect = (z: number) => 2 * PLANE - z;

export const MIRROR_LAMPS = [
  { at: new Vector3(3.4, WING.ceiling - 0.6, -11.2), tint: "#fff5dc", power: 0.75, radius: 7 },
  { at: new Vector3(-1.2, WING.ceiling - 0.6, -9.5), tint: "#a8f0dd", power: 0.4, radius: 4.5 },
].flatMap((l) => [l, { ...l, at: new Vector3(l.at.x, l.at.y, reflect(l.at.z)) }]);

function* half(kit: Kit, twin: boolean) {
  const z = (v: number) => (twin ? reflect(v) : v);
  const span = (a: number, b: number): [number, number] => (twin ? [reflect(b), reflect(a)] : [a, b]);
  const block = (size: V3, at: V3, tint: string | null, solid = true) => kit.block(size, [at[0], at[1], z(at[2])], tint, { solid });
  const { y, ceiling, door } = WING;
  const { x0, x1, z1 } = MIRROR;
  const [a0, a1] = span(PLANE, z1);
  kit.floor(x0, x1, a0, a1, y + 0.02, 0.02, FLOOR);
  kit.floor(x0 - 0.1, x1 + 0.1, a0, a1, ceiling + 0.2, 0.2, TONE.dark);
  kit.wallZ(x1, a0, a1, y, ceiling, 0.2, WALL);
  const [w0, w1] = span(MIRROR_DOORS.west.z0, MIRROR_DOORS.west.z1);
  kit.wallZ(x0, a0, a1, y, ceiling, 0.2, WALL, [{ a: w0, b: w1, c: y, d: y + door }]);
  kit.wallX(z(z1), x0, x1, y, ceiling, 0.2, WALL, [{ a: MIRROR_DOORS.south.x0, b: MIRROR_DOORS.south.x1, c: y, d: y + door }]);
  for (const [px, pz] of [[MIRROR_DOORS.south.x0, z1], [MIRROR_DOORS.south.x1, z1]]) block([0.08, door + 0.08, 0.26], [px, y + door / 2, pz], TONE.trim, false);
  block([MIRROR_DOORS.south.x1 - MIRROR_DOORS.south.x0 + 0.16, 0.08, 0.26], [(MIRROR_DOORS.south.x0 + MIRROR_DOORS.south.x1) / 2, y + door + 0.04, z1], TONE.trim, false);
  yield;

  const strip = MIRROR_DOORS.strip;
  const [s0, s1] = span(z1, strip);
  const end = twin ? STRIP_END : 5.6;
  kit.wallZ(1.0, s0, s1, y, ceiling, 0.2, TONE.inner);
  kit.floor(1.0, end, s0, s1, ceiling + 0.2, 0.2, TONE.dark);
  kit.floor(1.0, end, s0, s1, y + 0.02, 0.02, FLOOR);
  if (twin) kit.wallX(reflect(MIRROR_DOORS.strip + 0.15), 1.0, end, y, ceiling, 0.2, TONE.inner);
  else kit.wallZ(end, s0, s1, y, ceiling, 0.2, TONE.inner);

  const stub: [number, number] = span(MIRROR_DOORS.west.z0, MIRROR_DOORS.west.z1);
  kit.wallX(stub[0] - 0.1, HUB.x1, x0, y, ceiling, 0.2, TONE.inner);
  kit.wallX(stub[1] + 0.1, HUB.x1, x0, y, ceiling, 0.2, TONE.inner);
  kit.floor(HUB.x1, x0, stub[0] - 0.2, stub[1] + 0.2, ceiling + 0.2, 0.2, TONE.dark);
  const [h0, h1] = span(HUB.z0, MIRROR_DOORS.west.z1 + 1.2);
  kit.wallZ(HUB.x0, h0, h1, y, ceiling, 0.2, TONE.inner);
  kit.wallX(z(HUB.z0), HUB.x0, HUB.x1, y, ceiling, 0.2, TONE.inner);
  kit.floor(HUB.x0 - 0.1, HUB.x1, h0, h1, ceiling + 0.2, 0.2, TONE.dark);
  yield;

  const g = MIRROR.glass;
  block([g.x1 - g.x0 + 0.3, 0.14, 0.3], [(g.x0 + g.x1) / 2, y + g.y0 - 0.07, PLANE], TONE.trim);
  block([g.x1 - g.x0 + 0.3, 0.14, 0.3], [(g.x0 + g.x1) / 2, y + g.y1 + 0.07, PLANE], TONE.trim, false);
  for (const px of [g.x0 - 0.08, g.x1 + 0.08]) block([0.16, g.y1 - g.y0 + 0.28, 0.3], [px, y + (g.y0 + g.y1) / 2, PLANE], TONE.trim, false);

  block([0.6, 0.9, 0.6], [4.6, y + 0.45, -12.4], "#8f55e8");
  block([0.72, 0.06, 0.72], [4.6, y + 0.93, -12.4], TONE.trim, false);
  block([2.2, 0.03, 1.4], [2.6, y + 0.04, -11.0], "#c2445e", false);
  block([0.5, 0.45, 0.5], [1.3, y + 0.225, -10.2], TONE.wood);
  block([0.5, 0.6, 0.08], [1.3, y + 0.75, -9.97], TONE.wood, false);
  block([0.06, 1.1, 0.06], [5.9, y + 0.55, -9.3], TONE.dark, false);
  block([0.34, 0.24, 0.34], [5.9, y + 1.2, -9.3], "#fff5dc", false);
  block([0.06, 1.0, 1.4], [x1 - 0.13, y + 1.8, -11.4], TONE.trim, false);
  block([0.03, 0.8, 0.3], [x1 - 0.17, y + 1.75, -11.85], "#3fb8a8", false);
  block([0.03, 0.3, 0.75], [x1 - 0.17, y + 2.05, -11.25], "#3fb8a8", false);
}

function figure() {
  const g = new Group();
  const body = withOutline(new Mesh(faceted(new CapsuleGeometry(0.24, 0.9, 3, 8)), toon("#f4a3c0")));
  body.position.y = 0.75;
  const head = withOutline(new Mesh(faceted(new SphereGeometry(0.17, 10, 8)), toon("#ffe1c4")));
  head.position.y = EYE - 0.05;
  const nose = new Mesh(faceted(new SphereGeometry(0.05, 6, 4)), toon("#ffc8a0"));
  nose.position.set(0, EYE - 0.06, 0.16);
  g.add(body, head, nose);
  return g;
}

export function* buildMirror(ctx: Ctx): Generator<unknown, Room> {
  const { kit, group } = ctx;
  yield* half(kit, false);
  yield* half(kit, true);
  const g = MIRROR.glass;
  const glass = new Mesh(new PlaneGeometry(g.x1 - g.x0, g.y1 - g.y0), new MeshBasicMaterial({ color: "#c8f2ff", transparent: true, opacity: 0.05, depthWrite: false }));
  glass.position.set((g.x0 + g.x1) / 2, WING.y + (g.y0 + g.y1) / 2, PLANE);
  glass.rotation.y = Math.PI;
  group.add(glass);
  kit.collider([g.x1 - g.x0, g.y1 - g.y0, 0.06], [(g.x0 + g.x1) / 2, WING.y + (g.y0 + g.y1) / 2, PLANE]);
  ctx.jug("jug-mirror", new Vector3(4.6, WING.y + 0.97, reflect(-12.4)), 0.8);

  const you = figure();
  you.visible = false;
  group.add(you);
  const inRoom = (p: Vector3) => p.x > MIRROR.x0 && p.x < MIRROR.x1 && p.z > PLANE && p.z < MIRROR.z1 && p.y < WING.ceiling;
  return {
    frame(s: Sense) {
      you.visible = inRoom(s.eye);
      if (!you.visible) return;
      you.position.set(s.feet.x, s.feet.y, reflect(s.feet.z));
      you.rotation.y = Math.atan2(s.gaze.x, -s.gaze.z);
    },
    status: () => ({ twin: you.visible ? 1 : 0 }),
    probe: {
      pedestal: (twin: boolean) => ctx.space.point(new Vector3(4.6, WING.y + 0.97, twin ? reflect(-12.4) : -12.4)).toArray(),
    },
  };
}
