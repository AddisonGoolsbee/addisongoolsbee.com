import { BoxGeometry, Group, Mesh, Quaternion, Vector3, type Material } from "three";
import { box } from "../../engine/physics3d";
import type { Ctx } from "./context";

const Y = new Vector3(0, 1, 0);

export function swingDoor(ctx: Ctx, o: { id: string; hinge: Vector3; size: [number, number, number]; faces: Material[]; limit: number; from: (eye: Vector3) => boolean; yaw?: number }) {
  const { host, space, synth } = ctx;
  const yaw = o.yaw ?? 0;
  const pivot = new Group();
  pivot.position.copy(o.hinge);
  pivot.rotation.y = yaw;
  ctx.group.add(pivot);
  const [w, h] = o.size;
  const leafSize: [number, number, number] = [w - 0.02, h - 0.02, o.size[2]];
  const leaf = new Mesh(new BoxGeometry(...leafSize), o.faces);
  leaf.position.set(w / 2, h / 2, 0);
  pivot.add(leaf);
  const body = host.world.add({ shape: box(...leafSize), kind: "kinematic", position: space.point(leaf.position.clone().applyAxisAngle(Y, yaw).add(o.hinge)), quaternion: space.turn(new Quaternion().setFromAxisAngle(Y, yaw)), friction: 0.5 });
  host.world.keepAwake(body);
  const state = { angle: 0, opened: false, eye: new Vector3() };
  const q = new Quaternion();
  const lo = Math.min(0, o.limit);
  const hi = Math.max(0, o.limit);
  ctx.own(
    () => host.world.remove(body),
    host.world.onStep((dt) => {
      q.setFromAxisAngle(Y, yaw + state.angle);
      body.drive(space.point(leaf.position.clone().applyQuaternion(q).add(o.hinge)), space.turn(q), dt);
    }),
    host.interact.register({
      id: o.id,
      object: leaf,
      grip: {
        motion: { kind: "turn", axis: space.dir(Y), center: space.point(o.hinge) },
        move: (a) => {
          if (!state.opened && !o.from(state.eye)) return 0;
          const next = Math.max(lo, Math.min(hi, state.angle + a));
          const took = next - state.angle;
          state.angle = next;
          if (Math.abs(next) > 0.05 && !state.opened) {
            state.opened = true;
            synth.noise({ dur: 0.4, freq: 600, gain: 0.08, q: 2 });
          }
          if (Math.abs(took) > 0.02 && Math.random() < 0.3) synth.tone(150 + Math.random() * 40, { dur: 0.12, type: "triangle", gain: 0.03, to: 120 });
          return took;
        },
      },
    }),
  );
  return {
    state,
    leaf,
    handle: () => space.point(new Vector3(w - 0.2, Math.min(1.05, h / 2), Math.sign(o.limit) * 0.07).applyAxisAngle(Y, yaw).add(o.hinge)).toArray(),
    frame(eye: Vector3) {
      state.eye.copy(eye);
      pivot.rotation.y = yaw + state.angle;
    },
  };
}
