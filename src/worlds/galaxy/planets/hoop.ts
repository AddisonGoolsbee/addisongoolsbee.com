import { Box3, LatheGeometry, Matrix4, Mesh, OctahedronGeometry, Group, Vector2, Vector3 } from "three";
import { TriMesh, zone } from "../../../engine/physics3d";
import { color, faceted, hash, paint, withOutline } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { registerSky } from "../../../pocket/sky";
import { shaded, type Kit } from "../kit/art";
import { G, beside, facing, globe, mix, on, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { CUBE, DIAL, HOOP, RUSK, YONDER } from "../layout";
import { bore } from "./bore";

export const RING = { inside: 5.5, outside: 9, rail: 0.7, thick: 0.3, clear: 3.8 };
const TOP = HOOP.center.y + RING.thick / 2;

export function ringGeometry() {
  const { inside, outside, rail, thick } = RING;
  const t = thick / 2;
  const pts = [
    new Vector2(inside, t),
    new Vector2(inside, -t),
    new Vector2(outside, -t),
    new Vector2(outside, rail),
    new Vector2(outside - 0.25, rail),
    new Vector2(outside - 0.25, t),
    new Vector2(inside, t),
  ];
  return new LatheGeometry(pts, 28);
}

export const ringPoint = (angle: number): Spot => {
  const r = (RING.inside + RING.outside - 0.4) / 2;
  return { at: new Vector3(HOOP.center.x + Math.cos(angle) * r, TOP, HOOP.center.z + Math.sin(angle) * r), up: new Vector3(0, 1, 0) };
};

const ringAngle = (p: Vector3) => Math.atan2(p.z - HOOP.center.z, p.x - HOOP.center.x);
export const cannonSpot = () => ringPoint(ringAngle(CUBE.center) + 0.65);

function ringBoxes() {
  const { clear, outside } = RING;
  const c = HOOP.center;
  const far = outside + 0.5;
  const y0 = TOP - 0.3;
  const y1 = TOP + 3;
  const box = (x0: number, x1: number, z0: number, z1: number) => new Box3(new Vector3(c.x + x0, y0, c.z + z0), new Vector3(c.x + x1, y1, c.z + z1));
  return [box(clear, far, -far, far), box(-far, -clear, -far, far), box(-clear, clear, clear, far), box(-clear, clear, -far, -clear)];
}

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

export const hoop: Planet = {
  id: "hoop",
  name: "Hoop",
  region: "hoop",
  center: HOOP.center,
  size: RING.outside,
  build(b) {
    registerSky(pocket);
    globe(b, { center: HOOP.center, radius: HOOP.radius, tint: "berry", floor: "plum", seed: 5.5, range: 4.5 });
    for (const region of ringBoxes()) b.zone(zone.plane(new Vector3(0, -G, 0), region.expandByScalar(0.3), { priority: 1, name: "hoop-ring" }));
    const matrix = new Matrix4().makeTranslation(HOOP.center.x, HOOP.center.y, HOOP.center.z);
    b.mesh(TriMesh.fromGeometry(ringGeometry(), matrix, { cell: 1.5, friction: 0.9, restitution: 0.05 }));
    const ring = withOutline(
      new Mesh(
        paint(faceted(ringGeometry()), "paper-dim", 0.05, (c) => {
          const r = Math.hypot(c.x, c.z);
          return c.y > RING.thick ? color("gold") : Math.floor(r * 1.4) % 2 ? color("moon") : null;
        }),
        b.kit.lit,
      ),
    );
    ring.applyMatrix4(matrix);
    b.add(ring);

    const from = ringAngle(CUBE.center);
    const home = facing(HOOP.center, CUBE.center, -0.15);
    b.bloom({ id: "hoop-home", pad: on(HOOP.center, HOOP.radius, home), to: "cube:hoop", tint: "cream" });
    b.arrival(b.spot("cube", ringPoint(from)));
    b.find("sky-grit", "Ring grit", grit(b.kit), ringPoint(from + Math.PI / 2));
    b.jug(ringPoint(from - Math.PI / 2), 1, true);
    b.beacon("hoop", "Hoop", on(HOOP.center, HOOP.radius, new Vector3(0, -1, 0)));
    for (let i = 1; i < 6; i++) b.glint(ringPoint(from + (i * Math.PI) / 3 + 0.25));
    b.glint(ringPoint(from + Math.PI));
    b.glint(on(HOOP.center, HOOP.radius, toward(HOOP.center, ringPoint(from + Math.PI).at)));
    b.glint(on(HOOP.center, HOOP.radius, toward(HOOP.center, ringPoint(from + Math.PI).at).setY(-0.5).normalize()));
    const onDir = facing(HOOP.center, RUSK.center, 0.4);
    b.bloom({ id: "hoop-on", pad: on(HOOP.center, HOOP.radius, onDir), to: "rusk:hoop", tint: "gold" });
    b.spot("rusk", beside(HOOP.center, HOOP.radius, onDir, 1.8));
    b.bloom({ id: "hoop-dial", pad: on(HOOP.center, HOOP.radius, facing(HOOP.center, DIAL.center, 0.3)), to: "dial:hoop", tint: "go" });
    b.spot("dial", beside(HOOP.center, HOOP.radius, facing(HOOP.center, DIAL.center, 0.3), 1.8));
    bore(b, cannonSpot(), mix([toward(cannonSpot().at, YONDER.center), 1], [cannonSpot().up, 0.6]));
  },
};
