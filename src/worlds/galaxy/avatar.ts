import { AdditiveBlending, DataTexture, LinearFilter, BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, Vector3, type BufferGeometry, type Object3D } from "three";
import { frameQuaternion, type CharacterController, type MoveEvent, type Moves } from "../../engine/physics3d";
import { color, fader, faceted, paint, withOutline } from "../../engine/style";
import type { Kit } from "./kit/art";

const quiet = (root: Object3D) => root.traverse((o) => ((o as Mesh).raycast = () => {}));

export const GHOST = { opacity: 0.3, line: 0.12, ease: 0.15, near: 2 };
// The squash spring goes unstable above a 0.09 s step, so slow frames integrate it in steps of at most 1/30 s.
const SQUASH_RATE = 30;

export function squashStep(s: { x: number; v: number }, dt: number) {
  const n = Math.ceil(dt * SQUASH_RATE);
  for (let i = 0; i < n; i++) {
    s.v += (-s.x * 180 - s.v * 14) * (dt / n);
    s.x += s.v * (dt / n);
  }
  return s;
}
const SHELL: [number, number, number, number][] = [
  [0, 0.62, 0, 0.47],
  [0, 1.02, 0.04, 0.3],
  [0, 0.08, -0.02, 0.2],
  [0, 1.62, 0.34, 0.12],
];

function softDisc(size = 32) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = Math.max(0, 1 - d) ** 2;
      data.set([255, 255, 255, Math.round(a * 255)], (y * size + x) * 4);
    }
  const t = new DataTexture(data, size, size);
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createAvatar(kit: Kit, character: CharacterController, moves: Moves, reduced: boolean) {
  const root = new Group();
  root.name = "lamplighter";
  const pose = new Group();
  const tilt = new Group();
  root.add(tilt);
  tilt.add(pose);
  const part = (g: BufferGeometry, tint: string, outline = true) => {
    const m = new Mesh(paint(faceted(g), tint, 0.05), kit.lit);
    return outline ? withOutline(m) : m;
  };
  const body = part(new IcosahedronGeometry(0.42, 1).scale(1, 1.12, 0.95), "cream");
  body.position.y = 0.62;
  const hood = part(new ConeGeometry(0.4, 0.62, 7).translate(0, 0.31, 0), "turquoise");
  hood.position.set(0, 0.86, 0.04);
  hood.rotation.x = -0.18;
  const visor = new Mesh(new CircleGeometry(0.24, 8).scale(1.15, 0.8, 1), new MeshBasicMaterial({ color: color("ink") }));
  visor.position.set(0, 0.7, -0.4);
  visor.rotation.y = Math.PI;
  const eyes = new Group();
  for (const s of [-1, 1]) {
    const e = new Mesh(new CircleGeometry(0.045, 6), kit.glow("gold"));
    e.position.set(s * 0.09, 0.72, -0.405);
    e.rotation.y = Math.PI;
    eyes.add(e);
  }
  const stick = part(new CylinderGeometry(0.018, 0.022, 0.5, 4).translate(0, 0.25, 0), "dusk", false);
  stick.position.set(0, 1.4, 0.1);
  stick.rotation.x = 0.5;
  const lamp = new Mesh(new OctahedronGeometry(0.09, 0).scale(1, 1.3, 1), kit.glow("gold"));
  lamp.position.set(0, 1.62, 0.34);
  const soft = softDisc();
  const glow = new Mesh(new PlaneGeometry(0.9, 0.9), new MeshBasicMaterial({ color: color("gold"), map: soft, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
  glow.position.copy(lamp.position);
  const feet: Mesh[] = [];
  for (const s of [-1, 1]) {
    const f = part(new BoxGeometry(0.14, 0.1, 0.22), "dusk");
    f.position.set(s * 0.15, 0.06, -0.02);
    feet.push(f);
  }
  const scarf = new Mesh(new PlaneGeometry(0.16, 0.5, 1, 3).translate(0, -0.25, 0), new MeshBasicMaterial({ color: color("berry"), side: DoubleSide }));
  scarf.position.set(0.12, 0.92, 0.3);
  pose.add(body, hood, visor, eyes, stick, lamp, glow, scarf, ...feet);
  quiet(root);
  const see = fader(root);
  let ghost = 0;
  let line = 0;
  const shell = SHELL.map(([x, y, z, r]) => ({ local: new Vector3(x, y, z), at: new Vector3(), r }));
  const seg = new Vector3();
  const rel = new Vector3();

  const facing = character.heading();
  const upS = character.up.clone();
  const at = new Vector3();
  const q = new Quaternion();
  const flat = new Vector3();
  const look = new Vector3();
  const head = new Vector3();
  const squash = { x: 0, v: 0 };
  let spin = 0;
  let flip = 0;
  let walk = 0;
  let lean = 0;
  let time = 0;

  const off = moves.on((e: MoveEvent) => {
    if (e.kind === "land") squash.v -= Math.min(5, 1 + e.speed * 0.5);
    if (e.kind === "slam") squash.v -= 7;
    if (e.kind === "jump" || e.kind === "high" || e.kind === "boost") squash.v += 3.5;
    if (e.kind === "long") squash.v += 2;
    if (e.kind === "spin") spin = 1;
    if (e.kind === "high") flip = -1;
    if (e.kind === "pound") flip = 1;
    if (e.kind === "kick") facing.copy(e.normal);
  });

  const update = (dt: number, alpha: number, aim: Vector3 | null = null) => {
    time += dt;
    const c = character;
    at.lerpVectors(c.body.previous.position, c.body.position, alpha).addScaledVector(c.up, -c.ride);
    root.position.copy(at);
    upS.lerp(c.up, Math.min(1, dt * 14)).normalize();
    flat.copy(c.body.velocity).projectOnPlane(upS);
    const speed = flat.length();
    const ahead = aim ? look.copy(aim).projectOnPlane(upS) : null;
    if (ahead && ahead.lengthSq() > 1e-4) facing.lerp(ahead.normalize(), Math.min(1, dt * 12));
    else if (moves.state !== "kick" && speed > 0.6) facing.lerp(flat.normalize(), Math.min(1, dt * 12));
    facing.projectOnPlane(upS);
    if (facing.lengthSq() < 1e-6) c.heading(facing);
    facing.normalize();
    root.quaternion.copy(frameQuaternion(upS, facing, q));

    const motion = reduced ? 0 : 1;
    squashStep(squash, dt);
    const s = Math.max(-0.35, Math.min(0.35, squash.x * motion));
    pose.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);
    if (spin > 0) spin = Math.max(0, spin - dt / 0.42);
    pose.rotation.y = motion * (1 - spin) * Math.PI * 2 * (spin > 0 ? 1 : 0);
    if (flip !== 0) {
      const dir = Math.sign(flip);
      flip = dir * Math.max(0, Math.abs(flip) - dt / (dir > 0 ? 0.2 : 0.55));
      tilt.position.y = 0.6;
      pose.position.y = -0.6;
      tilt.rotation.x = motion * dir * (1 - Math.abs(flip)) * Math.PI * 2;
      if (flip === 0) tilt.rotation.x = 0;
    } else {
      const targetLean = moves.state === "long" ? -0.9 : moves.state === "pound" ? 0 : c.grounded ? -Math.min(0.25, speed * 0.03) : 0.1;
      lean += (targetLean - lean) * Math.min(1, dt * 10);
      tilt.rotation.x = lean * motion;
      tilt.position.y = 0.6;
      pose.position.y = -0.6;
    }
    if (c.grounded && speed > 0.4) walk += dt * speed * 3.2;
    const stride = c.grounded ? Math.min(1, speed / 4) : 0.3;
    feet.forEach((f, i) => {
      const ph = walk + i * Math.PI;
      f.position.z = -0.02 + Math.sin(ph) * 0.14 * stride * motion;
      f.position.y = 0.06 + Math.max(0, Math.cos(ph)) * 0.08 * stride * motion;
    });
    body.position.y = 0.62 + Math.abs(Math.sin(walk)) * 0.04 * stride * motion;
    scarf.rotation.x = 0.3 + (c.grounded ? speed * 0.12 : 0.9) * motion + Math.sin(time * 9) * 0.08 * motion;
    stick.rotation.x = 0.5 + Math.sin(time * 3) * 0.05 * motion - (c.grounded ? 0 : 0.2);
  };

  const lampAt = (out = new Vector3()) => lamp.getWorldPosition(out);

  const covers = (from: Vector3, to: Vector3) => {
    const length = seg.copy(to).sub(from).length();
    if (length < 1e-6) return false;
    seg.divideScalar(length);
    for (const s of shell) {
      const along = Math.min(length, Math.max(0, rel.copy(s.at).sub(from).dot(seg)));
      if (rel.addScaledVector(seg, -along).lengthSq() < s.r * s.r) return true;
    }
    return false;
  };

  const fade = (dt: number, from: Vector3, targets: (Vector3 | null)[], force: boolean) => {
    root.updateMatrixWorld(true);
    for (const s of shell) pose.localToWorld(s.at.copy(s.local));
    const close = from.distanceTo(character.eye(1, head)) < GHOST.near;
    const hidden = root.visible && (force || close || targets.some((t) => !!t && covers(from, t)));
    const goal = hidden ? 1 : 0;
    const ease = (x: number, to: number) => (reduced ? to : x + Math.sign(to - x) * Math.min(Math.abs(to - x), dt / GHOST.ease));
    ghost = ease(ghost, goal);
    line = ease(line, force ? 1 : 0);
    const floor = GHOST.opacity + (GHOST.line - GHOST.opacity) * line;
    see.set(1 - (1 - floor) * ghost * ghost * (3 - 2 * ghost));
  };

  return {
    root,
    update,
    fade,
    lampAt,
    get opacity() {
      return see.opacity;
    },
    get facing() {
      return facing;
    },
    dispose() {
      off();
      soft.dispose();
    },
  };
}

export type Avatar = ReturnType<typeof createAvatar>;
