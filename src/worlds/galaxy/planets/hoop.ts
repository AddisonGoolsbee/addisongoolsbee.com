import { BoxGeometry, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector2, Vector3 } from "three";
import { TriMesh, box, convex, sphere, zone, type Body } from "../../../engine/physics3d";
import { color, faceted, hash, paint, withOutline } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { registerSky } from "../../../pocket/sky";
import { Y, ball, halo, mushroom, shaded, type Kit } from "../kit/art";
import { beat } from "../kit/b-parts";
import { plume } from "../kit/cues-plume";
import { G, beside, facing, mix, on, rotateDir, toward } from "../kit/place";
import type { Builder, Planet, Spot } from "../kit/types";
import { CUBE, DIAL, HOOP, RUSK, YONDER } from "../layout";
import { bore } from "./bore";

export const RING = { inside: 7.5, outside: 12, rail: 0.7, thick: 0.5, range: 4 };
export const ARCS = { intro: [-0.75, 0.9], beat: [0.9, 2.6], far: [2.6, 3.5] } as const;
export const BEAT = { period: 2.6, on: 0.56, warn: 0.5, fill: 1.05, tile: 2.2, swing: 1.1 };
export const BOUNCE = { at: 0.45, lat: 0.28, time: 0.85 };
const T = RING.thick / 2;
const MID = (RING.inside + RING.outside) / 2;
const TOP = HOOP.center.y + T;
const Z = new Vector3(0, 0, 1);

const ringAngle = (p: Vector3) => Math.atan2(p.z - HOOP.center.z, p.x - HOOP.center.x);
export const FROM = ringAngle(CUBE.center);

const radial = (angle: number) => new Vector3(Math.cos(FROM + angle), 0, Math.sin(FROM + angle));

export const ringAt = (angle: number, r = MID, under = false): Spot => ({ at: HOOP.center.clone().addScaledVector(radial(angle), r).setY(HOOP.center.y + (under ? -T : T)), up: new Vector3(0, under ? -1 : 1, 0) });
export const ringPoint = (angle: number): Spot => ({ at: new Vector3(HOOP.center.x + Math.cos(angle) * MID, TOP, HOOP.center.z + Math.sin(angle) * MID), up: Y.clone() });
export const cannonSpot = () => ringAt(0.65, MID - 0.4);

export const TILES = Array.from({ length: 6 }, (_, k) => {
  const [a, b] = ARCS.beat;
  const angle = a + ((k + 0.5) / 6) * (b - a);
  return { angle, r: MID + (k % 2 ? BEAT.swing : -BEAT.swing), group: k % 2 };
});

export const tileOn = (group: number, t: number) => {
  const p = beat(t, BEAT.period, -group / 2);
  return p < BEAT.on;
};
export const tileWarn = (group: number, t: number) => {
  const p = beat(t, BEAT.period, -group / 2);
  return p < BEAT.on && p > BEAT.on - BEAT.warn / BEAT.period;
};
export const tileFill = (group: number, t: number) => {
  const from = 1 - BEAT.fill / BEAT.period;
  const p = beat(t, BEAT.period, -group / 2);
  return p < from ? null : (p - from) / (1 - from);
};

function profile(rail: boolean) {
  const { inside, outside } = RING;
  if (rail)
    return [new Vector2(inside, T), new Vector2(inside, -T), new Vector2(outside, -T), new Vector2(outside, RING.rail), new Vector2(outside - 0.25, RING.rail), new Vector2(outside - 0.25, T), new Vector2(inside, T)];
  const pts = [new Vector2(inside, T), new Vector2(inside, -T)];
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI;
    pts.push(new Vector2(outside - T + Math.cos(a) * T, Math.sin(a) * T));
  }
  pts.push(new Vector2(inside, T));
  return pts;
}

export function ringGeometry(arc: readonly [number, number], rail: boolean) {
  const [a, b] = arc;
  return new LatheGeometry(profile(rail), Math.max(4, Math.round((b - a) * 12)), Math.PI / 2 - (FROM + b), b - a);
}

const inArc = (arc: readonly [number, number], angle: number) => {
  const x = (((angle - arc[0]) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return x <= arc[1] - arc[0];
};

function grit(kit: Kit) {
  const g = new Group();
  for (let i = 0; i < 7; i++) {
    const m = shaded(kit, new OctahedronGeometry(0.05 + hash(i, 2, 3) * 0.05, 0), i % 3 ? "paper-dim" : "gold", 0.1, false);
    const a = i * 2.4;
    const r = 0.06 + hash(i, 5, 1) * 0.16;
    m.position.set(Math.cos(a) * r, 0.04 + hash(i, 1, 7) * 0.05, Math.sin(a) * r);
    m.rotation.set(i, i * 0.7, 0);
    g.add(m);
  }
  return g;
}

function arcMesh(b: Builder, arc: readonly [number, number], rail: boolean, tint: string) {
  const matrix = new Matrix4().makeTranslation(HOOP.center.x, HOOP.center.y, HOOP.center.z);
  b.mesh(TriMesh.fromGeometry(ringGeometry(arc, rail), matrix, { cell: 1.5, friction: 0.9, restitution: 0.05 }));
  const mesh = withOutline(
    new Mesh(
      paint(faceted(ringGeometry(arc, rail)), tint, 0.05, (c) => {
        const r = Math.hypot(c.x, c.z);
        return c.y > RING.thick ? color("gold") : Math.floor(r * 1.4) % 2 ? color("moon") : null;
      }),
      b.kit.lit,
    ),
  );
  mesh.applyMatrix4(matrix);
  b.add(mesh);
  for (const end of arc) {
    const cap = shaded(b.kit, new BoxGeometry(RING.outside - RING.inside, RING.thick, 0.08), "dusk", 0.04);
    const s = ringAt(end, MID);
    cap.position.copy(s.at).setY(HOOP.center.y);
    cap.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), radial(end));
    b.add(cap);
  }
}

interface Tile {
  body: Body;
  solid: Mesh;
  ghost: Mesh;
  fill: Mesh;
  shade: Mesh;
  group: number;
  on: boolean;
  at: Vector3;
  out: Vector3;
}

function tiles(b: Builder) {
  const geo = faceted(new BoxGeometry(BEAT.tile, RING.thick, BEAT.tile));
  const ghostMat = new MeshBasicMaterial({ color: color("starlight"), transparent: true, opacity: 0.12, depthWrite: false });
  const fillMat = (["gold", "berry"] as const).map((c) => new MeshBasicMaterial({ color: color(c), transparent: true, opacity: 0.25, depthWrite: false }));
  const shadeMat = new MeshBasicMaterial({ color: color("ink"), transparent: true, opacity: 0.45, depthWrite: false });
  const shadeGeo = geo.clone().scale(1.02, 1.04, 1.02);
  b.dispose(() => [ghostMat, shadeMat, ...fillMat].forEach((m) => m.dispose()));
  b.dispose(() => shadeGeo.dispose());
  const list: Tile[] = TILES.map(({ angle, r, group }) => {
    const out = radial(angle);
    const at = HOOP.center.clone().addScaledVector(out, r);
    const q = new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), out);
    const body = b.still(box(BEAT.tile, RING.thick, BEAT.tile), at, q, { name: "hoop-tile" });
    const solid = withOutline(new Mesh(paint(geo.clone(), group ? "berry" : "gold", 0.06, (c) => (Math.abs(c.y) > T - 0.01 && (Math.abs(c.x) > BEAT.tile * 0.36 || Math.abs(c.z) > BEAT.tile * 0.36) ? color("cream") : null)), b.kit.lit));
    const ghost = new Mesh(geo, ghostMat);
    const fill = new Mesh(geo, fillMat[group]);
    const shade = new Mesh(shadeGeo, shadeMat);
    for (const m of [solid, ghost, fill, shade]) {
      m.position.copy(at);
      m.quaternion.copy(q);
    }
    b.add(solid, ghost, fill, shade);
    return { body, solid, ghost, fill, shade, group, on: true, at, out };
  });
  let now = 0;
  b.step(({ t }) => {
    now = t;
    for (const tile of list) {
      const on = tileOn(tile.group, t);
      if (on === tile.on) continue;
      tile.on = on;
      if (on) b.world.add(tile.body);
      else b.world.remove(tile.body);
    }
  });
  b.frame((_dt, t) => {
    for (const tile of list) {
      const warn = tileWarn(tile.group, now);
      const flicker = warn && Math.sin(t * 40) > 0;
      tile.solid.visible = tile.on && !(flicker && !b.reduced);
      tile.shade.visible = tile.on && warn && b.reduced;
      const fill = tile.on ? null : tileFill(tile.group, now);
      tile.ghost.visible = !tile.on && fill === null;
      tile.fill.visible = fill !== null;
      if (fill !== null) fillMat[tile.group].opacity = 0.25 + 0.45 * fill;
    }
  });
  return list;
}

export const hoop: Planet = {
  id: "hoop",
  name: "Hoop",
  region: "hoop",
  center: HOOP.center,
  size: RING.outside,
  build(b) {
    registerSky(pocket);
    const c = HOOP.center;
    b.zone(zone.sphere(c, HOOP.radius, { g: G, range: RING.inside - HOOP.radius, priority: 2, name: "hoop" }));
    b.still(sphere(HOOP.radius), c);
    b.add(ball(b.kit, c, HOOP.radius, "berry", "plum", 5.5));
    b.zone(zone.cylinder(c.clone().addScaledVector(Y, -T), c.clone().addScaledVector(Y, T), RING.outside, { g: G, round: T, range: RING.range, priority: 1, name: "hoop-ring" }));
    arcMesh(b, ARCS.intro, true, "paper-dim");
    arcMesh(b, ARCS.far, false, "paper-dim");
    const beats = tiles(b);

    const over = (p: Vector3) => {
      const d = p.clone().sub(c);
      const angle = Math.atan2(d.z, d.x) - FROM;
      const r = Math.hypot(d.x, d.z);
      if (r < RING.inside) return true;
      if (inArc(ARCS.intro, angle) || inArc(ARCS.far, angle)) return true;
      return beats.some((tl) => {
        if (!tl.on) return false;
        const q = p.clone().sub(tl.at).setY(0);
        const along = q.dot(tl.out);
        return Math.abs(along) < BEAT.tile / 2 + 0.3 && q.addScaledVector(tl.out, -along).length() < BEAT.tile / 2 + 0.3;
      });
    };
    const plane = (p: Vector3) => {
      const d = p.clone().sub(c);
      const r = Math.hypot(d.x, d.z) - (RING.outside - T);
      return r > 0 ? Math.hypot(r, d.y) : Math.abs(d.y);
    };
    b.hazard({ kind: "gap", at: c.clone(), radius: RING.outside + 1, hit: (feet) => !b.character.grounded && plane(feet) < 0.12 && !over(feet), looks: () => "open space through the ring" });

    b.arrival(b.spot("cube", on(c, HOOP.radius, facing(c, CUBE.center, 2.2))));
    b.find("sky-grit", "Ring grit", grit(b.kit), ringAt(-0.45, MID + 1.2));
    plume(b, b.jug(ringAt(-0.4, MID - 1.3), 1, true));
    for (const k of [0, 2, 4]) b.glint({ at: ringAt(TILES[k].angle, TILES[k].r).at.clone().addScaledVector(Y, 1.4), up: Y.clone() });
    b.checkpoint(ringAt(2.85, MID - 0.6));
    b.glint(ringAt(3.3, MID + 1.2));
    b.beacon("hoop", "Hoop", ringAt(3.1, MID + 0.5, true));
    b.glint(ringAt(2.75, MID + 1.4, true));

    const home = facing(c, CUBE.center, -0.15);
    b.bloom({ id: "hoop-home", pad: on(c, HOOP.radius, home), to: "cube:hoop", tint: "cream" });
    const onDir = facing(c, RUSK.center, 0.4);
    b.bloom({ id: "hoop-on", pad: on(c, HOOP.radius, onDir), to: "rusk:hoop", tint: "gold" });
    b.spot("rusk", beside(c, HOOP.radius, onDir, 1.8));
    const dialDir = facing(c, DIAL.center, 0.3);
    b.bloom({ id: "hoop-dial", pad: on(c, HOOP.radius, dialDir), to: "dial:hoop", tint: "go" });
    b.spot("dial", beside(c, HOOP.radius, dialDir, 1.8));

    const padDir = rotateDir(radial(BOUNCE.at), radial(BOUNCE.at).cross(Y), BOUNCE.lat);
    const pad = on(c, HOOP.radius, padDir);
    const shroom = mushroom(b.kit, 0.7, 0.25, "seafoam", 3);
    shroom.group.position.copy(pad.at);
    shroom.group.quaternion.setFromUnitVectors(Y, pad.up);
    b.add(shroom.group);
    const turn = new Quaternion().setFromUnitVectors(Y, pad.up);
    const disc = convex(Array.from({ length: 16 }, (_, i) => new Vector3(Math.cos((i * Math.PI) / 4) * 0.7, i < 8 ? -0.15 : 0.15, Math.sin((i * Math.PI) / 4) * 0.7)));
    const cap = b.still(disc.shape, pad.at.clone().addScaledVector(pad.up, 0.2).add(disc.center.applyQuaternion(turn)), turn, { name: "hoop-shroom" });
    b.bouncy(cap, { to: ringAt(BOUNCE.at, MID), time: BOUNCE.time });
    const ring = halo("gold", 0.5, 0.75);
    ring.position.copy(pad.at).addScaledVector(pad.up, 0.62);
    ring.quaternion.setFromUnitVectors(Z, pad.up);
    b.add(ring);

    const seat = cannonSpot();
    bore(b, seat, mix([toward(seat.at, YONDER.center), 1], [seat.up, 0.6]));
    b.status(() => ({ hoopTiles: beats.filter((tl) => tl.on).length }));
  },
};
