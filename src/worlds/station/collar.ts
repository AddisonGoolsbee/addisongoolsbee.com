import * as THREE from "three";
import { Builder, color } from "./geo";
import { meshOf } from "./parts";
import type { Target } from "./targets";

const DOOR_Z = 5.02;
export const LEAF_SIZE: [number, number, number] = [0.6, 2.1, 0.08];
const SHIP_Z = 8.4;
export const UNDOCK_AT = 7.6;
const SLIDE = 0.58;
const SPEED = 1 / 1.1;
const RAMP = 1.45;
const RAMP_SPEED = 1 / 0.9;

export function createCollar(scene: THREE.Scene, hooks: { play(cue: "clunk" | "rumble"): void; open: boolean }) {
  const leaves = [-0.3, 0.3].map((cx) => {
    const b = new Builder();
    b.box([cx - 0.3, 0, -0.04], [cx + 0.3, 2.1, 0.04], color("#b9bcc6"));
    for (let i = 0; i < 4; i++) b.box([cx - 0.3, 0.3 + i * 0.5, -0.06], [cx + 0.3, 0.36 + i * 0.5, -0.04], color("#ffcf3f"));
    const grip = cx < 0 ? cx + 0.22 : cx - 0.22;
    b.box([grip - 0.05, 0.95, -0.1], [grip + 0.05, 1.15, -0.04], color("#363d52"));
    const m = meshOf(b);
    scene.add(m);
    return m;
  });
  const state = { open: hooks.open ? 1 : 0, want: hooks.open ? 1 : 0 };

  const sb = new Builder();
  const z0 = SHIP_Z;
  sb.box([-1.4, -0.05, z0], [1.4, 0, z0 + 2.6], color("#363d52"), 0, 0);
  sb.box([-1.5, 0, z0], [-1.4, 2.4, z0 + 2.6], color("#5a1a2a"), 0, 0);
  sb.box([1.4, 0, z0], [1.5, 2.4, z0 + 2.6], color("#5a1a2a"), 0, 0);
  sb.box([-1.4, 2.4, z0], [1.4, 2.5, z0 + 2.6], color("#2a1420"), 0, 0);
  sb.box([-0.5, 0, z0 + 1.5], [0.5, 0.5, z0 + 2.1], color("#ff4d6d"));
  sb.box([-0.5, 0.5, z0 + 2.0], [0.5, 1.3, z0 + 2.15], color("#ff4d6d"));
  sb.box([-1.4, 0.9, z0 + 2.2], [1.4, 1.0, z0 + 2.55], color("#ffcf3f"), 0.6, 0);
  const rb = new Builder();
  rb.box([-1.4, 0, z0 + 2.6], [1.4, 2.4, z0 + 2.7], color("#2a1420"), 0, 0);
  rb.box([-0.9, 1.0, z0 + 2.55], [0.9, 1.9, z0 + 2.6], color("#0e1838"), 0.3, 0);
  const rear = meshOf(rb);
  rear.geometry.translate(0, 0, -(z0 + 2.7));
  rear.position.z = z0 + 2.7;
  const ship = new THREE.Group();
  ship.add(meshOf(sb), rear);
  scene.add(ship);
  let ramp = 0;

  const targets: Target[] = [
    {
      id: "outer-door",
      label: () => "Outer door",
      meshes: leaves,
      press: () => {
        state.want = state.want > 0.5 ? 0 : 1;
        hooks.play("rumble");
      },
    },
  ];

  const at = [new THREE.Vector3(), new THREE.Vector3()];
  return {
    targets,
    ship,
    leaves,
    get open() {
      return state.open > 0.9;
    },
    get ajar() {
      return state.open > 0;
    },
    shut() {
      state.want = 0;
    },
    snap(open: boolean) {
      state.open = state.want = open ? 1 : 0;
      ramp = 0;
    },
    ramp(want: boolean, dt: number, calm: boolean) {
      const to = want ? 1 : 0;
      ramp = calm ? to : ramp + Math.sign(to - ramp) * Math.min(Math.abs(to - ramp), RAMP_SPEED * dt);
      rear.rotation.x = RAMP * ramp * ramp * (3 - 2 * ramp);
    },
    update(dt: number, calm: boolean) {
      const before = state.open;
      state.open = calm ? state.want : state.open + Math.sign(state.want - state.open) * Math.min(Math.abs(state.want - state.open), SPEED * dt);
      if (before !== state.open && (state.open === 0 || state.open === 1)) hooks.play("clunk");
      const s = state.open * state.open * (3 - 2 * state.open);
      leaves.forEach((m, i) => {
        const side = i ? 1 : -1;
        m.position.set(side * s * SLIDE, 0, DOOR_Z);
        at[i].set(side * (0.3 + s * SLIDE), LEAF_SIZE[1] / 2, DOOR_Z);
      });
      return at;
    },
  };
}
