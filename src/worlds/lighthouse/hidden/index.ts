import { CylinderGeometry, Mesh, Quaternion, Vector3 } from "three";
import { convex } from "../../../engine/physics3d";
import { faceted, toon, withOutline } from "../../../engine/style";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { DEG, TOWER, at } from "../build";

const Y = new Vector3(0, 1, 0);
const yawQ = (a: number) => new Quaternion().setFromAxisAngle(Y, a);

export const CONE = { base: TOWER.roof, apex: TOWER.roof + 1.9, radius: TOWER.outer + 0.45 };
export const BRACKETS = [
  { a: 258 * DEG, y: 5.3 },
  { a: 270 * DEG, y: 6.0 },
  { a: 282 * DEG, y: 6.7 },
];
export const BRACKET = { r0: 3.0, r1: 3.75, w: 0.52, thick: 0.1 };
export const SHELF = { a: 45 * DEG, r0: TOWER.outer, r1: TOWER.outer + 1, w: 1.4, top: 2.85, thick: 0.15 };
export const BUOY = { a: 45 * DEG, r: 8.2, radius: 0.5, h: 1.2, mass: 140 };

function finial(k: Kit) {
  const pts = [new Vector3(0, CONE.apex - CONE.base, 0)];
  for (let i = 0; i < 8; i++) pts.push(at(i * 45 * DEG + 22.5 * DEG, CONE.radius, 0));
  const hull = convex(pts);
  k.solid([0.01, 0.01, 0.01], hull.center.clone().setY(hull.center.y + CONE.base), "#000000", { shape: hull.shape, visible: false });
  const brass = "#d9a441";
  const { r0, r1, w, thick } = BRACKET;
  for (const b of BRACKETS) {
    const q = yawQ(b.a);
    k.solid([w, thick, r1 - r0], at(b.a, (r0 + r1) / 2, b.y - thick / 2), brass, { q });
    k.solid([0.06, 0.06, r1 - TOWER.outer], at(b.a, (TOWER.outer + r1) / 2, b.y - thick - 0.12), brass, { q, collide: false, outline: false });
    const curl = k.mesh(faceted(new CylinderGeometry(0.09, 0.09, w * 0.8, 6)), toon(brass));
    curl.position.copy(at(b.a, r1 - 0.05, b.y - thick - 0.06));
    curl.quaternion.copy(q).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2));
    k.group.add(curl);
  }
  k.spot("lighthouse-finial", { center: new Vector3(0, CONE.apex - 0.55, 0), size: new Vector3(2.2, 1.4, 2.2) }, at(40 * DEG, 0.55, CONE.apex - 0.05));
}

function shelf(k: Kit) {
  const { a, r0, r1, w, top, thick } = SHELF;
  const q = yawQ(a);
  k.solid([w, thick, r1 - r0], at(a, (r0 + r1) / 2, top - thick / 2), "#6b4a32", { q });
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) {
    const leg = at(a, (r0 + r1) / 2, top - thick - 0.35).add(new Vector3(x, 0, 0).applyQuaternion(q));
    k.solid([0.08, 0.7, r1 - r0 - 0.1], leg, "#4b3424", { q, collide: false });
  }
  const pts: Vector3[] = [];
  const { radius, h, mass } = BUOY;
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    pts.push(new Vector3(Math.sin(t) * radius, -h / 2, Math.cos(t) * radius), new Vector3(Math.sin(t) * radius, h / 2, Math.cos(t) * radius));
  }
  const hull = convex(pts);
  const buoy = withOutline(new Mesh(faceted(new CylinderGeometry(radius, radius, h, 8)), toon("berry")));
  const band = new Mesh(faceted(new CylinderGeometry(radius + 0.02, radius + 0.02, 0.22, 8)), toon("paper"));
  buoy.add(band);
  const home = at(BUOY.a, BUOY.r, h / 2 + 0.01);
  const body = k.loose(hull.shape, buoy, home, { mass, label: "Buoy", name: "lighthouse-buoy", friction: 0.3, grab: false });
  k.step(() => {
    if (body.position.y < -20) body.teleport(home);
  });
  k.spot("lighthouse-shelf", { center: at(a, (r0 + r1) / 2, top + 0.5), size: new Vector3(1.6, 1.2, 1.6) }, at(a + 8 * DEG, (r0 + r1) / 2, top + 0.4));
}

export function mountHidden(host: Host) {
  return mountSpots(host, finial, shelf);
}
