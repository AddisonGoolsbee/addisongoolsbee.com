import { Vector3 } from "three";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";
import { DESK, MONITOR } from "../layout";

export const NOTE = { x: -7, y: 26, w: 4, d: 1.8, z: MONITOR.z - MONITOR.thick / 2 - 0.9 };
export const MONITOR_TOP = MONITOR.bottom + MONITOR.h;

export const DRAWER = { x0: -11, x1: -1, back: 12, front: DESK.d / 2 + 2.5, floor: -4.3, lip: -0.6, wall: 0.3 };

function monitor(k: Kit) {
  k.solid([NOTE.w, 0.08, NOTE.d], new Vector3(NOTE.x, NOTE.y, NOTE.z), "#ffe066", { outline: true });
  k.solid([2.6, 0.06, 1.2], new Vector3(NOTE.x + 4.5, NOTE.y - 5, NOTE.z + 0.3), "#ff9ad0", { collide: false });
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

export function mountHidden(host: Host) {
  return mountSpots(host, monitor, drawer);
}
