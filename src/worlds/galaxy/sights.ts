import { BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, RingGeometry, Vector3 } from "three";
import { frameOf, placeOn } from "../../engine/portals";
import { trophyCount } from "../../trophies";
import { buildHallExterior } from "../trophies/exterior";
import { color, faceted, hash, paint, rock, toon, withOutline } from "../../engine/style";
import { cardAspect, cardFonts, cardTexture, type CardShape } from "../moon/scene/card";
import { BEACONS, buildExterior } from "../station/exterior";
import { halo, orient, shaded, type Kit } from "./kit/art";
import { buildFarPlanet } from "../../features/neighbor/far/sight";
import { BERRY, RING } from "./layout";
import { CARD, PERIGEE } from "./sky";

const blink = (t: number, phase: number) => Math.max(0, Math.sin(t * 2.2 - phase * Math.PI * 2)) ** 8;

function perigee() {
  const group = new Group();
  group.position.copy(PERIGEE.position);
  group.quaternion.copy(PERIGEE.quaternion);
  group.scale.setScalar(PERIGEE.scale);
  group.add(buildExterior());
  const lamp = new OctahedronGeometry(1, 0);
  const lights = BEACONS.map((b) => {
    const m = new Mesh(lamp, new MeshBasicMaterial({ color: color(b.color) }));
    m.position.set(...b.pos);
    group.add(m);
    return { m, b };
  });
  const update = (t: number, still: boolean) => lights.forEach(({ m, b }) => m.scale.setScalar(b.size * 2.5 * (still ? 1 : 0.4 + 1.2 * blink(t, b.phase))));
  return { group, update };
}

function card(kit: Kit, shape: CardShape) {
  const group = new Group();
  group.position.copy(CARD.position);
  group.quaternion.copy(CARD.quaternion);
  const width = shape === "tall" ? 150 : 190;
  const height = width * cardAspect(shape);
  const { texture, redraw } = cardTexture(shape);
  const face = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, alphaTest: 0.5 }));
  face.position.z = 0.6;
  const back = shaded(kit, new BoxGeometry(width * 0.98, height * 0.98, 1.2), "night", 0.03);
  group.add(face, back);
  const lights = [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ].map(([x, y]) => {
    const m = new Mesh(new OctahedronGeometry(2.2, 0), new MeshBasicMaterial({ color: color("gold") }));
    m.position.set((x * width) / 2 + x * 3, (y * height) / 2 + y * 3, 1);
    group.add(m);
    return m;
  });
  const update = (t: number, still: boolean) => lights.forEach((m, i) => m.scale.setScalar(still ? 1 : 0.3 + blink(t, i * 0.14)));
  return { group, update, fonts: (live: () => boolean) => cardFonts().then(() => live() && redraw()) };
}

function berry(kit: Kit) {
  const group = new Group();
  const r = BERRY.radius;
  const g = rock(r, 7.7, 2, 0.3, 1);
  paint(g, "plum", 0.06, (c) => {
    const k = hash(c.x * 0.4, c.y * 0.4, c.z * 0.4);
    return k < 0.2 ? color("plum-deep") : k > 0.75 ? color("portal") : null;
  });
  const body = withOutline(new Mesh(g, kit.lit));
  body.position.copy(BERRY.center);
  group.add(body);
  const shards = [
    [0.8, -0.4, 0.5],
    [-0.25, 1, 0.4],
    [-0.7, -1.4, 0.36],
    [0.2, 2.6, 0.45],
  ];
  for (const [lat, lon, len] of shards) {
    const d = new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
    const shard = shaded(kit, new ConeGeometry(r * 0.22, r * len * 1.6, 4).translate(0, r * len * 0.8, 0), "berry", 0.08);
    orient(shard, { at: BERRY.center.clone().addScaledVector(d, r * 0.85), up: d }, 0, lat + lon);
    group.add(shard);
  }
  const moonlet = shaded(kit, rock(r * 0.22, 3.3, 0, 0.3, 0.9), "crystal", 0.06);
  group.add(moonlet);
  const land = frameOf("berry-land", "galaxy");
  const spot = { at: new Vector3(...land.origin), up: new Vector3(...land.up) };
  const disc = shaded(kit, new CylinderGeometry(3.4, 3.1, 0.6, 12).translate(0, 0.3, 0), "night", 0.04);
  orient(disc, spot, -0.25);
  const rim = halo("gold", 3.4, 0.7);
  orient(rim, spot, 0.4).rotateX(Math.PI / 2);
  group.add(disc, rim);
  const update = (t: number, still: boolean) => {
    const o = 1.2 + (still ? 0 : t * 0.15);
    moonlet.position.copy(BERRY.center).add(new Vector3(Math.cos(o) * r * 1.9, Math.sin(o) * r * 0.5, Math.sin(o) * r * 1.9));
    moonlet.rotation.set(o * 1.7, o * 2.1, 0);
  };
  return { group, update };
}

function ring(kit: Kit) {
  const group = new Group();
  const r = RING.radius;
  const g = rock(r, 5.1, 2, 0.035, 1);
  paint(g, "lagoon", 0.05, (c) => {
    const band = Math.floor((c.y / r + 1) * 4.2 + 0.6 * Math.sin((c.x / r) * 3 + (c.z / r) * 2));
    return band % 3 === 0 ? color("lagoon-deep") : band % 3 === 2 ? color("seafoam") : null;
  });
  const body = withOutline(new Mesh(g, kit.lit));
  group.add(body);
  const bands: [number, number, string][] = [
    [1.38, 1.62, "seafoam"],
    [1.66, 1.72, "lagoon"],
    [1.76, 2.02, "seafoam"],
  ];
  const rings = new Group();
  const tints = bands.map(([a, b, tint]) => {
    const m = toon(tint);
    m.side = DoubleSide;
    rings.add(new Mesh(faceted(new RingGeometry(a * r, b * r, 30, 1)), m));
    return m;
  });
  const face = new Vector3(...frameOf("ring", "galaxy").up);
  orient(rings, { at: new Vector3(), up: face.clone().applyAxisAngle(new Vector3(0, 0, 1), 0.5) }).rotateX(Math.PI / 2);
  group.add(rings);
  const hall = placeOn(new Group(), frameOf("hall", "galaxy"));
  hall.position.sub(RING.center);
  hall.add(buildHallExterior());
  group.add(hall);
  group.position.copy(RING.center);
  const gold = color("gold");
  const lagoon = color("lagoon");
  const update = (t: number, still: boolean) => {
    hall.visible = trophyCount() > 0;
    tints[1].color.copy(hall.visible ? gold : lagoon);
    body.rotation.y = still || hall.visible ? 0 : t * 0.04;
  };
  return { group, update };
}

export function* growSights(kit: Kit, shape: CardShape) {
  const bio = card(kit, shape);
  yield;
  const station = perigee();
  yield;
  const fruit = berry(kit);
  yield;
  const parts = [station, bio, fruit, ring(kit)];
  const group = new Group();
  for (const p of parts) group.add(p.group);
  group.add(buildFarPlanet("galaxy"));
  return {
    group,
    card: bio.group,
    perigee: station.group,
    fonts: bio.fonts,
    update: (t: number, still: boolean) => parts.forEach((p) => p.update(t, still)),
  };
}
