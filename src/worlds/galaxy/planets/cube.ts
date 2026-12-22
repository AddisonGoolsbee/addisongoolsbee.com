import { AdditiveBlending, Box3, BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector3, type Object3D } from "three";
import { color } from "../../../engine/style";
import { box, convexGeometry, zone, type Zone } from "../../../engine/physics3d";
import { pocket } from "../../../pocket";
import { registerSky } from "../../../pocket/sky";
import { Y, orient, shaded, type Kit } from "../kit/art";
import { THORN, axesOf, plate, slabMesh, thorns, type Switch } from "../kit/b-parts";
import { G, frame, lift, toward } from "../kit/place";
import type { Builder, Planet, Spot } from "../kit/types";
import { CUBE, HOOP, WICK } from "../layout";

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
export const CUBE_ZONE = { range: 6.5, round: 1.2, column: 13 };
export const PILLAR = { side: 1.6, high: 1.8 };
export const TOWER = { side: 2.2, high: 3.4 };
export const SWEEP = { hub: 1.1, high: 1, reach: 4.7, beam: 0.36, lift: 0.3, period: 4.2 };
export const DIE = { half: 1.3, round: 0.5, range: 1.6, gap: 5.8, orbit: 2, period: 8 };
export const CAGE = { half: 1.3, high: 2.6 };
export const LANE = { step: 1 };
export const TALLY = { at: [1.2, 2.6] as [number, number], post: 0.9, model: 0.8, lamp: 0.19, gap: 0.42 };
export const BEAM = { high: 7, radius: 0.07, opacity: 0.4 };
export const ARRIVAL: [number, number] = [0.6, -2.6];
export const FACING: [number, number] = [3, 2];

export function faceToward(d: Vector3, skip: Vector3[] = []) {
  let best = AXES[0].clone();
  let score = -Infinity;
  for (const a of AXES)
    for (const s of [1, -1]) {
      const n = a.clone().multiplyScalar(s);
      if (skip.some((k) => k.dot(n) > 0.5)) continue;
      const dd = n.dot(d);
      if (dd > score) {
        score = dd;
        best = n;
      }
    }
  return best;
}

export const ARRIVE = faceToward(toward(CUBE.center, WICK.center).add(new Vector3(0, 0.4, 0)));
export const ONWARD = faceToward(toward(CUBE.center, HOOP.center), [ARRIVE]);
export const TOP = faceToward(Y, [ARRIVE, ONWARD]);
export const BOTTOM = TOP.clone().negate();
export const SWEEPER = faceToward(new Vector3(0, 0, 1), [ARRIVE, ONWARD, TOP, BOTTOM]);
export const THORNY = SWEEPER.clone().negate();
export const SAFE_PATH: [Vector3, number, number][] = [
  [ARRIVE, 2.9, 1.4],
  [ARRIVE, 3.8, 1.4],
  [ARRIVE, 4.65, 1.4],
  [TOP, 4.4, -1.4],
  [TOP, 3.5, -1.4],
];

export const onCube = (n: Vector3, a = 0, b = 0, h = 0): Spot => {
  const { u, v } = axesOf(n);
  return { at: CUBE.center.clone().addScaledVector(n, CUBE.half + h).addScaledVector(u, a).addScaledVector(v, b), up: n.clone() };
};

export const cubeZone = () => zone.box(CUBE.center, new Vector3(CUBE.half, CUBE.half, CUBE.half), { g: G, range: CUBE_ZONE.range, round: CUBE_ZONE.round, name: "cube" });

export const PILLAR_AT: [number, number] = [0, 0];

export const dieCenter = (t: number, out = new Vector3()) => {
  const { u, v } = axesOf(TOP);
  const a = (t / DIE.period) * Math.PI * 2;
  return out
    .copy(CUBE.center)
    .addScaledVector(TOP, CUBE.half + PILLAR.high + DIE.gap + DIE.half)
    .addScaledVector(u, PILLAR_AT[0] + DIE.orbit * (Math.cos(a) - 1))
    .addScaledVector(v, PILLAR_AT[1] + DIE.orbit * Math.sin(a));
};

export const LANE_CELLS: [number, number][] = [
  [-4, 3],
  [-3, 3],
  [-2, 3],
  [-2, 2],
  [-2, 1],
  [-1, 1],
  [0, 1],
  [1, 1],
  [2, 1],
  [2, 0],
  [2, -1],
  [1, -1],
  [0, -1],
  [0, 0],
];

export const laneSpot = (i: number, j: number) => onCube(THORNY, i * LANE.step, j * LANE.step);

function squareRoot(kit: Kit) {
  const g = new Group();
  const bits: [number, number, number, number, number, number][] = [
    [0.12, 0.34, 0.12, 0, 0.17, 0],
    [0.3, 0.1, 0.1, 0.14, 0.32, 0],
    [0.09, 0.22, 0.09, 0.26, 0.45, 0],
    [0.08, 0.08, 0.24, 0, 0.05, 0.12],
  ];
  for (const [w, h, d, x, y, z] of bits) {
    const m = shaded(kit, new BoxGeometry(w, h, d), "#b07a45", 0.12);
    m.position.set(x, y, z);
    g.add(m);
  }
  const leaf = shaded(kit, new OctahedronGeometry(0.09, 0).scale(1.4, 0.4, 0.8), "go", 0.05, false);
  leaf.position.set(0.3, 0.6, 0);
  g.add(leaf);
  return g;
}

function block(b: Builder, n: Vector3, a: number, c: number, side: number, high: number, tint: string) {
  const base = onCube(n, a, c);
  b.still(box(side, high, side), lift(base, high / 2).at, frame(n));
  const mesh = slabMesh(b, side, high, side, tint, "paper");
  orient(mesh, lift(base, high / 2));
  b.add(mesh);
  return lift(base, high);
}

const spin = new Quaternion();
export const armAt = (t: number, out = new Vector3(), turn = new Quaternion()) => {
  turn.setFromUnitVectors(Y, SWEEPER).multiply(spin.setFromAxisAngle(Y, (t / SWEEP.period) * Math.PI * 2));
  return out.set(1, 0, 0).applyQuaternion(turn);
};

function sweeper(b: Builder) {
  const n = SWEEPER;
  const base = onCube(n);
  const hub = new CylinderGeometry(SWEEP.hub, SWEEP.hub + 0.1, SWEEP.high, 8);
  b.still(convexGeometry(hub).shape, lift(base, SWEEP.high / 2).at, frame(n));
  const drum = shaded(b.kit, hub.translate(0, SWEEP.high / 2, 0), "dusk", 0.06);
  orient(drum, base);
  const arms = new Group();
  for (const s of [1, -1]) arms.add(new Mesh(new BoxGeometry(SWEEP.reach - SWEEP.hub, 0.22, SWEEP.beam).translate((s * (SWEEP.reach + SWEEP.hub)) / 2, 0, 0), b.kit.glow("berry")));
  b.add(drum, arms);
  const turn = new Quaternion();
  const arm = new Vector3();
  armAt(0, arm, turn);
  b.step(({ t }) => armAt(t, arm, turn));
  b.frame(() => {
    arms.position.copy(base.at).addScaledVector(n, SWEEP.lift);
    arms.quaternion.copy(turn);
  });
  const d = new Vector3();
  b.hazard({
    kind: "sweeper",
    at: base.at.clone(),
    radius: SWEEP.reach,
    hit: (feet) => {
      d.subVectors(feet, base.at);
      const h = d.dot(n);
      if (h < -0.2 || h > SWEEP.lift + 0.35) return false;
      d.projectOnPlane(n);
      const along = Math.abs(d.dot(arm));
      if (along < SWEEP.hub || along > SWEEP.reach + 0.3) return false;
      return d.addScaledVector(arm, -d.dot(arm)).length() < SWEEP.beam / 2 + 0.3;
    },
    looks: () => "a bar sweeping round a drum",
  });
  return lift(base, SWEEP.high);
}

function die(b: Builder) {
  const start = dieCenter(0);
  const s = DIE.half * 2;
  const body = b.body({ shape: box(s, s, s), kind: "kinematic", position: start, friction: 0.9, restitution: 0.05, grabbable: false, name: "cube-die" });
  const group = new Group();
  group.add(shaded(b.kit, new BoxGeometry(s, s, s, 2, 2, 2), "gold", 0.08));
  const pip = new OctahedronGeometry(0.13, 0);
  for (const n of [ARRIVE, ONWARD, SWEEPER, THORNY, BOTTOM]) {
    const { u, v } = axesOf(n);
    for (let i = -1; i <= 1; i++) {
      const m = new Mesh(pip, b.kit.glow("night"));
      m.position.copy(n).multiplyScalar(DIE.half + 0.03).addScaledVector(u, i * 0.6).addScaledVector(v, i * 0.6);
      group.add(m);
    }
  }
  b.add(group);
  b.world.bind(body, group);
  const field = b.zone(zone.box(start.clone(), new Vector3(DIE.half, DIE.half, DIE.half), { g: G, range: DIE.range, round: DIE.round, name: "cube" }));
  const next = new Vector3();
  b.step(({ h, t }) => {
    field.center.copy(body.position);
    body.drive(dieCenter(t + h, next), body.quaternion, h);
  });
  return { body, object: group, field };
}

function beamOver(b: Builder, spot: Spot, parent?: Object3D) {
  const beam = new Mesh(new CylinderGeometry(BEAM.radius, BEAM.radius, BEAM.high, 6).translate(0, BEAM.high / 2, 0), new MeshBasicMaterial({ color: color("plum"), transparent: true, opacity: BEAM.opacity, blending: AdditiveBlending, depthWrite: false }));
  beam.name = "cube-beam";
  orient(beam, spot);
  if (parent) parent.add(beam);
  else b.add(beam);
  return beam;
}

function tally(b: Builder, pads: Spot[]) {
  const base = onCube(ARRIVE, ...TALLY.at);
  b.still(box(0.24, TALLY.post, 0.24), lift(base, TALLY.post / 2).at, frame(ARRIVE), { name: "cube-tally" });
  const post = shaded(b.kit, new CylinderGeometry(0.1, 0.16, TALLY.post, 6).translate(0, TALLY.post / 2, 0), "dusk", 0.05);
  orient(post, base);
  const k = TALLY.model / (CUBE.half * 2);
  const mid = lift(base, TALLY.post + TALLY.model / 2 + 0.05).at;
  const model = new Group();
  model.position.copy(mid);
  model.add(shaded(b.kit, new BoxGeometry(TALLY.model, TALLY.model, TALLY.model), "cream", 0.06));
  const dots = pads.map((p) => {
    const m = new Mesh(new CylinderGeometry(0.07, 0.07, 0.03, 8), b.kit.glow("plum"));
    const at = p.at.clone().sub(CUBE.center).multiplyScalar(k);
    orient(m, { at, up: p.up }, 0.01);
    model.add(m);
    return m;
  });
  const lamps: Mesh[] = [];
  const row = new Group();
  row.name = "cube-tally-lamps";
  const lampGeo = new OctahedronGeometry(TALLY.lamp, 0);
  const across = onCube(ARRIVE, ...FACING).at.sub(onCube(ARRIVE, ...ARRIVAL).at).cross(ARRIVE).normalize();
  for (let i = 0; i < pads.length; i++) {
    const m = new Mesh(lampGeo, b.kit.glow("plum"));
    m.position.copy(mid).addScaledVector(ARRIVE, TALLY.model / 2 + 0.32).addScaledVector(across, (i - (pads.length - 1) / 2) * TALLY.gap);
    lamps.push(m);
    row.add(m);
  }
  b.add(post, model, row);
  return { model, dots, lamps, k };
}

function safePath(b: Builder) {
  const geo = new BoxGeometry(0.7, 0.03, 0.7);
  for (const [i, t] of SAFE_PATH.map(([n, a, c]) => onCube(n, a, c)).entries()) {
    const m = new Mesh(geo, b.kit.glow("seafoam"));
    orient(m, t, 0.015, i * 0.3);
    b.add(m);
  }
}

export const cube: Planet = {
  id: "cube",
  name: "The Cube",
  region: "hoop",
  center: CUBE.center,
  size: CUBE.half * 1.8,
  *build(b) {
    registerSky(pocket);
    const C = CUBE.center;
    const H = CUBE.half;
    const mine: Zone[] = [b.zone(cubeZone())];
    const { u, v } = axesOf(TOP);
    const lo = C.clone().addScaledVector(TOP, H);
    const column = new Box3().setFromPoints([lo.clone().addScaledVector(u, H).addScaledVector(v, H), lo.clone().addScaledVector(u, -H).addScaledVector(v, -H), C.clone().addScaledVector(TOP, H + CUBE_ZONE.column)]);
    mine.push(b.zone(zone.box(C, new Vector3(H, H, H), { g: G, range: CUBE_ZONE.column, round: CUBE_ZONE.round, region: column, name: "cube" })));
    b.still(box(H * 2, H * 2, H * 2), C);
    const mesh = shaded(b.kit, new BoxGeometry(H * 2, H * 2, H * 2, 5, 5, 5), "cream", 0.09);
    mesh.position.copy(C);
    b.add(mesh);
    yield;

    const switches: Switch[] = [];
    const lamps: Mesh[] = [];
    let open = b.lit("cube");
    const cageAt = onCube(ONWARD);
    const cage = new Group();
    const bars = new CylinderGeometry(0.07, 0.07, CAGE.high, 5).translate(0, CAGE.high / 2, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const m = new Mesh(bars, b.kit.lit);
      m.position.set(Math.cos(a) * CAGE.half, 0, Math.sin(a) * CAGE.half);
      cage.add(m);
    }
    cage.add(shaded(b.kit, new CylinderGeometry(CAGE.half + 0.15, CAGE.half + 0.15, 0.16, 12).translate(0, CAGE.high, 0), "dusk", 0.05));
    const lampGeo = new OctahedronGeometry(0.3, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const m = new Mesh(lampGeo, b.kit.glow("plum"));
      m.position.set(Math.cos(a) * (CAGE.half + 0.15), CAGE.high + 0.4, Math.sin(a) * (CAGE.half + 0.15));
      lamps.push(m);
      cage.add(m);
    }
    orient(cage, cageAt);
    b.add(cage);
    const cageBody = b.still(box(CAGE.half * 2, CAGE.high, CAGE.half * 2), lift(cageAt, CAGE.high / 2).at, frame(ONWARD), { name: "cube-cage" });
    if (open) b.world.remove(cageBody);
    let lower = open ? 1 : 0;
    yield;

    const pads: Spot[] = [];
    const beams: Mesh[] = [];
    let board: ReturnType<typeof tally> | null = null;
    const count = () => switches.filter((s) => s.pressed).length;
    const show = () => {
      const lit = (i: number) => (open || i < count() ? "gold" : "plum");
      lamps.forEach((m, i) => (m.material = b.kit.glow(lit(i))));
      board?.lamps.forEach((m, i) => (m.material = b.kit.glow(lit(i))));
      switches.forEach((s, i) => {
        if (board) board.dots[i].material = b.kit.glow(open || s.pressed ? "gold" : "plum");
        beams[i].visible = !open && !s.pressed;
      });
    };
    const press = () => {
      show();
      if (open || count() < switches.length) return;
      open = true;
      b.world.remove(cageBody);
      b.note("cube:open");
    };
    const add = (s: Spot) => {
      switches.push(plate(b, s, press));
      pads.push(s);
      beams.push(beamOver(b, s));
    };

    b.arrival(b.spot("wick", onCube(ARRIVE, ...ARRIVAL)), onCube(ARRIVE, ...FACING).at);
    safePath(b);
    b.bloom({ id: "cube-home", pad: onCube(ARRIVE, -2.6, 2.6), to: "wick:cube", tint: "seafoam" });
    b.jug(onCube(ARRIVE, -3.4, -3.2), 0.5, true);
    add(onCube(ARRIVE, 1.8, 1.4));

    add(sweeper(b));
    b.glint(onCube(SWEEPER, 3, -3));
    yield;

    const path = new Set(LANE_CELLS.map(([i, j]) => `${i},${j}`));
    const beds: Spot[] = [];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (!path.has(`${i},${j}`)) beds.push(laneSpot(i, j));
    const bed = thorns(b, beds, LANE.step / 2, b.kit.lit, () => lane.pressed);
    const lane = plate(b, laneSpot(0, 0), press);
    switches.push(lane);
    pads.push(laneSpot(0, 0));
    beams.push(beamOver(b, laneSpot(0, 0)));
    let sunk = 0;
    b.frame((dt) => {
      sunk += ((lane.pressed ? 1 : 0) - sunk) * Math.min(1, dt * 3);
      bed.position.copy(THORNY).multiplyScalar(-THORN.high * sunk);
    });
    b.glint(laneSpot(2, -1));
    yield;

    add(block(b, BOTTOM, 0, 0, TOWER.side, TOWER.high, "plum"));
    b.glint(lift(onCube(BOTTOM, 0, 0, TOWER.high), 1.4));

    add(block(b, TOP, PILLAR_AT[0], PILLAR_AT[1], PILLAR.side, PILLAR.high, "seafoam"));
    b.checkpoint(onCube(TOP, -3, 3));
    yield;
    const carrier = die(b);
    mine.push(carrier.field);
    const diePad = { at: TOP.clone().multiplyScalar(DIE.half), up: TOP.clone() };
    switches.push(plate(b, diePad, press, { size: 1, carrier }));
    beams.push(beamOver(b, diePad, carrier.object));
    board = tally(b, [...pads, { at: dieCenter(0).addScaledVector(TOP, DIE.half), up: TOP.clone() }]);
    const tiny = shaded(b.kit, new BoxGeometry(DIE.half * 2 * board.k, DIE.half * 2 * board.k, DIE.half * 2 * board.k), "gold", 0.05, false);
    board.model.add(tiny);
    const dieDot = board.dots[5];
    const at = new Vector3();
    b.step(({ t }) => {
      dieCenter(t, at).sub(CUBE.center).multiplyScalar(board!.k);
      tiny.position.copy(at);
      dieDot.position.copy(at).addScaledVector(TOP, DIE.half * board!.k + 0.01);
    });
    b.glint(onCube(TOP, PILLAR_AT[0], PILLAR_AT[1], PILLAR.high + 2.9));
    show();

    b.beacon("cube", "The Cube", cageAt, { locked: () => !open });
    b.bloom({ id: "cube-on", pad: onCube(TOP, -3.3, -3.3), to: "hoop:cube", tint: "berry", time: 4.4 });
    b.spot("hoop", onCube(ONWARD, 3, 1.2));
    b.find("sky-root", "Square root", squareRoot(b.kit), onCube(ONWARD, -3.2, -3));

    b.step(() => {
      const c = b.character;
      const z = b.world.zoneAt(c.body.position);
      if (open || !count() || !c.grounded || mine.some((m) => m === z)) return;
      switches.forEach((s) => s.set(false));
      show();
    });
    b.frame((dt) => {
      lower += ((open ? 1 : 0) - lower) * Math.min(1, dt * 2.5);
      cage.scale.set(1, Math.max(0.02, 1 - lower), 1);
      cage.visible = lower < 0.97;
    });
    b.status(() => ({ cubeSwitches: count(), cubeOpen: open }));
  },
};
