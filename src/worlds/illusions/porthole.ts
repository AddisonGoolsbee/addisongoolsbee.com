import { BoxGeometry, CircleGeometry, CylinderGeometry, Matrix4, Mesh, Path, Quaternion, Shape, ShapeGeometry, Vector3 } from "three";
import { box } from "../../engine/physics3d";
import { faceted, toon, withOutline } from "../../engine/style";
import type { Ctx, Room, Sense } from "./context";
import type { Kit } from "./kit";
import { HOLES, PORTHOLE, UPPER, WHITE } from "./layout";
import { TONE } from "./shell";

const SIDES = 16;
const RING = 0.06;
const PANEL = 1.8;
const DEEP = 0.6;

export function bore(which: "real" | "decoy") {
  const h = HOLES[which];
  const length = which === "real" ? PORTHOLE.face - PORTHOLE.back : DEEP;
  const from = new Vector3(PORTHOLE.face, PORTHOLE.y, h.z);
  const dir = new Vector3(-Math.cos(PORTHOLE.slope), -Math.sin(PORTHOLE.slope), 0);
  return { from, to: from.clone().addScaledVector(dir, length / Math.cos(PORTHOLE.slope)), dir, clear: h.d / 2 };
}

export function surround(which: "real" | "decoy") {
  const { z, ring } = HOLES[which];
  return Array.from({ length: ring.n }, (_, i) => {
    const a = (i / ring.n) * Math.PI * 2;
    return { y: PORTHOLE.y + ring.at * Math.sin(a), z: z + ring.at * Math.cos(a), r: ring.r };
  });
}

function tunnel(kit: Kit, which: "real" | "decoy") {
  const { from, to, dir, clear } = bore(which);
  const length = from.distanceTo(to);
  const mid = from.clone().lerp(to, 0.5);
  const side = new Vector3(0, 0, 1);
  const up = new Vector3().crossVectors(side, dir).normalize();
  const chord = 2 * (clear + RING) * Math.tan(Math.PI / SIDES) + 0.01;
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2;
    const out = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    const along = new Vector3().crossVectors(dir, out);
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(dir, out, along));
    const at = mid.clone().addScaledVector(out, clear + RING / 2);
    kit.collider([length, RING, chord], [at.x, at.y, at.z], q, which === "real" ? 0 : 0.8);
  }
  const tube = new CylinderGeometry(clear, clear, length, SIDES, 1, true).scale(-1, 1, 1);
  tube.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir)).translate(mid.x, mid.y, mid.z);
  kit.shape(tube, TONE.dark, false, 0);
  if (which === "decoy") {
    const cap = new CircleGeometry(clear + 0.01, SIDES).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir.clone().negate()));
    cap.translate(to.x, to.y, to.z);
    kit.shape(cap, TONE.dark, false, 0);
    kit.collider([0.1, clear * 2 + 0.2, clear * 2 + 0.2], [to.x - 0.05, to.y, to.z]);
  }
  const panel = new Shape().moveTo(-PANEL / 2, -PANEL / 2).lineTo(PANEL / 2, -PANEL / 2).lineTo(PANEL / 2, PANEL / 2).lineTo(-PANEL / 2, PANEL / 2);
  panel.holes.push(new Path().absarc(0, 0, clear, 0, Math.PI * 2, true));
  kit.shape(new ShapeGeometry(panel, SIDES).rotateY(Math.PI / 2).translate(PORTHOLE.face + 0.03, PORTHOLE.y, HOLES[which].z), TONE.flat, false, 0.02);
  for (const d of surround(which)) kit.shape(new CircleGeometry(d.r, 24).rotateY(Math.PI / 2).translate(PORTHOLE.face + 0.036, d.y, d.z), "#ff8a3d", false, 0);
}

export function* buildPorthole(ctx: Ctx): Generator<unknown, Room> {
  const { kit, group, host, space, synth } = ctx;
  const { y, ceiling: top } = UPPER;
  const { face, back, door } = PORTHOLE;
  const t = face - back;
  const holes = (["real", "decoy"] as const).map((w) => ({ a: HOLES[w].z - 0.24, b: HOLES[w].z + 0.24, c: PORTHOLE.y - 0.45, d: PORTHOLE.y + 0.24 }));
  kit.wallZ((face + back) / 2, PORTHOLE.z0, UPPER.z1, y, top, t, TONE.inner, [{ a: door.z0, b: door.z1, c: y, d: y + door.h }, ...holes]);
  yield;
  tunnel(kit, "real");
  yield;
  tunnel(kit, "decoy");
  yield;
  for (const s of [door.z0 - 0.06, door.z1 + 0.06]) kit.block([0.3, door.h + 0.12, 0.12], [face, y + (door.h + 0.12) / 2, s], TONE.trim, { solid: false });
  kit.block([0.3, 0.12, door.z1 - door.z0 + 0.24], [face, y + door.h + 0.06, (door.z0 + door.z1) / 2], TONE.trim, { solid: false });
  ctx.jug("jug-porthole", new Vector3(9.6, y + 0.01, -21.4), 0.6);

  const size: [number, number, number] = [0.16, door.h, door.z1 - door.z0];
  const slab = withOutline(new Mesh(faceted(new BoxGeometry(...size)), toon("#8f55e8")));
  group.add(slab);
  const slabAt = (k: number) => new Vector3(face - 0.1, y + door.h / 2 - k * (door.h + 0.05), (door.z0 + door.z1) / 2);
  const slabBody = host.world.add({ shape: box(...size), kind: "kinematic", position: space.point(slabAt(0)), friction: 0.5 });
  host.world.keepAwake(slabBody);
  const state = { pressed: false, open: 0 };
  ctx.own(
    () => host.world.remove(slabBody),
    host.world.onStep((dt) => slabBody.drive(space.point(slabAt(state.open)), space.q, dt)),
  );
  slab.position.copy(slabAt(0));

  const { plate } = WHITE;
  const half = plate.size / 2;
  kit.block([plate.size, 0.03, plate.size], [plate.x, y + 0.015, plate.z], "#e9e6df", { solid: false, outline: false });
  for (const [sx, sz, w, d] of [[0, 1, plate.size, 0.03], [0, -1, plate.size, 0.03], [1, 0, 0.03, plate.size], [-1, 0, 0.03, plate.size]]) kit.block([w, 0.035, d], [plate.x + sx * (half - 0.015), y + 0.02, plate.z + sz * (half - 0.015)], TONE.trim, { solid: false, outline: false });
  const local = new Vector3();
  return {
    frame(s: Sense) {
      const on = ctx.jugs.some((j) => {
        space.local(j.body.position, local);
        return Math.abs(local.x - plate.x) < half && Math.abs(local.z - plate.z) < half && local.y < y + 0.4;
      });
      if (on && !state.pressed) synth.tone(330, { dur: 0.5, type: "triangle", gain: 0.05, to: 440 });
      state.pressed = on;
      if (on) state.open = Math.min(1, state.open + s.dt / 1.2);
      slab.position.copy(slabAt(state.open));
    },
    status: () => ({ portal: state.open >= 1 ? 1 : 0, plate: state.pressed ? 1 : 0 }),
    probe: {
      bore: (which: "real" | "decoy") => {
        const b = bore(which);
        return { at: space.point(b.from.addScaledVector(b.dir, 0.35)).toArray(), tilt: Math.PI / 2 + PORTHOLE.slope };
      },
      portholeDoor: () => space.point(new Vector3(face + 0.6, y, (door.z0 + door.z1) / 2)).toArray(),
    },
  };
}
