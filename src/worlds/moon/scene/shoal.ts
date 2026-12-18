import * as THREE from "three";
import { frameOf, placeOn } from "../../../engine/portals";
import { trophyCount } from "../../../trophies";
import * as GALAXY from "../../galaxy/layout";
import { buildFarPlanet } from "../../../features/neighbor/far/sight";
import { HALL_SCALE, hallGeometry } from "../../trophies/exterior";
import { MOON_TURN, PERIGEE, toMoon } from "../../galaxy/sky";
import { BEACONS, buildExterior } from "../../station/exterior";
import { faceted, jitter, shade, toon, type Tint } from "./look";
import { withHull } from "./props";

const UNTURN = MOON_TURN.clone().invert();
const SIGHTS = [
  { id: "berry", ...GALAXY.BERRY, tint: "plum", shape: "ball" as const },
  { id: "ring", ...GALAXY.RING, tint: "lagoon", shape: "ball" as const },
];

const paint = (t: string): Tint => (t.startsWith("#") ? ([1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16) / 255) as [number, number, number]) : (t as Tint));

function globe(radius: number, tint: Tint, seed: number) {
  const g = new THREE.IcosahedronGeometry(radius, radius > 8 ? 3 : 2);
  const pos = g.getAttribute("position");
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const k = 1 + 0.05 * Math.sin(p.x * 1.7 + seed) * Math.cos(p.z * 1.3 - seed);
    pos.setXYZ(i, p.x * k, p.y * k, p.z * k);
  }
  return faceted(g, (_c, f) => shade(tint, jitter(seed + f * 1.3)));
}

export function buildShoal() {
  const group = new THREE.Group();
  const material = toon({ vertexColors: true });
  [...GALAXY.SHOAL, ...SIGHTS].forEach((body, i) => {
    const tint = paint(body.tint);
    const seed = i * 2.3 + 1;
    const at = toMoon(body.center);
    if (body.shape === "ring") {
      const hoop = new THREE.Mesh(faceted(new THREE.TorusGeometry(body.radius, body.radius * 0.08, 6, 28), (_c, f) => shade(tint, jitter(seed + f))), material);
      hoop.position.copy(at);
      hoop.lookAt(toMoon(GALAXY.WICK.center));
      hoop.name = body.id;
      group.add(hoop);
      return;
    }
    const geometry = body.shape === "cube" ? faceted(new THREE.BoxGeometry(body.radius * 2, body.radius * 2, body.radius * 2), (_c, f) => shade(tint, jitter(seed + f))) : globe(body.radius, tint, seed);
    const mesh = withHull(new THREE.Mesh(geometry, material), 0.05);
    mesh.position.copy(at);
    mesh.quaternion.copy(UNTURN);
    mesh.name = body.id;
    group.add(mesh);
  });
  const bands = new THREE.Mesh(new THREE.RingGeometry(GALAXY.RING.radius * 1.4, GALAXY.RING.radius * 2, 40, 1), toon({ color: "seafoam", side: THREE.DoubleSide }));
  bands.position.copy(toMoon(GALAXY.RING.center));
  bands.quaternion.copy(UNTURN).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.5, 0, 0.5)));
  group.add(bands);
  const gold = new THREE.Mesh(new THREE.RingGeometry(GALAXY.RING.radius * 1.66, GALAXY.RING.radius * 1.72, 40, 1), toon({ color: "gold", side: THREE.DoubleSide }));
  Object.assign(gold.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  gold.position.copy(bands.position);
  gold.quaternion.copy(bands.quaternion);
  group.add(gold);
  const hall = placeOn(new THREE.Group(), frameOf("hall", "galaxy"));
  hall.position.copy(toMoon(hall.position));
  hall.quaternion.premultiply(UNTURN);
  const dome = new THREE.Mesh(hallGeometry(), toon({ vertexColors: true, side: THREE.DoubleSide }));
  dome.scale.setScalar(HALL_SCALE);
  hall.add(dome);
  group.add(hall);

  const perigee = new THREE.Group();
  perigee.position.copy(toMoon(PERIGEE.position));
  perigee.quaternion.copy(UNTURN).multiply(PERIGEE.quaternion);
  perigee.scale.setScalar(PERIGEE.scale);
  perigee.add(buildExterior());
  const lamp = new THREE.OctahedronGeometry(1, 0);
  const lights = BEACONS.map((b) => {
    const m = new THREE.Mesh(lamp, new THREE.MeshBasicMaterial({ color: b.color }));
    m.position.set(...b.pos);
    perigee.add(m);
    return { m, b };
  });
  group.add(perigee, buildFarPlanet("moon"));

  return {
    group,
    perigee,
    update(time: number, still: boolean) {
      hall.visible = gold.visible = trophyCount() > 0;
      for (const { m, b } of lights) m.scale.setScalar(b.size * 2.5 * (still ? 1 : 0.4 + 1.2 * Math.max(0, Math.sin(time * 2.2 - b.phase * Math.PI * 2)) ** 8));
    },
  };
}
