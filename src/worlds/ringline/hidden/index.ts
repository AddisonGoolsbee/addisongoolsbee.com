import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { convexGeometry, type Body } from "../../../engine/physics3d";
import { faceted, hash, toon, withOutline } from "../../../engine/style";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { DECK, FLOOR, STATIONS, dirAt, frame, tangentAt } from "../rock";

const Y = new Vector3(0, 1, 0);
const PLATFORM_LAT = (10 * Math.PI) / 180;

export const STAGE = { lon: Math.PI, x0: 1, x1: 3, height: 2.6, length: 7.2, parts: 3 };

export const DRUM = { lon: STATIONS[0], floor: 3.4, outer: 2.3, inner: 1.7, wall: 0.2, h: 2.4, outerDoor: 1.3, innerDoor: 1.1, omega: 0.35, walk: 0.8 };

export interface Frame {
  up: Vector3;
  q: Quaternion;
  origin: Vector3;
  at(x: number, y: number, z: number, out?: Vector3): Vector3;
}

const frameAt = (up: Vector3, forward: Vector3, origin: Vector3): Frame => {
  const q = frame(up, forward);
  return { up, q, origin, at: (x, y, z, out = new Vector3()) => out.set(x, y, z).applyQuaternion(q).add(origin) };
};

export const trackFrame = (lon: number) => frameAt(dirAt(lon, 0), tangentAt(lon), dirAt(lon, 0).multiplyScalar(FLOOR));

export function stageSegments() {
  const { lon, x0, x1, height, length, parts } = STAGE;
  const seg = length / parts;
  return Array.from({ length: parts }, (_, i) => {
    const l = lon + ((i - (parts - 1) / 2) * seg) / (FLOOR + height);
    const top = trackFrame(l).at((x0 + x1) / 2, height, 0);
    const up = top.clone().normalize();
    return { f: frameAt(up, tangentAt(l), top), w: x1 - x0, d: seg + 0.04 };
  });
}

function stage(k: Kit) {
  const segs = stageSegments();
  const wood = "#8a6a4a";
  const lo = new Vector3(Infinity, Infinity, Infinity);
  const hi = new Vector3(-Infinity, -Infinity, -Infinity);
  const p = new Vector3();
  segs.forEach(({ f, w, d }, i) => {
    k.solid([w, 0.2, d], f.at(0, -0.1, 0), wood, { q: f.q });
    const legLength = f.origin.length() - 7.4;
    for (const [lx, lz] of [
      [-w / 2 + 0.15, -d / 2 + 0.15],
      [w / 2 - 0.15, d / 2 - 0.15],
    ])
      k.solid([0.18, legLength, 0.18], f.at(lx, -legLength / 2 - 0.2, lz), "#5a5478", { q: f.q });
    for (let j = 0; j < 5; j++) {
      const lump = withOutline(new Mesh(faceted(new IcosahedronGeometry(0.12 + hash(i, j, 3) * 0.12, 0)), toon("ink")));
      lump.position.copy(f.at((hash(i, j, 4) - 0.2) * w * 0.6, 0.08, (hash(i, j, 5) - 0.5) * d * 0.8));
      k.group.add(lump);
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (const sy of [0, 1.2]) {
          f.at((sx * w) / 2, sy, (sz * d) / 2, p);
          lo.min(p);
          hi.max(p);
        }
  });
  const lamp = new Mesh(new IcosahedronGeometry(0.1, 1), new MeshBasicMaterial({ color: "#ffe9b8" }));
  lamp.position.copy(segs[2].f.at(segs[2].w / 2 - 0.2, 1.4, segs[2].d / 2 - 0.2));
  k.group.add(lamp);
  k.solid([0.08, 1.4, 0.08], segs[2].f.at(segs[2].w / 2 - 0.2, 0.7, segs[2].d / 2 - 0.2), "#5a5478", { q: segs[2].f.q, collide: false });
  const mid = segs[1].f;
  k.spot("ringline-stage", { center: lo.clone().add(hi).multiplyScalar(0.5), size: hi.clone().sub(lo) }, mid.at(0.3, 0.5, 0), { up: mid.up });
}

export function drumFrame() {
  const up = dirAt(DRUM.lon, PLATFORM_LAT);
  const station = frameAt(up, tangentAt(DRUM.lon), up.clone().multiplyScalar(DECK - 0.15));
  const edge = station.at(-2.4, -0.07, 0);
  const r = edge.length();
  const latEdge = Math.asin(edge.y / r);
  const lat = latEdge + (DRUM.walk + DRUM.floor) / r;
  const dUp = dirAt(DRUM.lon, lat);
  return { drum: frameAt(dUp, tangentAt(DRUM.lon), dUp.clone().multiplyScalar(r)), r, latEdge, lat };
}

export const drumAngles = (t: number) => ({ outer: DRUM.omega * t, inner: -DRUM.omega * t });

function drum(k: Kit) {
  const { drum: f, r, latEdge, lat } = drumFrame();
  const { floor, outer, inner, wall, h, outerDoor, innerDoor } = DRUM;
  const walkLat = [latEdge - 0.06, lat - floor / r + 0.04];
  const wUp = dirAt(DRUM.lon, (walkLat[0] + walkLat[1]) / 2);
  const walk = frameAt(wUp, tangentAt(DRUM.lon), wUp.clone().multiplyScalar(r));
  k.solid([(walkLat[1] - walkLat[0]) * r, 0.3, 1.6], walk.at(0, -0.15, 0), "#c7b8a0", { q: walk.q });
  const disc = new CylinderGeometry(floor, floor, 0.3, 24);
  k.solid([0, 0, 0], f.at(0, -0.15, 0), "#c7b8a0", { q: f.q, geometry: faceted(disc.clone()), shape: convexGeometry(disc).shape });
  const column = r - 7.6;
  k.solid([1.4, column, 1.4], f.at(0, -column / 2 - 0.3, 0), "#5a5478", { q: f.q });

  const glass = new MeshStandardMaterial({ color: "#b8d8ff", transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false });
  const ring = (radius: number, door: number) => {
    const n = 28;
    const parts: { body: Body; beta: number }[] = [];
    const chord = 2 * radius * Math.sin(Math.PI / n) + 0.04;
    for (let j = 0; j < n; j++) {
      const beta = (j / n) * Math.PI * 2;
      const gap = Math.abs(Math.atan2(Math.sin(beta), Math.cos(beta))) * radius;
      if (gap < door / 2 + chord / 2) continue;
      const { body } = k.moving([chord, h, wall], new Vector3(), "#b8d8ff", { material: glass, outline: false });
      parts.push({ body, beta });
      const rim = k.moving([chord, 0.08, wall + 0.04], new Vector3(), "gold", { outline: false });
      parts.push({ body: rim.body, beta });
    }
    return parts;
  };
  const rings = [
    { parts: ring(outer, outerDoor), radius: outer, key: "outer" as const },
    { parts: ring(inner, innerDoor), radius: inner, key: "inner" as const },
  ];
  const turn = new Quaternion();
  const p = new Vector3();
  const q = new Quaternion();
  let t = 0;
  const place = (h2: number, first: boolean) => {
    const angles = drumAngles(t);
    for (const ring of rings)
      ring.parts.forEach(({ body, beta }, i) => {
        const a = beta + angles[ring.key];
        f.at(ring.radius * Math.cos(a), i % 2 ? h + 0.04 : h / 2, ring.radius * Math.sin(a), p);
        q.copy(f.q).multiply(turn.setFromAxisAngle(Y, -(a + Math.PI / 2)));
        if (first) body.teleport(p, q);
        else body.drive(p, q, h2);
      });
  };
  place(1 / 60, true);
  k.step((h2) => {
    t += h2;
    place(h2, false);
  });
  const roof = new CylinderGeometry(outer + 0.3, outer + 0.3, 0.1, 24);
  k.solid([0, 0, 0], f.at(0, h + 0.2, 0), "#b8d8ff", { q: f.q, geometry: roof.clone(), shape: convexGeometry(roof).shape, material: glass, outline: false });
  const plinth = withOutline(new Mesh(faceted(new BoxGeometry(0.4, 0.5, 0.4)), toon("gold-deep")));
  plinth.position.copy(f.at(0, 0.25, 0));
  plinth.quaternion.copy(f.q);
  k.group.add(plinth);
  k.solid([0.4, 0.5, 0.4], f.at(0, 0.25, 0), "gold-deep", { q: f.q, visible: false });
  k.spot("ringline-drum", { center: f.at(0, 0.3, 0), size: new Vector3(2.4, 2.4, 2.4) }, f.at(0, 0.9, 0), { up: f.up });
}

export function mountHidden(host: Host) {
  return mountSpots(host, stage, drum);
}
