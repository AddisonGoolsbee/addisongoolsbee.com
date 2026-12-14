import { Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { box, convex, frameQuaternion, zone, type Body, type Grabber } from "../../../engine/physics3d";
import { faceted, toon } from "../../../engine/style";
import { mountSpots, type Kit } from "../../../hidden/kit";
import { G, frame, on, perpendicular } from "../kit/place";
import type { Builder, Planet } from "../kit/types";
import { DIAL, SPOKE } from "../layout";
import { RAIL } from "../planets/spoke";
import { polarDir } from "../planets/dial";

export const CHIMNEY = { up: RAIL.normal.clone().negate(), gap: 1.6, wall: 1.4, height: 7.5, length: 3, sink: 0.6 };
export const LID = { up: polarDir(2.2, 90), inner: 2, wall: 0.4, height: 1.8, shut: 2, clear: 3.2 };
export const SLAB = { up: polarDir(2.2, 270), half: 1.85, edge: 0.45, under: 2.8, range: 3.6, reach: 5.5 };

const basis = (up: Vector3, side: Vector3) => frameQuaternion(up, up.clone().cross(side).normalize());

const at = (c: Vector3, up: Vector3, side: Vector3, x: number, y: number, z: number) => {
  const along = up.clone().cross(side).normalize();
  return c.clone().addScaledVector(side, x).addScaledVector(up, y).addScaledVector(along, z);
};

export const chimneySide = () => perpendicular(CHIMNEY.up);
export const chimneyTop = (x: number) => at(SPOKE.center, CHIMNEY.up, chimneySide(), x, SPOKE.radius + CHIMNEY.height, 0);
export const chimneyFoot = (x: number) => at(SPOKE.center, CHIMNEY.up, chimneySide(), x, SPOKE.radius, 0);

function chimney(k: Kit) {
  const { up, gap, wall, height, length, sink } = CHIMNEY;
  const side = chimneySide();
  const qq = basis(up, side);
  const tall = height + sink;
  for (const s of [-1, 1]) k.solid([wall, tall, length], at(SPOKE.center, up, side, s * (gap / 2 + wall / 2), SPOKE.radius - sink + tall / 2, 0), s > 0 ? "paper-dim" : "moon", { q: qq });
  const x = gap / 2 + wall / 2;
  k.spot("galaxy-chimney", { center: chimneyTop(x).addScaledVector(up, 0.6), size: new Vector3(2.4, 2.4, 2.4) }, chimneyTop(x).addScaledVector(up, 0.45), { up });
}

function lid(k: Kit, b: Builder) {
  const { up, inner, wall, height, shut, clear } = LID;
  const c = DIAL.center;
  const r = DIAL.radius;
  const side = perpendicular(up);
  const qq = basis(up, side);
  const sink = 0.5;
  const tall = height + sink;
  const span = inner + wall * 2;
  for (const [x, z, w, d] of [
    [(inner + wall) / 2, 0, wall, span],
    [-(inner + wall) / 2, 0, wall, span],
    [0, (inner + wall) / 2, inner, wall],
    [0, -(inner + wall) / 2, inner, wall],
  ])
    k.solid([w, tall, d], at(c, up, side, x, r - sink + tall / 2, z), "#8d5b2e", { q: qq });
  const glass = toon("crystal", { transparent: true });
  (glass as unknown as { opacity: number }).opacity = 0.35;
  const top = at(c, up, side, 0, r + height + 0.12, 0);
  const cap = k.solid([span, 0.24, span], top, "crystal", { q: qq, material: glass, outline: false });
  const cracks: ReturnType<Kit["solid"]>[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI + 0.3;
    const len = 0.9 + (i % 2) * 0.5;
    const off = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(len / 2 - 0.1);
    cracks.push(k.solid([len, 0.02, 0.05], at(c, up, side, off.x, r + height + 0.25, off.z), "paper", { q: basis(up, side.clone().applyAxisAngle(up, a)), collide: false, outline: false }));
  }
  let body: Body | null = cap.body;
  let gone = 0;
  const open = () => {
    if (!body) return;
    k.world.remove(body);
    body = null;
    cap.mesh.visible = false;
    for (const s of cracks) s.mesh.visible = false;
    gone = 0;
  };
  b.pound((_p, ground) => {
    if (ground && ground === body) open();
  });
  k.step((h) => {
    if (body) return;
    const away = k.character.feet.distanceTo(top) > clear;
    gone = away ? gone + h : 0;
    if (gone < shut) return;
    body = k.world.add({ shape: box(span, 0.24, span), kind: "static", position: top, quaternion: qq, friction: 0.8 });
    cap.body = body;
    cap.mesh.visible = true;
    for (const s of cracks) s.mesh.visible = true;
  });
  b.reset(() => {
    gone = shut;
  });
  const floor = on(c, r, up).at;
  k.spot("galaxy-lid", { center: floor.clone().addScaledVector(up, 0.5), size: new Vector3(1.2, 1.2, 1.2) }, floor.clone().addScaledVector(up, 0.55).addScaledVector(side, 0.4), { up });
}

function slab(k: Kit, b: Builder) {
  const { up, half, edge, under, range, reach } = SLAB;
  const c = DIAL.center;
  const r = DIAL.radius;
  const q = frame(up);
  const mid = c.clone().addScaledVector(up, r + under + edge);
  const rim: Vector3[] = [];
  for (let i = 0; i < 12; i++)
    for (let j = 0; j <= 4; j++) {
      const a = (i / 12) * Math.PI * 2;
      const t = -Math.PI / 2 + (j / 4) * Math.PI;
      const w = half - edge + Math.cos(t) * edge;
      rim.push(new Vector3(Math.cos(a) * w, Math.sin(t) * edge, Math.sin(a) * w));
    }
  const plate = k.solid([0, 0, 0], mid, "gold-deep", { q, shape: convex(rim).shape, geometry: faceted(new ConvexGeometry(rim)) });
  const field = b.zone(zone.cylinder(mid.clone().addScaledVector(up, -edge), mid.clone().addScaledVector(up, edge), half, { g: G, range, round: edge, priority: 1, on: false, name: b.planet.id }));
  const ch = k.character;
  let held = false;
  let elsewhere = 0;
  k.step((h) => {
    const ground = ch.grounded ? ch.ground?.body ?? null : null;
    elsewhere = ground && ground !== plate.body ? elsewhere + h : 0;
    if (ground === plate.body) held = true;
    else if (elsewhere > 0.25 || ch.feet.distanceTo(mid) > reach) held = false;
    field.on = held;
  });
  b.reset(() => (held = false));
  b.arrival(b.spot("hidden", on(c, r, polarDir(2.05, 255))));
  const beneath = mid.clone().addScaledVector(up, -edge);
  const side = perpendicular(up);
  k.spot("galaxy-slab", { center: beneath.clone().addScaledVector(up, -0.5), size: new Vector3(3, 3, 3) }, beneath.clone().addScaledVector(up, -0.45).addScaledVector(side, 0.9), { up: up.clone().negate() });
}

const host = (b: Builder, grabber: Grabber) => ({ scene: b.scene, world: b.world, character: b.character, interact: b.interact, grabber });

export function hiddenPlanets(grabber: Grabber): Planet[] {
  return [
    { id: "galaxy-chimney", name: "Spoke", region: "open", center: SPOKE.center, size: SPOKE.radius, build: (b) => void mountSpots(host(b, grabber), chimney) },
    { id: "galaxy-lid", name: "Dial", region: "open", center: DIAL.center, size: DIAL.radius, build: (b) => void mountSpots(host(b, grabber), (k) => lid(k, b)) },
    { id: "galaxy-slab", name: "Dial", region: "open", center: DIAL.center, size: DIAL.radius, build: (b) => void mountSpots(host(b, grabber), (k) => slab(k, b)) },
  ];
}
