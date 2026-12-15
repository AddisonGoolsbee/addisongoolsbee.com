import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, OctahedronGeometry, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { convex, sphere, zone, type Body } from "../../../engine/physics3d";
import { color, faceted, hash, paint, rock, withOutline } from "../../../engine/style";
import { halo, orient, shaded } from "../kit/art";
import { G, facing, frame, lift, on, rotateDir } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { CRUMBLE, TICK, WICK } from "../layout";

const C = CRUMBLE.center;
const R = CRUMBLE.radius;
const CORE = CRUMBLE.core;
export const TILE = { thick: 0.4, stand: 0.35, shake: 0.6, fall: 11, top: 6, rest: 0.9, mend: 2, brittle: 0.05, crack: 0.32 };
export const ARRIVE = facing(C, TICK.center, 0.5);
export const HOME = facing(C, WICK.center, 0.2);
const SIDE = ARRIVE.clone().cross(HOME).normalize();
export const MID = ARRIVE.clone().add(HOME).addScaledVector(SIDE, 1.2).normalize();
export const AREA = { landing: 0.3, brittle: 0.72, holes: 0.3, island: 0.26, cap: 0.4 };
export const FLOOR = CORE + TILE.rest;
export const VENT = { radius: 0.55, speed: 12.6, islet: 0.34 };
const AWAY = MID.clone().cross(HOME).normalize();
export const PAD = rotateDir(HOME, AWAY, 0.27);
export const SEED = rotateDir(HOME, AWAY, -0.19);

export type TileKind = "fixed" | "brittle" | "crumble";
export type TileState = "set" | "shake" | "fall" | "down";

interface Tile {
  dir: Vector3;
  points: Vector3[];
  r0: number;
  body: Body;
  mesh: Mesh;
  kind: TileKind;
  start: "set" | "down";
  state: TileState;
  t: number;
  r: number;
  v: number;
}

export function tileFaces() {
  const g = new IcosahedronGeometry(R, 2);
  const pos = g.getAttribute("position");
  const faces: Vector3[][] = [];
  for (let i = 0; i < pos.count; i += 3) faces.push([0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, i + k)));
  g.dispose();
  return faces;
}

export function tileKind(dir: Vector3): TileKind {
  if (dir.angleTo(ARRIVE) < AREA.landing || dir.angleTo(MID) < AREA.island || dir.angleTo(HOME) < AREA.cap) return "fixed";
  if (dir.angleTo(ARRIVE) < AREA.brittle) return "brittle";
  return "crumble";
}

export const holed = (dir: Vector3) => tileKind(dir) === "brittle" && hash(dir.x * 7.1, dir.y * 5.3, dir.z * 3.7) < AREA.holes;

function prism(face: Vector3[]) {
  const inner = face.map((p) => p.clone().multiplyScalar((R - TILE.thick) / R));
  return [...face, ...inner];
}

function tileGeometry(points: Vector3[]) {
  const [a, b, c, d, e, f] = points;
  const tris = [a, b, c, f, e, d, a, d, e, a, e, b, b, e, f, b, f, c, c, f, d, c, d, a];
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(tris.flatMap((p) => [p.x, p.y, p.z]), 3));
  g.computeVertexNormals();
  return g;
}

const TINT: Record<TileKind, string> = { fixed: "gold-deep", brittle: "dusk", crumble: "paper-dim" };

export const crumble: Planet = {
  id: "crumble",
  name: "Crumble",
  region: "open",
  center: C,
  size: R,
  *build(b) {
    b.zone(zone.sphere(C, R, { g: G, range: 9, name: "crumble" }));
    b.still(sphere(CORE), C);
    const core = new Mesh(faceted(rock(CORE, 41.2, 2, 0.06, 1)), b.kit.glow("berry"));
    core.position.copy(C);
    b.add(core);
    const glow = halo("gold", CORE + 1.4, 0.35);
    glow.position.copy(C);
    b.add(glow);

    const q = new Quaternion();
    const faces = tileFaces();
    const windowIndex = faces.reduce((best, f, i) => (f[0].clone().add(f[1]).add(f[2]).normalize().angleTo(HOME) < faces[best][0].clone().add(faces[best][1]).add(faces[best][2]).normalize().angleTo(HOME) ? i : best), 0);
    const windowFace = faces[windowIndex];
    const tiles: Tile[] = [];
    for (const [i, face] of faces.entries()) {
      if (i === windowIndex) continue;
      if (i % 30 === 29) yield;
      const points = prism(face);
      const hull = convex(points.map((p) => p.clone()));
      const dir = hull.center.clone().normalize();
      const kind = tileKind(dir);
      const jitter = kind === "crumble" && i % 3 === 0 ? "moon" : TINT[kind];
      const geometry = paint(faceted(tileGeometry(points.map((p) => p.clone().sub(hull.center)))), jitter, kind === "brittle" ? 0.14 : 0.08, kind === "brittle" ? (c) => (hash(c.x * 9, c.y * 9, c.z * 9) > 0.8 ? color("berry") : null) : undefined);
      const mesh = withOutline(new Mesh(geometry, b.kit.lit));
      const body = b.body({ shape: hull.shape, kind: "kinematic", position: C.clone().add(hull.center), friction: 0.9, restitution: 0.05, grabbable: false, name: `crumble-${i}` });
      b.world.bind(body, mesh);
      b.add(mesh);
      const r0 = hull.center.length();
      tiles.push({ dir, points, r0, body, mesh, kind, start: holed(dir) ? "down" : "set", state: "set", t: 0, r: r0, v: 0 });
    }

    const stop = (t: Tile) => (t.r0 * FLOOR) / R;
    const settle = (t: Tile) => {
      t.r = stop(t);
      const s = t.r / t.r0;
      b.world.unbind(t.mesh);
      b.world.remove(t.body);
      const hull = convex(t.points.map((p) => p.clone().multiplyScalar(s)));
      t.body = b.still(hull.shape, C.clone().addScaledVector(t.dir, t.r));
      t.state = "down";
      t.v = 0;
    };
    const raise = (t: Tile) => {
      if (t.state === "down") {
        b.world.remove(t.body);
        t.body = b.body({ shape: convex(t.points.map((p) => p.clone())).shape, kind: "kinematic", position: C.clone().addScaledVector(t.dir, t.r0), friction: 0.9, restitution: 0.05, grabbable: false });
        b.world.bind(t.body, t.mesh);
      }
      t.state = "set";
      t.t = 0;
      t.r = t.r0;
      t.v = 0;
      t.body.teleport(C.clone().addScaledVector(t.dir, t.r0), q);
    };
    const mend = () => {
      for (const t of tiles) {
        if (t.start === "down") {
          if (t.state !== "down") settle(t);
        } else if (t.state !== "set") raise(t);
      }
    };
    for (const t of tiles) if (t.start === "down") settle(t);
    yield;

    const grateGeometry = new Group();
    const center = windowFace[0].clone().add(windowFace[1]).add(windowFace[2]).divideScalar(3);
    const grateDir = center.clone().normalize();
    const gq = frame(grateDir, 0.3);
    for (let i = -2; i <= 2; i++) {
      const bar = shaded(b.kit, new BoxGeometry(0.12, 0.14, 2.3 - Math.abs(i) * 0.35).translate(i * 0.42, 0, 0), "ink", 0.03);
      grateGeometry.add(bar);
    }
    grateGeometry.add(shaded(b.kit, new BoxGeometry(2.1, 0.1, 0.12), "ink", 0.03));
    grateGeometry.position.copy(C).addScaledVector(grateDir, R - 0.05);
    grateGeometry.quaternion.copy(gq);
    b.add(grateGeometry);
    const grateHull = convex(prism(windowFace).map((p) => p.clone()));
    let grate: Body | null = null;
    const shut = () => {
      if (!grate) grate = b.still(grateHull.shape, C.clone().add(grateHull.center), undefined, { name: "crumble-grate" });
    };
    shut();

    const islet = shaded(b.kit, new CylinderGeometry(VENT.islet * FLOOR, VENT.islet * FLOOR * 0.8, 0.9, 9).translate(0, -0.45, 0), "dusk", 0.08);
    const isletSpot = on(C, FLOOR, HOME);
    orient(islet, isletSpot);
    b.add(islet);
    const rim = Array.from({ length: 18 }, (_, i) => {
      const a = (i % 9) * ((2 * Math.PI) / 9);
      const r = i < 9 ? VENT.islet * FLOOR : VENT.islet * FLOOR * 0.8;
      return new Vector3(Math.cos(a) * r, i < 9 ? 0 : -0.9, Math.sin(a) * r);
    });
    const isletHull = convex(rim);
    b.still(isletHull.shape, isletSpot.at.clone().add(isletHull.center.clone().applyQuaternion(frame(HOME))), frame(HOME), { name: "crumble-islet" });
    const vent = b.still(sphere(VENT.radius), isletSpot.at.clone().addScaledVector(HOME, VENT.radius * 0.35 - VENT.radius), undefined, { name: "crumble-vent", friction: 0.4 });
    b.bouncy(vent, VENT.speed);
    const ventMesh = shaded(b.kit, new CylinderGeometry(VENT.radius * 0.7, VENT.radius, 0.36, 8).translate(0, 0.12, 0), "berry", 0.05);
    orient(ventMesh, isletSpot);
    const ventRing = halo("gold", VENT.radius * 0.8, 0.7);
    ventRing.position.copy(isletSpot.at).addScaledVector(HOME, 0.32);
    ventRing.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), HOME);
    b.add(ventMesh, ventRing);

    b.arrival(b.spot("tick", on(C, R, ARRIVE)));
    b.checkpoint(on(C, R, MID));
    b.bloom({ id: "crumble-home", pad: on(C, R, PAD), to: "wick:crumble", tint: "crystal" });
    b.spot("wick", lift(on(C, R, rotateDir(PAD, MID.clone().cross(PAD).normalize(), 0.12)), 0));
    b.hazard({ kind: "magma", at: C, radius: CORE, hit: (feet) => feet.distanceTo(C) < CORE + 0.15, looks: () => "a molten core, glowing" });
    const seedSpot: Spot = on(C, FLOOR, SEED);
    const piece = b.piece("crumble", "Crumble", seedSpot);
    const seed = new Mesh(faceted(new OctahedronGeometry(0.26, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    orient(seed, seedSpot, 0.5);
    b.add(seed);

    yield;
    const shell = withOutline(new Mesh(mergeGeometries(tiles.map((t) => t.mesh.geometry.clone().scale(t.start === "down" ? stop(t) / t.r0 : 1, t.start === "down" ? stop(t) / t.r0 : 1, t.start === "down" ? stop(t) / t.r0 : 1).translate(C.x + t.dir.x * (t.start === "down" ? stop(t) : t.r0), C.y + t.dir.y * (t.start === "down" ? stop(t) : t.r0), C.z + t.dir.z * (t.start === "down" ? stop(t) : t.r0)))), b.kit.lit));
    shell.visible = false;
    b.add(shell);
    const resting = () => tiles.every((t) => t.state === (t.start === "down" ? "down" : "set"));
    b.sky((sky) => {
      const whole = sky && resting();
      shell.visible = whole;
      for (const t of tiles) t.mesh.visible = !whole;
    });

    const feet = new Vector3();
    let away = 0;
    b.step(({ h }) => {
      const ch = b.character;
      const ground = ch.grounded ? ch.ground?.body : undefined;
      feet.copy(ch.feet);
      away = feet.distanceTo(C) > R + 8 ? away + h : 0;
      if (away > TILE.mend) mend();
      for (const t of tiles) {
        if (t.state === "set") {
          if (t.kind === "fixed") continue;
          t.t = ground === t.body ? t.t + h : Math.max(0, t.t - h * 0.5);
          if (t.t > (t.kind === "brittle" ? TILE.brittle : TILE.stand)) {
            t.state = "shake";
            t.t = 0;
            b.note("crumble:shake");
          }
        } else if (t.state === "shake") {
          t.t += h;
          if (t.t > (t.kind === "brittle" ? TILE.crack : TILE.shake)) {
            t.state = "fall";
            b.note("crumble:fall");
          }
        } else if (t.state === "fall") {
          t.v = Math.min(TILE.top, t.v + TILE.fall * h);
          t.r = Math.max(stop(t), t.r - t.v * h);
          t.body.drive(C.clone().addScaledVector(t.dir, t.r), q, h);
          if (t.r <= stop(t)) settle(t);
        }
      }
      const r = ch.body.position.distanceTo(C);
      const rising = ch.body.velocity.dot(ch.body.position.clone().sub(C).normalize());
      const under = ch.body.position.clone().sub(C).normalize().angleTo(grateDir) < 0.3;
      if (grate && under && r < R + 0.4 && rising > 3) {
        b.world.remove(grate);
        grate = null;
      } else if (!grate && feet.distanceTo(C) > R + 0.15) shut();
      if (!piece.finished && ch.body.position.clone().addScaledVector(ch.up, -ch.ride * 0.4).distanceTo(lift(seedSpot, 0.5).at) < 1.1) piece.done();
    });
    b.reset(() => {
      mend();
      shut();
    });
    b.frame((_dt, time) => {
      for (const t of tiles) {
        const s = t.r / t.r0;
        t.mesh.scale.setScalar(s);
        if (t.state === "shake" && !b.reduced) t.mesh.position.addScaledVector(t.dir, Math.sin(time * (t.kind === "brittle" ? 80 : 60)) * 0.05);
        if (t.state === "down") t.mesh.position.copy(C).addScaledVector(t.dir, t.r);
      }
      ventRing.scale.setScalar(b.reduced ? 1 : 1 + 0.15 * Math.sin(time * 5));
      seed.rotation.y = b.reduced ? 0 : time * 1.5;
      seed.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
    });
    b.status(() => ({
      crumbleDown: tiles.filter((t) => t.state === "down" && t.start !== "down").length,
      crumbleFalling: tiles.filter((t) => t.state === "fall").length,
      crumbleGrate: !!grate,
    }));
  },
};
