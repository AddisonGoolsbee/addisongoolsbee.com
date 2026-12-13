import { ConeGeometry, CylinderGeometry, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { convex, convexGeometry } from "../../../engine/physics3d";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { DESK, LAMP, MONITOR } from "../layout";

export const NOTE = { x: -7, y: 26, w: 4, d: 1.8, z: MONITOR.z - MONITOR.thick / 2 - 0.9 };
export const MONITOR_TOP = MONITOR.bottom + MONITOR.h;

export const DRAWER = { x0: -11, x1: -1, back: 12, front: DESK.d / 2 + 2.5, floor: -4.3, lip: -0.6, wall: 0.3 };

function monitor(k: Kit) {
  k.solid([NOTE.w, 0.08, NOTE.d], new Vector3(NOTE.x, NOTE.y, NOTE.z), "#ffe066", { outline: true });
  k.solid([2.6, 0.06, 1.2], new Vector3(NOTE.x + 4.5, NOTE.y - 5, NOTE.z + 0.3), "#ff9ad0", { collide: false });
  const pole = new Vector3(MONITOR.x + 15.2, MONITOR_TOP + 1.6, MONITOR.z);
  k.solid([0.08, 3.2, 0.08], pole, "#e8edff", { collide: false, outline: false });
  k.solid([1.6, 1, 0.04], pole.clone().add(new Vector3(0.8, 1.05, 0)), "#ff4d6d", { collide: false });
  k.spot(
    "desk-monitor",
    { center: new Vector3(MONITOR.x, MONITOR_TOP + 0.6, MONITOR.z), size: new Vector3(MONITOR.w, 1.4, MONITOR.thick) },
    new Vector3(MONITOR.x + 14, MONITOR_TOP + 0.55, MONITOR.z),
  );
}

function drawer(k: Kit) {
  const { x0, x1, back, front, floor, lip, wall } = DRAWER;
  const edge = DESK.d / 2;
  const top = -DESK.thick;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const wood = "#8a5a35";
  k.solid([w, 0.2, front - back], new Vector3(cx, floor - 0.1, (front + back) / 2), wood);
  k.solid([w + wall * 2, lip - floor, wall], new Vector3(cx, (lip + floor) / 2, front + wall / 2), "#b07a45");
  k.solid([w + wall * 2, top - floor, wall], new Vector3(cx, (top + floor) / 2, back - wall / 2), wood);
  for (const x of [x0 - wall / 2, x1 + wall / 2]) {
    k.solid([wall, top - floor, edge - back], new Vector3(x, (top + floor) / 2, (edge + back) / 2), wood);
    k.solid([wall, lip - floor, front - edge], new Vector3(x, (lip + floor) / 2, (front + edge) / 2), wood);
  }
  k.solid([1.4, 0.3, 0.5], new Vector3(cx, (lip + floor) / 2, front + wall + 0.25), "#ffcf3f", { collide: false });
  const rise = 0.34;
  const steps = Math.ceil((lip - floor) / rise);
  for (let i = 0; i < steps; i++) {
    const h = Math.min(lip - floor, (i + 1) * rise);
    k.solid([0.55, h, 1.1], new Vector3(x1 - 0.4 - i * 0.55, floor + h / 2, front - 0.6), i % 2 ? "#d9a35b" : "#c9934b", { outline: false });
  }
  k.spot("desk-drawer", { center: new Vector3(cx, floor + 0.5, (back + edge) / 2), size: new Vector3(w, 1.2, edge - back) }, new Vector3(x0 + 2, floor + 0.6, back + 1.5));
}

export const SHADE = { x: LAMP.x - 11, y: 20.5, z: LAMP.z + 6.7, r: 1.5, thick: 0.25, bars: 20, cage: 2.3, roof: 2.2 };
export const CORD = { slope: (35 * Math.PI) / 180, w: 0.3, thick: 0.16, sleeve: 6, half: 0.45, high: 2 };
export const CORD_TOP = new Vector3(SHADE.x, SHADE.y + SHADE.thick / 2 - 0.02, SHADE.z + SHADE.r - 0.05);
export const CORD_FOOT = new Vector3(SHADE.x, 0, CORD_TOP.z + CORD_TOP.y / Math.tan(CORD.slope));

function cord(k: Kit) {
  const { x, y, z, r, thick, bars, cage, roof } = SHADE;
  const top = y + thick / 2;
  const disc = new CylinderGeometry(r, r, thick, 14);
  const hull = convexGeometry(disc, 40);
  k.solid([0, 0, 0], new Vector3(x, y, z).add(hull.center), "#1d9a8f", { shape: hull.shape, geometry: disc });
  for (let i = 0; i < bars; i++) {
    const a = ((i + 0.5) / bars) * Math.PI * 2;
    if (Math.cos(a) > Math.cos((1.6 * Math.PI) / bars)) continue;
    k.solid([0.07, cage, 0.07], new Vector3(x + Math.sin(a) * (r - 0.05), top + cage / 2, z + Math.cos(a) * (r - 0.05)), "#ffcf3f", { outline: false });
  }
  const hood = new ConeGeometry(r + 0.1, roof, 14);
  const hoodHull = convexGeometry(hood, 32);
  k.solid([0, 0, 0], new Vector3(x, top + cage + roof / 2, z).add(hoodHull.center), "#ffcf3f", { shape: hoodHull.shape, geometry: hood });
  k.solid([0, 0, 0], new Vector3(x, top + cage + roof + 0.2, z), "#ffcf3f", { geometry: new CylinderGeometry(0.08, 0.08, 0.5, 6), collide: false });

  const along = CORD_TOP.clone().sub(CORD_FOOT);
  const length = along.length();
  const dir = along.normalize();
  const wide = new Vector3(1, 0, 0);
  const n = wide.clone().cross(dir);
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(dir, n, wide));
  const mid = CORD_FOOT.clone().add(CORD_TOP).multiplyScalar(0.5);
  k.solid([length + 0.2, CORD.thick, CORD.w], mid.clone().addScaledVector(n, -CORD.thick / 2), "#26262e", { q, visible: false });
  const tube = new CylinderGeometry(CORD.w / 2, CORD.w / 2, length + 0.2, 6);
  tube.rotateZ(Math.PI / 2);
  k.solid([0, 0, 0], mid.clone().addScaledVector(n, -CORD.w / 2), "#26262e", { q, geometry: tube, collide: false });
  const mouth = CORD.sleeve / Math.sin(CORD.slope);
  const span = length - mouth;
  const wire = new MeshStandardMaterial({ color: "#ffcf3f", transparent: true, opacity: 0.2, roughness: 0.4, depthWrite: false });
  const panel = (s: [number, number], w: [number, number]) => {
    const points = s.flatMap((ss) => w.flatMap((ww) => [mouth, length + ss * Math.tan(CORD.slope)].map((t) => CORD_FOOT.clone().addScaledVector(dir, t).addScaledVector(n, ss).addScaledVector(wide, ww))));
    const { shape, center } = convex(points);
    k.solid([0, 0, 0], center, "#ffcf3f", { shape, geometry: new ConvexGeometry(points.map((p) => p.sub(center))), material: wire, outline: false });
  };
  const lid = CORD.high - CORD.thick;
  for (const side of [-1, 1]) panel([-CORD.thick, lid], [side * CORD.half, side * (CORD.half + 0.06)]);
  panel([lid - 0.03, lid + 0.03], [-CORD.half - 0.06, CORD.half + 0.06]);
  for (let d = 0; d <= span; d += 1.8) {
    const c = CORD_FOOT.clone().addScaledVector(dir, mouth + d);
    for (const side of [-1, 1]) k.solid([0.06, CORD.high, 0.06], c.clone().addScaledVector(n, CORD.high / 2 - CORD.thick).addScaledVector(wide, side * (CORD.half + 0.03)), "#ffcf3f", { q, collide: false, outline: false });
    k.solid([0.06, 0.06, CORD.half * 2 + 0.12], c.clone().addScaledVector(n, CORD.high - CORD.thick), "#ffcf3f", { q, collide: false, outline: false });
  }
  k.solid([2.6, 0.5, 0.9], CORD_FOOT.clone().add(new Vector3(1.6, 0.25, -0.2)), "#e8edff", { collide: false });
  for (let i = 0; i < 3; i++) k.solid([0.3, 0.06, 0.3], CORD_FOOT.clone().add(new Vector3(0.9 + i * 0.7, 0.52, -0.2)), "#303f6f", { collide: false, outline: false });
  k.spot("desk-cord", { center: new Vector3(x, top + 0.5, z), size: new Vector3(r * 1.8, 1, r * 1.8) }, new Vector3(x - 0.4, top + 0.5, z - 0.3));
}

export function mountHidden(host: Host) {
  return mountSpots(host, monitor, drawer, cord);
}
