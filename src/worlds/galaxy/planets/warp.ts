import { AdditiveBlending, CircleGeometry, DoubleSide, IcosahedronGeometry, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from "three";
import { frameQuaternion } from "../../../engine/physics3d";
import { color, faceted, paint } from "../../../engine/style";
import { Y, orient } from "../kit/art";
import { mix, perpendicular, toward } from "../kit/place";
import type { Builder } from "../kit/types";
import { GUST, LOCKET, LOCKET_HOLE, LODESTONE, SPRIG } from "../layout";

export interface WarpEnd {
  id: string;
  piece: string;
  partner: string;
  at: Vector3;
  up: Vector3;
  normal: Vector3;
  tint: string;
  floor: string;
}

export const WARP = { radius: 1.1, rise: 1.6, push: 0.5, rest: 0.6, tube: 0.13 };

const end = (id: string, piece: string, partner: string, center: Vector3, radius: number, d: Vector3, toward_: Vector3, tint: string, floor: string): WarpEnd => {
  const up = d.clone().normalize();
  const at = center.clone().addScaledVector(up, radius + WARP.rise);
  const normal = toward_.clone().projectOnPlane(up);
  if (normal.lengthSq() < 1e-6) normal.copy(perpendicular(up));
  return { id, piece, partner, at, up, normal: normal.normalize(), tint, floor };
};

const LOCKET_SIDE = perpendicular(LOCKET_HOLE);

export const WARPS: Record<string, WarpEnd> = {
  sprig: end("sprig", "warp", "lodestone", SPRIG.center, SPRIG.radius, mix([toward(SPRIG.center, LODESTONE.center), 1], [Y, -0.7]), toward(SPRIG.center, LODESTONE.center), "dusk", "portal"),
  lodestone: end("lodestone", "warp", "sprig", LODESTONE.center, LODESTONE.radius, mix([toward(LODESTONE.center, SPRIG.center), 1], [Y, -0.7]), toward(LODESTONE.center, SPRIG.center), "seafoam", "go"),
  gust: end("gust", "warp-deep", "locket", GUST.center, GUST.radius, mix([toward(GUST.center, LOCKET.center), -1], [Y, -0.3]), toward(GUST.center, LOCKET.center), "portal", "plum"),
  locket: { ...end("locket", "warp-deep", "gust", LOCKET.center, 1.3, LOCKET_SIDE, LOCKET_HOLE.clone().cross(LOCKET_SIDE), "seafoam", "gold"), at: LOCKET.center.clone().addScaledVector(LOCKET_SIDE, 2.8) },
};

const side = (e: WarpEnd) => e.normal.clone().cross(e.up);

export function carry(from: WarpEnd, to: WarpEnd, p: Vector3, v: Vector3, forward: Vector3) {
  const s0 = side(from);
  const s1 = side(to);
  const map = (x: Vector3) => to.normal.clone().multiplyScalar(x.dot(from.normal)).addScaledVector(to.up, x.dot(from.up)).addScaledVector(s1, x.dot(s0));
  const off = p.clone().sub(from.at);
  const sign = Math.sign(v.dot(from.normal)) || 1;
  const position = to.at.clone().add(map(off.projectOnPlane(from.normal))).addScaledVector(to.normal, sign * WARP.push);
  return { position, velocity: map(v), forward: map(forward).projectOnPlane(to.up).normalize() };
}

export function warp(b: Builder, e: WarpEnd) {
  const to = WARPS[e.partner];
  const piece = b.piece(e.piece, e.piece === "warp" ? "Ring road" : "Deep ring", { at: e.at.clone(), up: e.up.clone() });
  const turn = frameQuaternion(e.up, e.normal);
  const ring = new Mesh(paint(faceted(new TorusGeometry(WARP.radius, WARP.tube, 5, 14)), "gold", 0.06, (c) => (Math.atan2(c.y, c.x) % 0.9 < 0.3 ? color("cream") : null)), b.kit.lit);
  const film = new Mesh(new CircleGeometry(WARP.radius - 0.05, 16), new MeshBasicMaterial({ color: color(to.tint === "seafoam" ? "lagoon" : "night"), transparent: true, opacity: 0.35, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }));
  const mini = new Mesh(paint(faceted(new IcosahedronGeometry(0.42, 1)), e.tint, 0.08, (c) => (c.y > 0.15 ? color(e.floor) : null)), b.kit.lit);
  for (const m of [ring, film, mini]) {
    m.position.copy(e.at);
    m.quaternion.copy(turn);
    b.add(m);
  }
  orient(mini, { at: e.at, up: e.up });

  const mid = new Vector3();
  let before = 0;
  let rest = 0;
  b.step(({ h }) => {
    rest = Math.max(0, rest - h);
    const c = b.character;
    mid.copy(c.body.position).sub(e.at);
    const now = mid.dot(e.normal);
    const crossed = before !== 0 && Math.sign(now) !== Math.sign(before) && mid.clone().projectOnPlane(e.normal).length() < WARP.radius - 0.15;
    before = mid.length() < WARP.radius * 3 ? now : 0;
    if (!crossed || rest > 0) return;
    const out = carry(e, to, c.body.position, c.body.velocity, c.heading(new Vector3()));
    c.forward.copy(out.forward);
    c.teleport(out.position.addScaledVector(to.up, -c.ride), to.up);
    c.body.velocity.copy(out.velocity);
    c.launch(out.velocity, 0.4);
    rest = WARP.rest;
    before = 0;
    b.note(`warp:${e.id}`);
    piece.done();
  });
  b.frame((dt, t) => {
    if (!b.reduced) mini.rotateOnAxis(Y, dt * 0.6);
    (film.material as MeshBasicMaterial).opacity = b.reduced ? 0.35 : 0.3 + 0.1 * Math.sin(t * 3);
  });
  return { end: e, rest: () => rest };
}
