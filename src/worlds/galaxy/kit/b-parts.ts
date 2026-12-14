import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box, type Body } from "../../../engine/physics3d";
import { color, faceted, hash, paint, withOutline } from "../../../engine/style";
import { Y, orient } from "./art";
import type { Builder, Spot } from "./types";

export const beat = (t: number, period: number, offset = 0) => (((t / period + offset) % 1) + 1) % 1;

export const axesOf = (n: Vector3) => {
  const u = Math.abs(n.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  u.projectOnPlane(n).normalize();
  return { u, v: n.clone().cross(u).normalize() };
};

export const SWITCH = { size: 1.1, rise: 0.18, sink: 0.12 };

export interface Switch {
  readonly pressed: boolean;
  set(on: boolean): void;
}

export interface Carrier {
  body: Body;
  object: Object3D;
}

const local = new Vector3();
const inverse = new Matrix4();

export function plate(b: Builder, spot: Spot, onPress: () => void, o: { size?: number; carrier?: Carrier } = {}): Switch {
  const size = o.size ?? SWITCH.size;
  const carrier = o.carrier;
  const body = carrier ? carrier.body : b.still(box(size, SWITCH.rise, size), spot.at.clone().addScaledVector(spot.up, SWITCH.rise / 2), new Quaternion().setFromUnitVectors(Y, spot.up), { name: `${b.planet.id}-switch` });
  const rim = withOutline(new Mesh(paint(faceted(new CylinderGeometry(size * 0.6, size * 0.66, SWITCH.rise * 0.5, 8).translate(0, SWITCH.rise * 0.25, 0)), "dusk", 0.05), b.kit.lit));
  const cap = new Mesh(faceted(new CylinderGeometry(size * 0.42, size * 0.5, SWITCH.rise, 8).translate(0, SWITCH.rise / 2, 0)), b.kit.glow("plum"));
  const base = carrier ? { at: spot.at.clone().addScaledVector(spot.up, -SWITCH.rise), up: spot.up } : spot;
  orient(rim, base);
  orient(cap, base);
  if (carrier) carrier.object.add(rim, cap);
  else b.add(rim, cap);
  let pressed = false;
  const set = (on: boolean) => {
    pressed = on;
    cap.material = b.kit.glow(on ? "gold" : "plum");
    orient(cap, base, on ? -SWITCH.sink : 0);
  };
  const on = () => {
    const c = b.character;
    if (!c.grounded || c.ground?.body !== body) return false;
    if (!carrier) return true;
    inverse.compose(body.position, body.quaternion, new Vector3(1, 1, 1)).invert();
    local.copy(c.feet).applyMatrix4(inverse).sub(spot.at);
    return Math.abs(local.dot(spot.up)) < 0.4 && local.projectOnPlane(spot.up).length() < size * 0.6;
  };
  b.step(() => {
    if (pressed || !on()) return;
    set(true);
    b.note(`${b.planet.id}:switch`);
    onPress();
  });
  return {
    get pressed() {
      return pressed;
    },
    set,
  };
}

function spikes(half: number, seed: number) {
  const n = Math.max(5, Math.round(half * half * 30));
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const s = 0.8 + hash(i, seed, 3) * 0.5;
    const g = new ConeGeometry(0.09 * s, 0.5 * s, 4).translate(0, 0.25 * s - 0.05, 0);
    g.rotateX(Math.sin(i * 1.7) * 0.3).rotateZ(Math.cos(i * 1.3) * 0.3).rotateY(i);
    g.translate((hash(i, seed, 1) * 2 - 1) * half * 0.9, 0, (hash(seed, i, 2) * 2 - 1) * half * 0.9);
    parts.push(g.toNonIndexed());
    g.dispose();
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

export const THORN = { high: 0.9 };

export function thorns(b: Builder, beds: Spot[], half: number, material: Material = b.kit.lit, down: () => boolean = () => false) {
  const parts = beds.map((s, i) => {
    const m = orient(new Group(), s);
    m.updateMatrix();
    return spikes(half, i * 0.7 + 1).applyMatrix4(m.matrix);
  });
  const geometry = paint(faceted(mergeGeometries(parts, false)!), "berry", 0.12);
  parts.forEach((p) => p.dispose());
  const mesh = new Mesh(geometry, material);
  b.add(mesh);
  const d = new Vector3();
  for (const s of beds) {
    const at = s.at.clone();
    const { u, v } = axesOf(s.up);
    b.hazard({ kind: "thistle", at, radius: half * 1.42, active: () => !down(), hit: (feet) => !down() && (d.subVectors(feet, at), Math.abs(d.dot(u)) < half && Math.abs(d.dot(v)) < half && Math.abs(d.dot(s.up)) < THORN.high) });
  }
  return mesh;
}

export function slabMesh(b: Builder, w: number, h: number, d: number, tint: string, top: string) {
  const t = color(top);
  return withOutline(new Mesh(paint(faceted(new BoxGeometry(w, h, d, Math.max(1, Math.round(w / 1.5)), 1, Math.max(1, Math.round(d / 1.5)))), tint, 0.07, (c) => (c.y > h / 2 - 0.01 ? t : null)), b.kit.lit));
}
