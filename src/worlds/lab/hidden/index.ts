import { Quaternion, Vector3 } from "three";
import { solveLaunch, type Body } from "../../../engine/physics3d";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

export const SEESAW = { pivot: new Vector3(3.9, 0.42, 0.4), half: 1.6, width: 0.6, thick: 0.1, tilt: 0.222, kick: 25, flip: 0.12, hold: 1, back: 1.5, flight: 0.9 };
export const SHELF = { x0: 5.2, x1: 6, z0: -0.2, z1: 1.9, y: 3.15 };
export const shelfTarget = () => new Vector3(5.6, SHELF.y, 1.2);
export const loadEnd = () => SEESAW.pivot.clone().add(new Vector3(0, SEESAW.half * Math.sin(SEESAW.tilt), -SEESAW.half * Math.cos(SEESAW.tilt)));
export const launchEnd = () => SEESAW.pivot.clone().add(new Vector3(0, -SEESAW.half * Math.sin(SEESAW.tilt), SEESAW.half * Math.cos(SEESAW.tilt)));

export const HATCH = { floor: -2.2, top: -1, face: -8.6, depth: 0.3, half: 0.8, open: 0.25, shut: 0.12, plate: new Vector3(-1.5, -2.2, -9.4), pad: 0.8 };
export const hatchFind = () => new Vector3(0, -1.75, -2.2);

function seesaw(k: Kit) {
  const { pivot, half, width, thick, tilt, kick, flip, hold, back, flight } = SEESAW;
  const ch = k.character;
  k.solid([0.5, pivot.y - 0.02, 0.4], new Vector3(pivot.x, (pivot.y - 0.02) / 2, pivot.z), "plum-deep");
  const pose = (a: number, q = new Quaternion()) => q.setFromAxisAngle(X, a);
  const plank = k.moving([width, thick, half * 2], pivot.clone(), "gold", { q: pose(tilt), name: "hidden-seesaw" });
  let t = -1;
  const q = new Quaternion();
  const angle = () => {
    if (t < 0) return tilt;
    if (t < flip) return tilt - (2 * tilt * t) / flip;
    if (t < flip + hold) return -tilt;
    if (t < flip + hold + back) return -tilt + (2 * tilt * (t - flip - hold)) / back;
    return tilt;
  };
  const local = new Vector3();
  const normal = new Vector3();
  const inverse = new Quaternion();
  const fling = () => {
    t = 0;
    if (ch.grounded && ch.ground?.body === plank.body && ch.feet.z > pivot.z + 0.4) {
      const to = shelfTarget().addScaledVector(Y, ch.ride);
      ch.launch(solveLaunch(k.world.fields, ch.body.position, to, flight, k.world.fixed / k.world.substeps), flight);
    }
  };
  const struck = (b: Body) => {
    if (!b.dynamic || b === ch.body || b.held || b.sleeping) return false;
    inverse.copy(plank.body.quaternion).invert();
    local.subVectors(b.position, pivot).applyQuaternion(inverse);
    if (local.z > -0.3 || local.z < -half - 0.1 || Math.abs(local.x) > width / 2 + 0.1 || local.y < 0 || local.y > thick / 2 + 0.35) return false;
    normal.copy(Y).applyQuaternion(plank.body.quaternion);
    return -b.velocity.dot(normal) * b.mass >= kick;
  };
  k.step((h) => {
    if (t < 0 && k.world.bodies.some(struck)) fling();
    if (t >= 0) {
      t += h;
      if (t > flip + hold + back) t = -1;
    }
    plank.body.drive(pivot, pose(angle(), q), h);
  });
  const { x0, x1, z0, z1, y } = SHELF;
  k.solid([x1 - x0, 0.06, z1 - z0], new Vector3((x0 + x1) / 2, y - 0.03, (z0 + z1) / 2), "paper-dim");
  k.spot("lab-seesaw", { center: new Vector3((x0 + x1) / 2, y + 0.5, (z0 + z1) / 2), size: new Vector3(x1 - x0, 1.2, z1 - z0) }, new Vector3(5.65, y + 0.35, 0.3));
}

function hatch(k: Kit) {
  const { floor, top, face, depth, half, open, shut, plate, pad } = HATCH;
  const ch = k.character;
  const tall = top - floor;
  const mid = (floor + top) / 2;
  const back = face + depth;
  const wall = (x0: number, x1: number, z0: number, z1: number, tint = "night") => k.solid([x1 - x0, tall, z1 - z0], new Vector3((x0 + x1) / 2, mid, (z0 + z1) / 2), tint);
  k.solid([5.2, 0.4, back + 10.6], new Vector3(0, floor - 0.2, (back - 10.6) / 2), "dusk");
  k.solid([3.6, 0.4, -0.2 - back], new Vector3(0, floor - 0.2, (back - 0.2) / 2), "paper-dim");
  wall(-2.6, -half, face - 0.05, back + 0.05);
  wall(half, 2.6, face - 0.05, back + 0.05);
  wall(-half - 0.2, -half, back, -4);
  wall(half, half + 0.2, back, -4);
  wall(-1.8, -half - 0.2, -4.2, -4);
  wall(half + 0.2, 1.8, -4.2, -4);
  wall(-1.8, -1.6, -4, -0.2);
  wall(1.6, 1.8, -4, -0.2);
  wall(-1.6, 1.6, -0.4, -0.2);
  const step = k.solid([pad, 0.06, pad], plate.clone().setY(floor + 0.03), "gold", { name: "hidden-hatch-plate" }).body!;
  const z = face + depth / 2;
  const door = k.moving([half * 2, tall - 0.02, depth], new Vector3(0, mid - 0.01, z), "lagoon", { name: "hidden-hatch" }).body;
  const q = new Quaternion();
  const at = new Vector3();
  let f = 0;
  let inside = false;
  k.step((h) => {
    const feet = ch.feet;
    if (feet.y < floor + 0.5 && feet.z > back) inside = true;
    if (feet.z < plate.z + pad / 2 || feet.y > top) inside = false;
    const held = inside || (ch.grounded && ch.ground?.body === step);
    if (held) f = Math.min(1, f + h / open);
    else if (f > 0) {
      const edge = half - 2 * half * f;
      let next = half - 2 * half * Math.max(0, f - h / shut);
      for (const b of k.world.bodies) {
        if (!b.dynamic || b === ch.body || b.max.y < floor || b.min.y > top || b.max.z < face || b.min.z > back) continue;
        if (b.max.x > edge && b.min.x < next) next = Math.max(edge, b.min.x);
      }
      f = (half - next) / (2 * half);
    }
    door.drive(at.set(-2 * half * f, mid - 0.01, z), q, h);
  });
  k.spot("lab-hatch", { center: new Vector3(0, floor + 0.4, -2.2), size: new Vector3(3.2, 1.2, 3.6) }, hatchFind());
}

export function mountHidden(host: Host) {
  return mountSpots(host, seesaw, hatch);
}
