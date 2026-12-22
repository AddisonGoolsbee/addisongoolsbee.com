import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector3 } from "three";
import { box, probe, sphere, type Body } from "../../../engine/physics3d";
import { color, faceted } from "../../../engine/style";
import { orient, shaded, type Kit } from "../kit/art";
import { disc } from "../kit/d-forms";
import { SIGN, arrow, chevron, dot, figure, leap, sign } from "../kit/cues-sign";
import { beside, dir, facing, frame, globe, on, perpendicular, rotateDir, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { ON_BLOOM } from "../kit/runtime";
import { ROLL, createPutt, createPuttView, type Roll } from "./divot-putt";
import { DIVOT, PEBBLES, WICK } from "../layout";

const C = DIVOT.center;
const R = DIVOT.radius;
const GLOBE = { center: C, radius: R };
export const TEE = facing(C, WICK.center, 0.2);
export const HOME = dir(-0.735, -0.276, 0.619);
const EAST = perpendicular(TEE);
const heading = (a: number) => rotateDir(EAST, TEE, a);
const along = (from: Vector3, a: number, metres: number) => rotateDir(from, heading(a), metres / R);

export const BALL = { radius: 0.22, mass: 0.16 };
export const HIT = { spin: 5.2, pound: 8.4, reach: 1.5, hover: 2.6, stand: 0.45, lift: 0.8, sink: 0.4, slow: 3.2, roll: 0.55, felt: 0.35, lost: 3, astray: 1, clear: 0.7 };
export const DISC = { up: dir(0.15, 1, 0.2), under: 3.4, half: 2.4, edge: 0.4, range: 2, cup: 1.25, mark: 0.7, board: 2.8, land: -1.4 };
export const CUE = { shaft: 2.6, motes: 9, fall: 3, hop: 1.1, streak: 0.45 };
export const LIFT = { motes: 26, rise: 6, period: 2.6, spin: 0.3, size: 0.13 };
export const SIGNPOST = { heading: 1.5, metres: 1.3 };
export const GATE = { period: 3.2, open: 0.5, radius: 0.95, wall: 0.5, width: 1.1 };
export const LANDMARK = { up: dir(0.68, -0.5, 0.54), pole: 12, thick: 0.16, cloth: 4.4 };
export const LINE = { slow: 0.3, hole: 0.34, rest: 0.4 };

export const DISC_MID = C.clone().addScaledVector(DISC.up, R + DISC.under + DISC.edge);
const DISC_SIDE = rotateDir(perpendicular(DISC.up), DISC.up, DISC.mark);
const discPoint = (up: number, out: number): Spot => {
  const n = DISC.up.clone().multiplyScalar(Math.sign(up));
  return { at: DISC_MID.clone().addScaledVector(DISC.up, up).addScaledVector(DISC_SIDE, out), up: n };
};

export const CUPS = [along(TEE, 0.4, 4.6), along(TEE, 2.6, 6)];
export const discTee = (): Spot => discPoint(DISC.edge + BALL.radius + 0.02, -0.5);
export const teeSpot = (): Spot => on(C, R + BALL.radius + 0.02, TEE);
export const signSpot = (): Spot => on(C, R, along(TEE, SIGNPOST.heading, SIGNPOST.metres));
export const underDisc = (): Spot => on(C, R, DISC.up);
export const boardPad = (): Spot => on(C, R, rotateDir(DISC.up, DISC.up.clone().cross(DISC_SIDE.clone().negate()), DISC.board / R));
export const discLanding = (): Spot => discPoint(DISC.edge, DISC.land);
export const discRim = (beyond: number): Spot => discPoint(-DISC.edge, DISC.half + beyond);
export const standSpot = (): Spot => on(C, R, along(TEE, 0.4 + Math.PI, 0.7));
export const cupSpot = (i: number): Spot => (i < CUPS.length ? on(C, R, CUPS[i]) : discPoint(-DISC.edge, DISC.cup));
export const gateShut = (t: number) => {
  const p = (t % GATE.period) / GATE.period;
  return p > GATE.open ? 1 : 0;
};
const lampsLit = (t: number, n: number) => {
  const p = (t % GATE.period) / GATE.period;
  return p < GATE.open ? Math.ceil(n * (1 - p / GATE.open)) : Math.floor((n * (p - GATE.open)) / (1 - GATE.open));
};
const gateLift = (t: number) => {
  const p = (t % GATE.period) / GATE.period;
  const k = p < GATE.open ? 0 : p < GATE.open + 0.08 ? (p - GATE.open) / 0.08 : p > 0.92 ? (1 - p) / 0.08 : 1;
  return k * k * (3 - 2 * k);
};

function pin(kit: Kit) {
  const { pole: h, thick, cloth: l } = LANDMARK;
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(thick, thick * 1.4, h, 6).translate(0, h / 2, 0), kit.glow("paper"));
  const cloth = new Mesh(faceted(new ConeGeometry(l * 0.42, l, 3).rotateZ(-Math.PI / 2).translate(l / 2, h - l * 0.42, 0)), kit.glow("berry"));
  g.add(pole, cloth);
  return { g, cloth };
}

function flag(kit: Kit) {
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(0.03, 0.03, 1.3, 4).translate(0, 0.65, 0), kit.glow("paper-dim"));
  const cloth = new Mesh(faceted(new ConeGeometry(0.22, 0.5, 3).rotateZ(-Math.PI / 2).translate(0.25, 1.15, 0)), kit.glow("berry"));
  g.add(pole, cloth);
  return { g, cloth };
}

export const divot: Planet = {
  id: "divot",
  name: "Divot",
  region: "open",
  center: C,
  size: R,
  build(b) {
    const planet = globe(b, { center: C, radius: R, tint: "go", floor: "seafoam", seed: 21.3 });
    const pad = on(C, R, HOME);
    const boarding = boardPad();
    const pads = [
      { at: pad.at, away: TEE.clone().sub(HOME) },
      { at: boarding.at, away: boarding.at.clone().sub(underDisc().at) },
    ];
    b.bloom({ id: "divot-home", pad, to: "wick:divot", tint: "seafoam" });
    b.bloom({ id: "divot-disc", pad: boarding, to: "divot:disc", tint: "gold", hidden: () => !onDisc() });
    b.spot("disc", discLanding());
    b.arrival(b.spot("pebbles", beside(C, R, toward(C, PEBBLES.center), 1.6)));
    b.spot("wick", beside(C, R, HOME, 1.6));
    b.spot("tee", standSpot());
    const piece = b.piece("divot", "Divot", cupSpot(2));
    const total = CUPS.length + 1;
    const sunk = Array.from({ length: total }, () => false);

    const plate = disc(b, { mid: DISC_MID, up: DISC.up, half: DISC.half, edge: DISC.edge, range: DISC.range, tint: "seafoam", rim: "go" });
    b.glint(discPoint(-DISC.edge, -1.2));
    b.glint(on(C, R, along(TEE, 1.5, 3)));

    const tee = shaded(b.kit, new CylinderGeometry(0.3, 0.34, 0.06, 7), "gold", 0.05, false);
    orient(tee, on(C, R, TEE), 0.01);
    const tee2 = shaded(b.kit, new CylinderGeometry(0.3, 0.34, 0.06, 7), "gold", 0.05, false);
    orient(tee2, discPoint(DISC.edge, -0.5), 0.01);
    b.add(tee, tee2);
    const flags = Array.from({ length: total }, (_, i) => {
      const spot = cupSpot(i);
      const cup = new Mesh(new CircleGeometry(LINE.hole, 8).rotateX(-Math.PI / 2), b.kit.glow("ink"));
      orient(cup, spot, 0.015);
      const f = flag(b.kit);
      orient(f.g, spot, 0, i);
      b.add(cup, f.g);
      return f;
    });

    const landmark = pin(b.kit);
    landmark.g.name = "divot-landmark";
    const landmarkSpot = on(C, R, LANDMARK.up);
    orient(landmark.g, landmarkSpot, -0.1);
    b.add(landmark.g);
    const landmarkBody = b.still(box(LANDMARK.thick * 2.8, LANDMARK.pole, LANDMARK.thick * 2.8), landmarkSpot.at.clone().addScaledVector(landmarkSpot.up, LANDMARK.pole / 2), frame(landmarkSpot.up));

    const board = sign(b.kit);
    const gnome = figure(b.kit, "cream", "ink", 0.06);
    gnome.position.set(-0.4, -0.25, 0);
    const first = leap(b.kit, "cream", [-0.4, -0.12], [-0.26, 0.06], null, 4);
    const second = leap(b.kit, "gold", [-0.26, 0.06], [-0.08, 0.26], [0.08, -0.1], 4);
    const presses = ([[-0.4, -0.1, "cream"], [-0.26, 0.11, "gold"]] as const).map(([x, y, tint]) => {
      const c = chevron(b.kit, tint, 0.11);
      c.position.set(x, y, 0.002);
      return c;
    });
    const mark = dot(b.kit, "paper", 0.075);
    mark.position.set(0.1, -0.24, 0);
    const rolls = arrow(b.kit, "berry", 0.26);
    rolls.position.set(0.2, -0.24, 0);
    board.face.add(gnome, first, second, ...presses, mark, rolls);
    board.face.name = "divot-sign-picture";
    const rear = board.face.clone();
    rear.position.z = -board.face.position.z;
    rear.rotation.y = Math.PI;
    board.group.add(rear);
    const post = signSpot();
    const toTee = on(C, R, TEE).at.sub(post.at).projectOnPlane(post.up).applyQuaternion(frame(post.up).invert());
    orient(board.group, post, 0, Math.atan2(toTee.x, toTee.z));
    b.add(board.group);
    const pole = SIGN.post + SIGN.tall / 2;
    const postAt = new Vector3(0, pole / 2, -SIGN.deep / 2 - 0.06).applyQuaternion(board.group.quaternion).add(board.group.position);
    const postBody = b.still(box(0.14, pole, 0.14), postAt, board.group.quaternion);

    const glow = (tint: string, opacity: number) => new MeshBasicMaterial({ color: color(tint), transparent: true, opacity, depthWrite: false });
    const under = cupSpot(CUPS.length);
    const across = perpendicular(under.up);
    const motes = Array.from({ length: CUE.motes }, (_, i) => {
      const m = new Mesh(faceted(new OctahedronGeometry(0.06, 0)), b.kit.glow("gold"));
      return { m, phase: i / CUE.motes, out: rotateDir(across, under.up, i * 2.4).multiplyScalar(0.15 + (i % 3) * 0.12) };
    });
    const hop = new Mesh(new IcosahedronGeometry(BALL.radius * 0.8, 1), b.kit.glow("cream"));
    hop.visible = false;
    const streakMat = glow("cream", 0);
    const streak = new Mesh(new ConeGeometry(BALL.radius * 0.9, 1, 6).translate(0, 0.5, 0), streakMat);
    streak.visible = false;
    b.add(hop, streak, ...motes.map((x) => x.m));
    const liftUp = boarding.up.clone();
    const liftAcross = perpendicular(liftUp);
    const lift = new Group();
    lift.name = "divot-lift";
    const lifts = Array.from({ length: LIFT.motes }, (_, i) => {
      const m = new Mesh(faceted(new OctahedronGeometry(LIFT.size, 0)), b.kit.glow("gold"));
      lift.add(m);
      return { m, phase: i / LIFT.motes, out: rotateDir(liftAcross, liftUp, i * 2.4) };
    });
    b.add(lift);
    let hopT = -1;
    const hopFrom = new Vector3();
    const hopTo = new Vector3();
    const hopUp = new Vector3();
    let struckT = -1;
    let wasShut = 0;
    let wasLit = 0;

    const cup1 = cupSpot(1);
    const mouth = toward(cup1.at, on(C, R, TEE).at).projectOnPlane(cup1.up).normalize();
    const wallQ = (a: number) => frame(cup1.up, 0).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a));
    const localMouth = mouth.clone().applyQuaternion(frame(cup1.up).invert());
    const mouthA = Math.atan2(localMouth.x, localMouth.z);
    const gateQ = wallQ(mouthA);
    orient(flags[1].g, cup1, 0, Math.atan2(-localMouth.z, localMouth.x));
    for (const side of [-1, 1]) {
      const q = wallQ(mouthA + side * (Math.PI / 4 + 0.09));
      const at = cup1.at.clone().addScaledVector(new Vector3(0, 0, 1).applyQuaternion(q), GATE.radius);
      const post = shaded(b.kit, new CylinderGeometry(0.07, 0.08, 1.05, 6).translate(0, 0.42, 0), "gold", 0.05);
      post.position.copy(at);
      post.quaternion.copy(q);
      const cap = new Mesh(faceted(new OctahedronGeometry(0.11, 0)), b.kit.glow("gold"));
      cap.position.copy(at).addScaledVector(cup1.up, 1.02);
      b.add(post, cap);
    }
    const mat = shaded(b.kit, new BoxGeometry(GATE.width + 0.2, 0.03, 0.4), "gold", 0.04, false);
    const matAt = GATE.radius + 0.34;
    mat.position.copy(cup1.at).addScaledVector(mouth, matAt).addScaledVector(cup1.up, -(R - Math.sqrt(R * R - matAt * matAt)) + 0.01);
    mat.quaternion.copy(gateQ);
    b.add(mat);
    const lamps: Mesh[] = [];
    const walls: Body[] = [];
    for (let k = 0; k < 7; k++) {
      const a = mouthA + Math.PI / 4 + 0.08 + ((Math.PI * 1.5 - 0.16) * (k + 0.5)) / 7;
      const q = wallQ(a);
      const at = cup1.at.clone().addScaledVector(new Vector3(0, 0, 1).applyQuaternion(q), GATE.radius).addScaledVector(cup1.up, GATE.wall / 2 - 0.05);
      walls.push(b.still(box(0.78, GATE.wall, 0.16), at, q));
      const m = shaded(b.kit, new BoxGeometry(0.78, GATE.wall, 0.16), k % 2 ? "paper-dim" : "cream", 0.06);
      m.position.copy(at);
      m.quaternion.copy(q);
      const lamp = new Mesh(new BoxGeometry(0.8, 0.16, 0.2), b.kit.glow("gold"));
      lamp.position.copy(at).addScaledVector(cup1.up, GATE.wall / 2 - 0.07);
      lamp.quaternion.copy(q);
      lamps.push(lamp);
      b.add(m, lamp);
    }
    const sag = R - Math.sqrt(R * R - (GATE.radius + 0.08) ** 2);
    const gateDown = cup1.at.clone().addScaledVector(mouth, GATE.radius).addScaledVector(cup1.up, -GATE.wall / 2 - sag - 0.02);
    const gateAt = (t: number, out: Vector3) => out.copy(gateDown).addScaledVector(cup1.up, gateLift(t) * (GATE.wall + sag));
    const gate = b.body({ shape: box(GATE.width, GATE.wall, 0.16), kind: "kinematic", position: gateAt(0, new Vector3()), quaternion: gateQ, friction: 0.6, restitution: 0.3, grabbable: false, name: "divot-gate" });
    const gateMesh = shaded(b.kit, new BoxGeometry(GATE.width, GATE.wall, 0.16), "berry", 0.06);
    b.add(gateMesh);
    b.world.bind(gate, gateMesh);

    const mesh = shaded(b.kit, new IcosahedronGeometry(BALL.radius, 1), "paper", 0.04);
    b.add(mesh);
    const ball: Body = b.body({ shape: sphere(BALL.radius), mass: BALL.mass, position: teeSpot().at, friction: 0.5, restitution: 0.3, angularDamping: 0.3, grabbable: false, name: "divot-ball" });
    b.world.bind(ball, mesh);
    for (const part of [b.character.body, b.character.legs]) b.world.ignorePair(ball, part);
    b.character.setIgnored(ball, true);
    b.dispose(() => b.character.setIgnored(ball, false));
    const onDisc = () => sunk.slice(0, CUPS.length).every(Boolean);
    const live: Roll = { clearing: false, lost: 0 };
    let putts = 0;
    let rolling = false;
    let still = 0;
    let sinking = -1;
    let back = -1;
    const home = () => {
      back = -1;
      rolling = false;
      live.clearing = false;
      ball.teleport((onDisc() ? discTee() : teeSpot()).at, ball.quaternion);
      ball.velocity.set(0, 0, 0);
      ball.angular.set(0, 0, 0);
      live.lost = 0;
      sinking = -1;
      mesh.visible = true;
    };
    home();

    const up = new Vector3();
    const dirn = new Vector3();
    const scratch = new Vector3();
    const hopCue = (from: Vector3, to: Spot) => {
      hopFrom.copy(from);
      hopTo.copy(to.at);
      hopUp.copy(to.up);
      hopT = 0;
    };
    const comeBack = () => {
      const from = ball.position.clone();
      home();
      hopCue(from, onDisc() ? discTee() : teeSpot());
      mesh.visible = false;
      back = 0;
    };
    const launch = (speed: number, aim: Vector3, out: Vector3) => {
      b.world.gravityAt(ball.position, up).negate().normalize();
      dirn.copy(aim).projectOnPlane(up);
      if (dirn.length() < BALL.radius) dirn.copy(b.character.heading(new Vector3())).projectOnPlane(up);
      return out.copy(dirn.normalize()).multiplyScalar(speed).addScaledVector(up, HIT.lift);
    };
    const strike = (speed: number, aim: Vector3) => {
      live.clearing = false;
      ball.wake();
      launch(speed, aim, ball.velocity);
      struckT = 0;
      rolling = true;
      still = 0;
      if (speed === HIT.spin) putts++;
      b.note(`divot:hit:${speed === HIT.pound ? "drive" : "putt"}`);
    };
    const reach = () => {
      const rel = scratch.copy(b.character.feet).sub(ball.position);
      const height = rel.dot(b.character.up);
      return height < HIT.hover && rel.projectOnPlane(b.character.up).length() < HIT.reach;
    };
    const lookDown = new Vector3();
    const ballUp = new Vector3();
    const surface = (p: Vector3, up: Vector3, lift: number) =>
      b.world.raycast(lookDown.copy(p).addScaledVector(up, lift), scratch.copy(up).negate(), lift + HIT.stand, (s) => s === planet.body || s === plate.body)?.body ?? null;
    const besideBall = () => {
      const c = b.character;
      const height = scratch.copy(c.feet).sub(ball.position).dot(c.up) + BALL.radius;
      if (Math.abs(height) >= HIT.stand || !reach()) return false;
      const under = surface(ball.position, b.world.gravityAt(ball.position, ballUp).negate().normalize(), 0);
      return !!under && surface(c.feet, c.up, HIT.stand) === under;
    };
    let standing = false;
    let takeoff = false;
    const ready = () => (b.character.grounded ? standing : takeoff && reach());
    const off = b.moves.on((e) => {
      const from = takeoff;
      takeoff = e.kind === "jump" && besideBall();
      if (sinking >= 0 || back >= 0) return;
      if (e.kind === "spin" && from && reach()) strike(HIT.spin, b.character.heading(new Vector3()));
      if (e.kind === "slam" && ball.position.distanceTo(b.character.feet) < HIT.reach + 0.3) strike(HIT.pound, ball.position.clone().sub(e.point));
    });
    b.dispose(off);

    const sink = (i: number) => {
      sunk[i] = true;
      sinking = 0;
      putt.forget();
      b.note(`divot:cup:${i}`);
      if (i < CUPS.length && onDisc()) hopCue(cupSpot(i).at, discTee());
      if (sunk.every(Boolean)) {
        piece.done();
        hopCue(cupSpot(i).at, teeSpot());
      }
    };
    const roll = (ball: Body, s: Roll, h: number) => {
      const d = ball.position.distanceTo(C);
      const felt = probe(plate.field, ball.position, scratch);
      if (d < R + BALL.radius + 0.12) {
        ball.velocity.multiplyScalar(1 - HIT.roll * h);
        const ground = scratch.copy(ball.position).sub(C).setLength(R).add(C);
        const near = pads.find((p) => ground.distanceTo(p.at) < ON_BLOOM + BALL.radius);
        const speed = ball.velocity.length();
        if (near) {
          if (speed < HIT.clear) {
            const off = ground.sub(near.at);
            b.world.gravityAt(ball.position, up).negate().normalize();
            off.projectOnPlane(up);
            if (off.lengthSq() < 1e-6) off.copy(near.away).projectOnPlane(up);
            ball.wake();
            ball.velocity.copy(off.normalize()).multiplyScalar(HIT.clear);
            s.clearing = true;
          }
        } else if (s.clearing) {
          ball.velocity.multiplyScalar(0.8);
          if (speed < 0.05) s.clearing = false;
        }
      } else if (felt >= 0 && felt < BALL.radius + 0.12) ball.velocity.multiplyScalar(1 - HIT.felt * h);
      const astray = onDisc() ? felt < 0 : d > R + 10;
      s.lost = astray ? s.lost + h : 0;
      if (s.lost > (onDisc() ? HIT.astray : HIT.lost)) return ROLL.lost;
      for (let i = 0; i < total; i++) {
        if (sunk[i] || (i === CUPS.length) !== onDisc()) continue;
        const spot = cupSpot(i);
        const at = spot.at.addScaledVector(spot.up, BALL.radius);
        if (ball.position.distanceTo(at) > HIT.sink || ball.velocity.length() > HIT.slow) continue;
        return i;
      }
      return ROLL.none;
    };
    const gatePos = new Vector3();
    let now = 0;
    b.step(({ h, t }) => {
      now = t;
      standing = b.character.grounded && besideBall();
      gate.drive(gateAt(t, gatePos), gateQ, h);
      const shut = gateShut(t);
      const lit = lampsLit(t, lamps.length);
      if (!sunk[1] && b.character.feet.distanceTo(C) < R + 6) {
        if (wasShut && !shut) b.note("divot:gate");
        else if (shut && lit > wasLit) b.note("divot:lamp");
      }
      wasShut = shut;
      wasLit = lit;
      if (sinking >= 0) {
        sinking += h;
        if (sinking > 0.5) {
          if (sunk.every(Boolean)) sunk.fill(false);
          home();
        }
        return;
      }
      if (back >= 0) {
        back += h;
        ball.velocity.set(0, 0, 0);
        if (back < CUE.hop) return;
        back = -1;
        mesh.visible = true;
      }
      const r = roll(ball, live, h);
      if (rolling) {
        still = ball.velocity.length() < LINE.slow ? still + h : 0;
        rolling = still < LINE.rest;
      }
      if (r === ROLL.lost) comeBack();
      else if (r >= 0) sink(r);
    });
    b.reset(home);

    const putt = createPutt({ world: b.world, ball, solids: [planet.body, plate.body, postBody, landmarkBody, ...walls], gate, gateAt, gateQ, lift: gateLift, period: GATE.period, near: gateDown.clone().addScaledVector(cup1.up, (GATE.wall + sag) / 2), reach: new Vector3(GATE.width / 2, GATE.wall + sag / 2, 0.08), size: new Vector3(GATE.width / 2, GATE.wall / 2, 0.08), roll });
    const line = createPuttView();
    b.add(line.group);
    b.dispose(line.dispose);
    const heading = new Vector3();
    const shot = new Vector3();
    const cost = { sum: 0, frames: 0, peak: 0, steps: 0, most: 0, at: 0 };
    let shown = false;
    const hideLine = () => {
      line.hide();
      shown = false;
    };
    b.reset(() => {
      putt.forget();
      hideLine();
    });
    b.ghost(() => shown);
    const rollWatch = { at: mesh.position, ahead: ball.velocity };
    const aimWatch = { at: mesh.position, ahead: heading };
    b.watch(() => (rolling ? rollWatch : shown ? aimWatch : null));
    const drawLine = (eye: Vector3) => {
      if (sinking >= 0 || back >= 0 || ball.velocity.lengthSq() > LINE.slow ** 2 || !ready()) return hideLine();
      const started = performance.now();
      launch(HIT.spin, b.character.heading(heading), shot);
      if (putt.moved()) putt.forget();
      putt.plan(shot, now);
      const path = putt.path;
      if (path) {
        const cup = putt.cup >= 0 ? cupSpot(putt.cup) : null;
        line.show(path, cup && { at: cup.at.addScaledVector(cup.up, 0.03), up: cup.up, radius: LINE.hole }, eye, GLOBE);
      } else line.hide();
      shown = !!path;
      const ms = performance.now() - started;
      cost.sum += ms;
      cost.frames++;
      if (ms > cost.peak) cost.at = putt.steps;
      cost.peak = Math.max(cost.peak, ms);
      cost.steps += putt.steps;
      cost.most = Math.max(cost.most, putt.steps);
    };
    const to = new Vector3();
    const UP = new Vector3(0, 1, 0);
    b.frame((dt, t, eye) => {
      for (const x of motes) {
        const k = b.reduced ? x.phase : (x.phase + t / CUE.fall) % 1;
        x.m.visible = !sunk[CUPS.length];
        x.m.position.copy(under.at).addScaledVector(under.up, 0.1 + k * CUE.shaft).addScaledVector(x.out, 0.4 + k);
        x.m.scale.setScalar(1 - k * 0.7);
      }
      lift.visible = onDisc() && !sunk[CUPS.length] && b.character.feet.distanceTo(DISC_MID) > DISC.half + 0.5;
      if (lift.visible)
        for (const x of lifts) {
          const k = b.reduced ? x.phase : (x.phase + t / LIFT.period) % 1;
          x.m.position.copy(boarding.at).addScaledVector(liftUp, 0.2 + k * LIFT.rise).addScaledVector(x.out, LIFT.spin * (1 - k * 0.6));
          x.m.scale.setScalar(1 - k * 0.5);
        }
      if (hopT >= 0) {
        hopT += dt;
        const k = Math.min(1, hopT / CUE.hop);
        hop.visible = k < 1;
        hop.position.lerpVectors(hopFrom, hopTo, k).addScaledVector(hopUp, Math.sin(Math.PI * k) * 2.2);
        if (k >= 1) hopT = -1;
      }
      if (struckT >= 0) {
        struckT += dt;
        const k = struckT / CUE.streak;
        const speed = ball.velocity.length();
        streak.visible = k < 1 && speed > 1;
        if (streak.visible) {
          streak.position.copy(ball.position);
          streak.quaternion.setFromUnitVectors(UP, to.copy(ball.velocity).negate().normalize());
          streak.scale.set(1, Math.min(1.4, speed * 0.22), 1);
          streakMat.opacity = 0.7 * (1 - k);
        } else struckT = -1;
      }
      const lit = lampsLit(now, lamps.length);
      lamps.forEach((l, k) => (l.visible = !sunk[1] && k < lit));
      landmark.cloth.rotation.y = b.reduced ? 0 : Math.sin(t * 1.3) * 0.2;
      flags.forEach((f, i) => {
        f.cloth.rotation.y = b.reduced ? 0 : Math.sin(t * 2 + i) * 0.25;
        f.cloth.scale.setScalar(sunk[i] ? 1.25 : 1);
        f.cloth.material = b.kit.glow(sunk[i] ? "gold" : "berry");
      });
      if (sinking >= 0) mesh.scale.setScalar(Math.max(0.01, 1 - sinking * 2));
      else mesh.scale.setScalar(1);
      drawLine(eye);
    });
    const lineStatus = () => {
      const path = shown ? putt.path : null;
      return {
        divotLine: path ? (!path.whole ? "part" : putt.cup >= 0 ? `cup${putt.cup}` : "rest") : "",
        divotLineEnd: path ? path.end.toArray().map((x) => x.toFixed(2)).join(" ") : "",
        divotLineMs: cost.frames ? (cost.sum / cost.frames).toFixed(3) : "",
        divotLinePeak: cost.peak.toFixed(2),
        divotLineFrames: cost.frames,
        divotLineSteps: cost.frames ? (cost.steps / cost.frames).toFixed(2) : "",
        divotLineStepPeak: cost.most,
        divotLinePeakSteps: cost.at,
      };
    };
    b.status(() => ({ divotSunk: sunk.filter(Boolean).length, divotBall: ball.position.distanceTo(C) - R, divotGate: gateShut(now), divotAt: ball.position.toArray().map((x) => x.toFixed(2)).join(" "), divotCups: sunk.map(Number).join(""), divotBack: back >= 0 ? 1 : 0, divotPutts: putts, divotWatch: rolling ? "roll" : shown ? "aim" : "", divotGold: flags.filter((f) => f.cloth.material === b.kit.glow("gold")).length, ...lineStatus() }));
  },
};
