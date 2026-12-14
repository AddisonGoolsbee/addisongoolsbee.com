import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Shape, TorusGeometry, Vector3, type MeshToonMaterial, type Object3D } from "three";
import { color, toon } from "../style";
import { outline, type LockShape } from "./lockShapes";

export const PADLOCK = { body: [0.8, 0.66, 0.34] as const, shackle: 0.27, bar: 0.065, socket: 0.2, open: 1.5, drop: 0.9 };

export interface PadlockState {
  wake: number;
  eye?: Vector3;
}

export interface Padlock {
  group: Group;
  hit: Object3D;
  socketAt(out: Vector3): Vector3;
  update(dt: number, s: PadlockState): void;
  rattle(): void;
  refuse(): void;
  open(): void;
  setOpen(): void;
  readonly gone: boolean;
  readonly opening: boolean;
  dispose(): void;
}

function rounded(w: number, h: number, r: number) {
  const s = new Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

export function shapeOf(kind: LockShape, r: number) {
  const s = new Shape();
  outline(kind).forEach(([x, y], i) => (i ? s.lineTo(x * r, y * r) : s.moveTo(x * r, y * r)));
  s.closePath();
  return s;
}

const extrude = (s: Shape, depth: number, bevel: number) => {
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, 0, -depth / 2);
  return g;
};

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export function createPadlock(kind: LockShape, o: { plug?: string; calm?: boolean } = {}): Padlock {
  const [W, H, D] = PADLOCK.body;
  const group = new Group();
  group.name = "padlock";
  const swing = new Group();
  group.add(swing);
  const brass = toon("gold-lo");
  const steel = toon("starlight");
  const recess = toon("ink");
  const rimMat = toon("cream") as MeshToonMaterial;
  const plugMat = toon(o.plug ?? "gold") as MeshToonMaterial;

  const body = new Mesh(extrude(rounded(W, H, 0.12), D - 0.08, 0.04), brass);
  body.name = "padlock-body";
  swing.add(body);
  const face = new Mesh(extrude(rounded(W - 0.18, H - 0.18, 0.08), 0.02, 0.01), toon("gold-deep"));
  face.position.z = D / 2;
  swing.add(face);
  const rim = new Mesh(extrude(shapeOf(kind, PADLOCK.socket * 1.22), 0.02, 0), rimMat);
  rim.position.z = D / 2 + 0.02;
  swing.add(rim);
  const hole = new Mesh(extrude(shapeOf(kind, PADLOCK.socket), 0.02, 0), recess);
  hole.position.z = D / 2 + 0.035;
  swing.add(hole);
  const plug = new Mesh(extrude(shapeOf(kind, PADLOCK.socket * 0.96), 0.08, 0.01), plugMat);
  plug.visible = false;
  swing.add(plug);

  const shackle = new Group();
  shackle.position.set(-PADLOCK.shackle, H / 2 - 0.04, 0);
  swing.add(shackle);
  const legLong = 0.3;
  const legA = new Mesh(new CylinderGeometry(PADLOCK.bar, PADLOCK.bar, legLong, 8), steel);
  legA.position.set(0, legLong / 2, 0);
  const legB = legA.clone();
  legB.position.x = PADLOCK.shackle * 2;
  const arc = new Mesh(new TorusGeometry(PADLOCK.shackle, PADLOCK.bar, 6, 12, Math.PI), steel);
  arc.position.set(PADLOCK.shackle, legLong, 0);
  shackle.add(legA, legB, arc);

  const pick = new Mesh(new BoxGeometry(W * 1.3, H * 1.9, D * 1.6), new MeshBasicMaterial({ visible: false }));
  pick.position.y = 0.1;
  pick.name = "padlock-pick";
  swing.add(pick);

  const rimBase = color("cream");
  const rimHot = color("gold-hi");
  const turned = new Quaternion();
  const spin = new Quaternion();
  const local = new Vector3();
  let wake = 0;
  let shake = 0;
  let jerk = 0;
  let opening = -1;
  let gone = false;
  let time = 0;

  const show = (t: number) => {
    plug.visible = t >= 0;
    const fly = ease(t / 0.35);
    plug.position.set(0, 0, D / 2 + 0.05 + (1 - fly) * 0.6);
    plug.rotation.z = ease((t - 0.4) / 0.3) * (Math.PI / 2);
    const pop = ease((t - 0.7) / 0.25);
    shackle.position.y = H / 2 - 0.04 + pop * 0.14;
    shackle.rotation.y = pop * -1.1;
    const fall = Math.max(0, t - 1.0) / (PADLOCK.open - 1.0);
    swing.position.y = -fall * fall * PADLOCK.drop;
    swing.rotation.x = fall * 0.9;
    swing.rotation.z = fall * 0.5;
  };

  return {
    group,
    hit: pick,
    socketAt: (out) => hole.getWorldPosition(out),
    update(dt, s) {
      time += dt;
      if (gone) return;
      if (opening >= 0) {
        opening += dt;
        show(opening);
        if (opening >= PADLOCK.open) {
          gone = true;
          group.visible = false;
        }
        return;
      }
      wake += (Math.min(1, Math.max(0, s.wake)) - wake) * Math.min(1, dt * 8);
      shake = Math.max(0, shake - dt * 2.6);
      jerk = Math.max(0, jerk - dt * 3.2);
      const calm = !!o.calm;
      const roll = calm ? 0 : 0.18 * shake * Math.sin(time * 42) - 0.22 * jerk;
      swing.position.set(0, calm ? 0 : -0.04 * jerk, calm ? 0 : -0.1 * jerk);
      shackle.position.y = H / 2 - 0.04 + 0.05 * wake + (calm ? 0 : 0.015 * shake * Math.sin(time * 55));
      shackle.rotation.y = 0;
      rimMat.color.lerpColors(rimBase, rimHot, wake);
      rim.scale.setScalar(1 + (calm ? 0.12 : 0.1 + 0.06 * Math.sin(time * 7)) * wake);
      let yaw = 0;
      let pitch = 0;
      if (s.eye && wake > 0.01) {
        group.updateWorldMatrix(true, false);
        local.copy(s.eye);
        group.worldToLocal(local);
        yaw = Math.max(-0.6, Math.min(0.6, Math.atan2(local.x, Math.max(0.2, local.z)))) * wake;
        pitch = Math.max(-0.4, Math.min(0.4, -Math.atan2(local.y, Math.max(0.2, Math.hypot(local.x, local.z))))) * wake;
      }
      swing.quaternion.setFromAxisAngle(Y, yaw).multiply(turned.setFromAxisAngle(X, pitch)).multiply(spin.setFromAxisAngle(Z, roll));
    },
    rattle() {
      if (opening < 0) shake = 1;
    },
    refuse() {
      if (opening < 0) jerk = 1;
    },
    open() {
      if (opening >= 0 || gone) return;
      opening = 0;
      swing.quaternion.identity();
      if (o.calm) opening = PADLOCK.open - 0.01;
    },
    setOpen() {
      gone = true;
      group.visible = false;
    },
    get gone() {
      return gone;
    },
    get opening() {
      return opening >= 0 && !gone;
    },
    dispose() {
      group.traverse((n) => {
        const m = n as Mesh;
        m.geometry?.dispose();
      });
      for (const m of [brass, steel, recess, rimMat, plugMat]) m.dispose();
      group.removeFromParent();
    },
  };
}
