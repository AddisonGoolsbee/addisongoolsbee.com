import { Group, LatheGeometry, Mesh, Vector2, Vector3, type BufferGeometry, type Object3D } from "three";
import { capsule, type World } from "../../../engine/physics3d";
import { toon, withOutline } from "../../../engine/style";
import { assemble, lathe, part, ring, rod, rgb, chamferBox, strut } from "../../../engine/style/shapes";
import { NEIGHBOR } from "./layout";
import { mix } from "./tint";

const SKIN = mix("portal", "moonlit", 0.42);
const SKIN_DARK = mix("portal", "plum-deep", 0.3);
const BELLY = mix("moon", "portal", 0.12);
const KNIT = mix("gold-deep", "paper-dim", 0.3);
const KNIT_DARK = mix("gold-deep", "ink", 0.25);
const SLIPPER = mix("plum-deep", "dusk", 0.25);
const RIM = rgb("gold-deep");

function openShell(profile: [number, number][], segments: number, gap: number) {
  return new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    segments,
    Math.PI / 2 + gap / 2,
    Math.PI * 2 - gap,
  );
}

function bodyParts() {
  const p: BufferGeometry[] = [];
  for (const x of [-0.1, 0.1]) {
    p.push(part(rod(0.05, 0.26, 6, 0.015, 0.045), SKIN_DARK, { at: [x, 0.17, 0] }));
    p.push(part(chamferBox(0.11, 0.06, 0.2, 0.025), SLIPPER, { at: [x, 0.03, 0.04], jitter: 0.06 }));
    p.push(part(lathe([[0, 0], [0.035, 0], [0.03, 0.025], [0, 0.03]], 6), rgb("cream"), { at: [x, 0.058, 0.115] }));
  }
  p.push(
    part(
      lathe(
        [
          [0, 0.24],
          [0.17, 0.25],
          [0.26, 0.34],
          [0.28, 0.48],
          [0.25, 0.63],
          [0.19, 0.76],
          [0.12, 0.86],
          [0.07, 0.93],
          [0, 0.95],
        ],
        12,
      ),
      SKIN,
      { jitter: 0.05 },
    ),
  );
  p.push(part(lathe([[0, 0.3], [0.2, 0.31], [0.255, 0.42], [0.245, 0.56], [0.19, 0.66], [0, 0.68]], 10), BELLY, { at: [0, 0, 0.035], jitter: 0.04, scale: [0.85, 1, 0.9] }));
  p.push(
    part(
      openShell(
        [
          [0.24, 0.3],
          [0.29, 0.34],
          [0.3, 0.48],
          [0.27, 0.63],
          [0.21, 0.75],
          [0.14, 0.83],
        ],
        12,
        1.0,
      ),
      KNIT,
      { jitter: 0.07 },
    ),
  );
  p.push(part(ring(0.29, 0.025, 4, 18, Math.PI * 2 - 1.0), KNIT_DARK, { at: [0, 0.31, 0], rot: [Math.PI / 2, 0, Math.PI / 2 + 0.5 + Math.PI], jitter: 0.04 }));
  for (const y of [0.4, 0.52, 0.64]) p.push(part(rod(0.018, 0.012, 6), rgb("cream"), { at: [0.14 - (y - 0.4) * 0.25, y, 0.25 - (y - 0.4) * 0.3], rot: [Math.PI / 2, 0, 0] }));
  p.push(part(rod(0.055, 0.12, 7), SKIN, { at: [0, 0.98, 0] }));
  return assemble(p);
}

function headParts() {
  const p: BufferGeometry[] = [];
  p.push(
    part(
      lathe(
        [
          [0, -0.17],
          [0.12, -0.16],
          [0.19, -0.08],
          [0.21, 0.04],
          [0.18, 0.15],
          [0.1, 0.22],
          [0, 0.24],
        ],
        12,
      ),
      SKIN,
      { jitter: 0.05 },
    ),
  );
  p.push(part(chamferBox(0.06, 0.012, 0.012, 0.004), rgb("ink"), { at: [0, -0.095, 0.185], rot: [0, 0, 0.08] }));
  p.push(part(ring(0.092, 0.012, 4, 16), RIM, { at: [0, 0.03, 0.2] }));
  p.push(part(strut(new Vector3(0.09, 0.03, 0.2), new Vector3(0.2, 0.05, 0.02), 0.008, 4), RIM));
  p.push(part(strut(new Vector3(-0.09, 0.03, 0.2), new Vector3(-0.2, 0.05, 0.02), 0.008, 4), RIM));
  p.push(part(lathe([[0, 0], [0.035, 0.01], [0.04, 0.05], [0, 0.06]], 7), SKIN_DARK, { at: [-0.16, 0.12, 0.05], rot: [0, 0, 0.9] }));
  p.push(part(lathe([[0, 0], [0.035, 0.01], [0.04, 0.05], [0, 0.06]], 7), SKIN_DARK, { at: [0.16, 0.12, 0.05], rot: [0, 0, -0.9] }));
  return assemble(p);
}

function eyeParts() {
  const white = part(lathe([[0, -0.075], [0.06, -0.06], [0.08, 0], [0.06, 0.06], [0, 0.075]], 10), rgb("cream"), { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.55] });
  const pupil = part(lathe([[0, -0.035], [0.03, -0.025], [0.036, 0], [0.03, 0.025], [0, 0.035]], 8), rgb("ink"), { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.4], at: [0, 0, 0.035] });
  return { white, pupil };
}

function antenna() {
  return assemble([part(rod(0.012, 0.22, 5), SKIN_DARK, { at: [0, 0.11, 0] }), part(lathe([[0, -0.035], [0.03, -0.02], [0.035, 0.01], [0, 0.04]], 7), rgb("seafoam"), { at: [0, 0.24, 0] })]);
}

function arm(side: number) {
  return assemble([
    part(strut(new Vector3(0, 0, 0), new Vector3(side * 0.06, -0.18, 0.1), 0.032, 6), KNIT, { jitter: 0.05 }),
    part(strut(new Vector3(side * 0.06, -0.18, 0.1), new Vector3(side * 0.02, -0.1, 0.27), 0.026, 6), SKIN, { jitter: 0.05 }),
    part(lathe([[0, -0.03], [0.03, -0.02], [0.035, 0.01], [0, 0.035]], 6), SKIN, { at: [side * 0.02, -0.1, 0.28] }),
  ]);
}

function teacup() {
  const china = rgb("moonlit-hi");
  const cup = assemble([
    part(lathe([[0, 0], [0.035, 0], [0.045, 0.04], [0.05, 0.07], [0.045, 0.07], [0.04, 0.04], [0, 0.012]], 10), china, {}),
    part(ring(0.047, 0.004, 3, 14), rgb("gold-deep"), { at: [0, 0.069, 0], rot: [Math.PI / 2, 0, 0] }),
    part(ring(0.02, 0.006, 3, 8, Math.PI), china, { at: [0.05, 0.035, 0], rot: [0, 0, -Math.PI / 2] }),
    part(lathe([[0.042, 0.06], [0, 0.058]], 10), mix("gold-deep", "ink", 0.4), {}),
  ]);
  const saucer = part(lathe([[0, 0], [0.07, 0.005], [0.085, 0.015], [0.08, 0.018], [0, 0.01]], 12), china, {});
  return { cup, saucer };
}

function earmuffParts() {
  const p: BufferGeometry[] = [];
  const band = mix("dusk", "ink", 0.2);
  const fluff = mix("berry", "paper-dim", 0.35);
  p.push(part(ring(0.255, 0.028, 5, 16, Math.PI), band, { at: [0, 0.03, -0.02], jitter: 0.03 }));
  for (const side of [-1, 1]) {
    p.push(part(lathe([[0, -0.07], [0.1, -0.06], [0.135, 0], [0.1, 0.06], [0, 0.07]], 9), fluff, { at: [side * 0.25, 0.02, -0.01], rot: [0, 0, Math.PI / 2], scale: [1, 1.05, 1], jitter: 0.08, seed: side + 3 }));
    p.push(part(lathe([[0, -0.02], [0.08, -0.015], [0.085, 0.02], [0, 0.025]], 8), band, { at: [side * 0.32, 0.02, -0.01], rot: [0, 0, Math.PI / 2] }));
  }
  return assemble(p);
}

export interface Neighbor {
  group: Group;
  head: Group;
  body: Group;
  arms: [Group, Group];
  cup: Object3D[];
  earmuffs: Group;
  hold(on: boolean): void;
  walk(to: Spot): void;
  readonly walking: boolean;
  frame(now: number, dt: number, player: Vector3, level: number): void;
  flinch(now: number): void;
  shush(now: number): void;
}

export interface Spot {
  x: number;
  z: number;
  face: number;
}

const STRIDE = { speed: 0.85, turn: 5, bob: 0.025, rate: 9 };
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createNeighbor(world: World, o: { at?: Spot; earmuffs?: boolean } = {}): Neighbor {
  const spot = o.at ?? NEIGHBOR;
  const mat = toon("#ffffff", { vertexColors: true });
  const group = new Group();
  group.name = "neighbor";
  group.position.set(spot.x, 0, spot.z);
  group.rotation.y = spot.face;
  const body = new Group();
  group.add(body);
  body.add(withOutline(new Mesh(bodyParts(), mat)));

  const head = new Group();
  head.position.y = 1.18;
  body.add(head);
  head.add(withOutline(new Mesh(headParts(), mat)));
  const eye = new Group();
  eye.position.set(0, 0.03, 0.165);
  const parts = eyeParts();
  eye.add(withOutline(new Mesh(parts.white, mat)));
  const pupil = new Mesh(parts.pupil, mat);
  eye.add(pupil);
  head.add(eye);
  const lid = new Mesh(part(lathe([[0, -0.08], [0.07, -0.055], [0.088, 0], [0.07, 0.055], [0, 0.08]], 10), SKIN, { rot: [Math.PI / 2, 0, 0], scale: [1.04, 1.04, 0.62] }), mat);
  lid.position.z = 0.004;
  lid.scale.y = 0.001;
  eye.add(lid);

  const antennae = [-1, 1].map((side) => {
    const pivot = new Group();
    pivot.position.set(side * 0.07, 0.21, -0.02);
    pivot.add(withOutline(new Mesh(antenna(), mat)));
    head.add(pivot);
    return { pivot, side, angle: 0, vel: 0 };
  });

  const shoulders = [-1, 1].map((side) => {
    const pivot = new Group();
    pivot.position.set(side * 0.2, 0.76, 0.02);
    pivot.add(withOutline(new Mesh(arm(side), mat)));
    body.add(pivot);
    return pivot;
  });
  const tea = teacup();
  const saucer = withOutline(new Mesh(tea.saucer, mat));
  saucer.position.set(-0.02, -0.13, 0.28);
  shoulders[0].add(saucer);
  const cup = withOutline(new Mesh(tea.cup, mat));
  cup.position.set(0.02, -0.1, 0.29);
  shoulders[1].add(cup);

  const earmuffs = new Group();
  earmuffs.name = "earmuffs";
  earmuffs.add(withOutline(new Mesh(earmuffParts(), mat)));
  earmuffs.visible = !!o.earmuffs;
  head.add(earmuffs);

  const standing = world.add({ shape: capsule(0.3, 1.45), kind: "static", position: new Vector3(spot.x, 0.73, spot.z) });
  let held = false;
  let goal: Spot | null = null;
  let strideT = 0;

  const stride = (dt: number) => {
    if (!goal) return;
    const dx = goal.x - group.position.x;
    const dz = goal.z - group.position.z;
    const d = Math.hypot(dx, dz);
    const step = STRIDE.speed * dt;
    const heading = d > 0.05 ? Math.atan2(dx, dz) : goal.face;
    group.rotation.y += angleTo(group.rotation.y, heading) * Math.min(1, STRIDE.turn * dt);
    if (d > step) {
      group.position.x += (dx / d) * step;
      group.position.z += (dz / d) * step;
      strideT += dt * STRIDE.rate;
      group.position.y = Math.abs(Math.sin(strideT)) * STRIDE.bob;
    } else {
      group.position.set(goal.x, 0, goal.z);
      if (Math.abs(angleTo(group.rotation.y, goal.face)) < 0.02) {
        group.rotation.y = goal.face;
        goal = null;
      }
    }
    standing.teleport(new Vector3(group.position.x, 0.73, group.position.z));
  };


  const toPlayer = new Vector3();
  let headYaw = 0;
  let headPitch = 0;
  let startle = 0;
  let glareUntil = -1;
  let nextSip = 9;
  let sipT = -1;
  let blinkAt = 3;
  let shushT = -1;
  let squash = 0;

  return {
    group,
    head,
    body,
    arms: [shoulders[0], shoulders[1]],
    cup: [saucer, cup],
    earmuffs,
    hold(on) {
      held = on;
    },
    walk(to) {
      goal = to;
    },
    get walking() {
      return !!goal;
    },
    flinch(now) {
      startle = Math.min(1, startle + 0.6);
      squash = 1;
      glareUntil = now + 2.8;
      for (const a of antennae) a.vel -= 7 + 3 * a.side;
      if (sipT >= 0 && now - sipT < 1.6) sipT = now - 1.6;
    },
    shush(now) {
      shushT = now;
      glareUntil = now + 1.8;
    },
    frame(now, dt, player, level) {
      if (held) return;
      stride(dt);
      startle *= Math.exp(-dt / 0.9);
      squash *= Math.exp(-dt / 0.25);
      const breath = Math.sin(now * 1.6) * 0.012;
      body.scale.set(1 + squash * 0.05 - breath * 0.5, 1 + breath - squash * 0.07, 1 + squash * 0.05 - breath * 0.5);
      body.position.y = squash * 0.03 * Math.sin(now * 40);

      group.worldToLocal(toPlayer.copy(player));
      const near = toPlayer.length() < 5.5;
      const glaring = now < glareUntil;
      let wantYaw = 0.35 * Math.sin(now * 0.12);
      let wantPitch = -0.28;
      if (near || glaring) {
        wantYaw = Math.max(-1.2, Math.min(1.2, Math.atan2(toPlayer.x, toPlayer.z)));
        wantPitch = Math.max(-0.4, Math.min(0.4, Math.atan2(toPlayer.y - 1.2, Math.hypot(toPlayer.x, toPlayer.z))));
      }
      const rate = glaring ? 9 : 1.6;
      headYaw += (wantYaw - headYaw) * (1 - Math.exp(-dt * rate));
      headPitch += (wantPitch - headPitch) * (1 - Math.exp(-dt * rate));
      head.rotation.set(-headPitch, headYaw, glaring ? 0.12 * Math.sin((now - glareUntil) * 9) * Math.max(0, glareUntil - now - 1.6) : 0, "YXZ");

      const wide = 1 + startle * 0.35;
      eye.scale.set(wide, wide, 1);
      pupil.position.set(Math.sin(now * 0.4) * 0.006, 0, 0);
      pupil.scale.setScalar(1 - startle * 0.35);
      const blinkPhase = now - blinkAt;
      if (blinkPhase > 0.16) blinkAt = now + 2.5 + ((now * 7.3) % 3.5);
      const closing = blinkPhase > 0 && blinkPhase < 0.16 ? Math.sin((blinkPhase / 0.16) * Math.PI) : 0;
      lid.scale.y = Math.max(0.001, closing + (glaring ? 0.38 : 0));
      lid.position.y = glaring ? 0.04 * (1 - closing) : 0;

      for (const a of antennae) {
        const rest = -0.25 * (1 - level) + 0.15 * level;
        a.vel += (-(a.angle - rest) * 60 - a.vel * 4.5) * dt;
        a.angle += a.vel * dt;
        a.pivot.rotation.set(a.angle, 0, a.side * (0.32 - 0.18 * level) + Math.sin(now * 0.9 + a.side) * 0.03);
      }

      if (sipT < 0 && now > nextSip && level < 0.05) sipT = now;
      let lift = 0;
      if (sipT >= 0) {
        const s = now - sipT;
        lift = s < 0.8 ? s / 0.8 : s < 1.8 ? 1 : s < 2.6 ? 1 - (s - 1.8) / 0.8 : 0;
        if (s >= 2.6) {
          sipT = -1;
          nextSip = now + 10 + ((now * 3.1) % 5);
        }
      }
      const ease = lift * lift * (3 - 2 * lift);
      const rattle = level * 0.08 * Math.sin(now * 47);
      shoulders[1].rotation.set(-ease * 0.95, 0, ease * 0.2);
      cup.rotation.set(ease * 0.5 + rattle, 0, rattle * 0.6);
      cup.position.y = -0.1 + Math.abs(rattle) * 0.08;
      let hush = 0;
      if (shushT >= 0) {
        const s = now - shushT;
        hush = s < 0.3 ? s / 0.3 : s < 1.2 ? 1 : s < 1.6 ? 1 - (s - 1.2) / 0.4 : 0;
        if (s >= 1.6) shushT = -1;
      }
      shoulders[0].rotation.set(-hush * 1.1, 0, -hush * 0.25);
    },
  };
}
