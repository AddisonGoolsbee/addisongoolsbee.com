import * as THREE from "three";
import { box, type Body, type World } from "../../../engine/physics3d";
import type { Handoff } from "../../../engine/handoff";
import { frameOf, placeOn, relative, type V3 } from "../../../engine/portals";
import { palette } from "../../../palette";
import { buildCapsule, buildFreightTube, FREIGHT, freightRide } from "../../vault/freight";
import { CABINET } from "../../vault/layout";
import { DOCK, PLANET } from "./site";
import { signTexture } from "./textures";

const WALL = 0.05;
const LEAF = { width: DOCK.width / 2 - WALL, height: 2.15, thick: 0.04, open: 1.45, rate: 4.5 };
const NEAR = { x: 0.9, out: 1.1, in: 0.9 };
const SEAT_ZONE = 0.32;
const ARM_AT = 0.7;
const STAND = 0.45;
const PIPE = { r: 0.62, bottom: -PLANET.ground - 1 };

const smooth = (t: number) => t * t * (3 - 2 * t);

type Ride = { kind: "in"; t: number; rise: number; speed: number; seconds: number } | { kind: "out"; t: number; from: THREE.Vector3 } | { kind: "stand"; t: number };

export function createFreight(o: { physics: World; world: THREE.Group; scene: THREE.Scene; lock: THREE.Object3D; open: () => boolean; rattle: () => void }) {
  const frame = frameOf("freight", "arcade");
  const shell = placeOn(new THREE.Group(), frame);
  const live = placeOn(new THREE.Group(), frame);
  o.world.add(shell);
  o.scene.add(live);
  shell.updateMatrixWorld(true);
  live.updateMatrixWorld(true);

  const D = DOCK.depth;
  const H = DOCK.height;
  const W = DOCK.width;
  const navy = new THREE.MeshLambertMaterial({ color: "#1e2650", flatShading: true });
  const trim = new THREE.MeshBasicMaterial({ color: palette.berry });
  const leafMat = new THREE.MeshLambertMaterial({ color: "#3b4a8a", flatShading: true });
  const solid = (size: V3, at: V3, mat: THREE.Material = navy) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(...at);
    shell.add(mesh);
    o.physics.add({ shape: box(...size), kind: "static", position: shell.localToWorld(mesh.position.clone()), quaternion: shell.quaternion.clone(), friction: 0.6 });
  };
  for (const s of [-1, 1]) solid([WALL, H, D], [s * (W / 2 - WALL / 2), H / 2, -D / 2]);
  solid([W, 0.08, D], [0, H + 0.04, -D / 2]);
  solid([W, H, WALL], [0, H / 2, -WALL / 2]);
  solid([W, H - LEAF.height, WALL], [0, LEAF.height + (H - LEAF.height) / 2, -D + WALL / 2], trim);
  for (const s of [-1, 1])
    [palette.gold, palette.turquoise, palette.berry].forEach((c, i) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.06, D - 0.3), new THREE.MeshBasicMaterial({ color: c }));
      strip.position.set(s * (W / 2 - WALL - 0.006), 0.4 + i * 0.22, -D / 2);
      shell.add(strip);
    });
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.34),
    new THREE.MeshBasicMaterial({ map: signTexture("FREIGHT", palette.gold, "#fff3c2", 512, 160), transparent: true, depthWrite: false, toneMapped: false }),
  );
  sign.position.set(0, H + 0.3, -D - 0.02);
  sign.rotation.y = Math.PI;
  shell.add(sign);
  const lock = o.lock;
  lock.position.set(0.17, 1.45, -D - 0.06);
  lock.rotation.set(0.12, Math.PI, 0);
  shell.add(lock);

  const seatLocal = new THREE.Vector3(0, 0, -FREIGHT.seat);
  const pod = buildCapsule();
  pod.position.set(0, CABINET.y0, -FREIGHT.seat);
  const tube = buildFreightTube();
  tube.rotation.z = Math.PI;
  tube.position.set(0, CABINET.y0 + CABINET.h, -FREIGHT.seat);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(FREIGHT.tubeR, 0.03, 4, 24), new THREE.MeshBasicMaterial({ color: palette.gold }));
  mouth.rotation.x = Math.PI / 2;
  mouth.position.set(0, 0.012, -FREIGHT.seat);
  const pipeLength = -PIPE.bottom;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(PIPE.r, PIPE.r, pipeLength, 14, 1, true), new THREE.MeshLambertMaterial({ color: "#232c4a", flatShading: true }));
  pipe.position.set(0, -pipeLength / 2 - 0.02, -FREIGHT.seat);
  live.add(pod, tube, mouth, pipe);
  for (let y = -1.2; y > PIPE.bottom + 0.6; y -= 1.4) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(PIPE.r + 0.02, 0.04, 4, 20), new THREE.MeshBasicMaterial({ color: palette.gold }));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, y, -FREIGHT.seat);
    live.add(collar);
  }
  o.physics.add({ shape: box(PIPE.r * 2, pipeLength, PIPE.r * 2), kind: "static", position: live.localToWorld(pipe.position.clone()), quaternion: live.quaternion.clone(), friction: 0.5 });

  const leaves = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    hinge.position.set(s * LEAF.width, 0.04, -D);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(LEAF.width, LEAF.height - 0.04, LEAF.thick), leafMat);
    panel.position.set((-s * LEAF.width) / 2, (LEAF.height - 0.04) / 2, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(LEAF.width * 0.7, 0.05, LEAF.thick + 0.01), new THREE.MeshBasicMaterial({ color: palette.gold }));
    stripe.position.set((-s * LEAF.width) / 2, 1.05, 0);
    hinge.add(panel, stripe);
    live.add(hinge);
    const body: Body = o.physics.add({ shape: box(LEAF.width, LEAF.height - 0.04, LEAF.thick), kind: "kinematic", position: new THREE.Vector3(), friction: 0.3 });
    return { s, hinge, panel, body };
  });
  const pose = (leaf: (typeof leaves)[number], swing: number, position: THREE.Vector3, quaternion: THREE.Quaternion) => {
    leaf.hinge.rotation.y = leaf.s * swing;
    leaf.hinge.updateMatrixWorld(true);
    leaf.panel.getWorldPosition(position);
    leaf.panel.getWorldQuaternion(quaternion);
  };
  let swing = 0;
  let target = 0;
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  for (const leaf of leaves) {
    pose(leaf, 0, at, turn);
    leaf.body.teleport(at.clone(), turn.clone());
  }
  const offStep = o.physics.onStep((h) => {
    for (const leaf of leaves) {
      pose(leaf, swing, at, turn);
      leaf.body.drive(at, turn, h);
    }
  });

  const local = new THREE.Vector3();
  let ride: Ride | null = null;
  let armed = true;
  let jiggle = 0;
  let wasAt = false;

  const podEye = (out: THREE.Vector3) => pod.localToWorld(out.set(0, FREIGHT.eye, 0));
  const seat = () => live.localToWorld(seatLocal.clone());

  return {
    frame,
    seat,
    get riding() {
      return ride !== null && ride.kind !== "stand";
    },
    get standing() {
      return ride?.kind === "stand";
    },
    arrive(h: Handoff) {
      const rise = Math.max(0, h.offset[1] - CABINET.y0);
      const speed = Math.abs(h.velocity[1]);
      ride = { kind: "in", t: 0, rise, speed, seconds: speed > 0 ? (2 * rise) / speed : 0 };
      armed = false;
      pod.position.y = CABINET.y0 - rise;
    },
    board(eye: THREE.Vector3) {
      ride = { kind: "out", t: 0, from: eye.clone() };
    },
    update(dt: number, feet: THREE.Vector3) {
      shell.worldToLocal(local.copy(feet));
      const away = Math.hypot(local.x - seatLocal.x, local.z - seatLocal.z);
      if (away > ARM_AT) armed = true;
      const doorway = Math.abs(local.x) < NEAR.x && local.z > -D - NEAR.out && local.z < -D + NEAR.in;
      const open = o.open() || ride !== null;
      lock.visible = !open;
      if (!open && doorway && !wasAt) {
        jiggle = 0.6;
        o.rattle();
      }
      wasAt = doorway;
      jiggle = Math.max(0, jiggle - dt);
      if (!doorway || this.riding || !open) target = 0;
      else if (Math.abs(swing) < 0.2) target = local.z < -D ? LEAF.open : -LEAF.open;
      swing += Math.sign(target - swing) * Math.min(Math.abs(target - swing), LEAF.rate * dt);
      if (!open) swing = Math.sin(jiggle * 60) * 0.04 * jiggle;
      const boarding = open && armed && !ride && away < SEAT_ZONE;
      if (!ride) return { boarding, leaving: null };
      ride.t += dt;
      if (ride.kind === "in") {
        const { t, rise, speed, seconds } = ride;
        pod.position.y = t >= seconds ? CABINET.y0 : CABINET.y0 - rise + speed * t - (0.5 * speed * t * t) / seconds;
        if (t >= seconds) ride = { kind: "stand", t: 0 };
        return { boarding: false, leaving: null };
      }
      if (ride.kind === "stand") {
        if (ride.t >= STAND) ride = null;
        return { boarding: false, leaving: null };
      }
      const { y, v } = freightRide(ride.t);
      pod.position.y = 2 * CABINET.y0 - y;
      if (ride.t < FREIGHT.cut) return { boarding: false, leaving: null };
      return { boarding: false, leaving: { y, v } };
    },
    camera(camera: THREE.Camera, eye: THREE.Vector3) {
      if (!ride) return;
      pod.updateMatrixWorld();
      const sit = podEye(at);
      if (ride.kind === "out" && ride.t < FREIGHT.board) camera.position.lerpVectors(ride.from, sit, smooth(ride.t / FREIGHT.board));
      else if (ride.kind === "stand") camera.position.lerpVectors(sit, eye, smooth(Math.min(1, ride.t / STAND)));
      else camera.position.copy(sit);
      camera.updateMatrixWorld();
    },
    handoff(look: THREE.Vector3, leaving: { y: number; v: number }): Handoff {
      pod.updateMatrixWorld();
      const rel = relative(frame, { position: pod.getWorldPosition(at).toArray() as V3, look: look.toArray() as V3, velocity: [0, -leaving.v, 0] });
      rel.offset[1] = leaving.y;
      return { edge: "freight", ...rel, phase: "ride", t: FREIGHT.cut };
    },
    probe: () => ({ ride: ride?.kind ?? "", pod: pod.position.y, swing, locked: lock.visible }),
    dispose() {
      offStep();
    },
  };
}
