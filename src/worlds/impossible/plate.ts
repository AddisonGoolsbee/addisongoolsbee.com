import { BoxGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { box, type Body } from "../../engine/physics3d";
import { color, faceted, paint, withOutline } from "../../engine/style";
import { WALL, painted, world, type Build } from "./kit";
import { DIMPLES, DOOR_H, DOOR_W, FOYER, FOYER_HOLES } from "./layout";

const RATE = 1.4;

export function buildPlate(b: Build) {
  const lights = DIMPLES.map(([x, z]) => {
    const rim = withOutline(new Mesh(paint(faceted(new CylinderGeometry(0.3, 0.34, 0.03, 10)), "ink", 0.02), painted()));
    rim.position.copy(world(b, [x, 0.015, z]));
    const glow = new MeshBasicMaterial({ color: color("muted"), toneMapped: false });
    const disc = new Mesh(new CylinderGeometry(0.2, 0.2, 0.034, 10), glow);
    rim.add(disc);
    b.group.add(rim);
    return { at: world(b, [x, 0, z]), glow, lit: false };
  });
  const hole = FOYER_HOLES.watched;
  const z = FOYER.center[2] + FOYER.size[2] / 2 + WALL / 2 - 0.07;
  const closed = world(b, [FOYER.center[0] + hole.at, DOOR_H / 2, z]);
  const slab = new Mesh(paint(faceted(new BoxGeometry(DOOR_W, DOOR_H, 0.08)), "gold-deep", 0.04), painted());
  slab.position.copy(closed);
  b.group.add(slab);
  const body: Body = b.world.add({ shape: box(DOOR_W, DOOR_H, 0.08), kind: "kinematic", position: closed.clone() });
  let lift = 0;
  const target = new Vector3();
  const still = new Quaternion();
  return {
    get lift() {
      return lift;
    },
    get lit() {
      return lights.filter((l) => l.lit).length;
    },
    step(h: number, bodies: Body[]) {
      for (const l of lights) {
        const on = bodies.some((q) => Math.hypot(q.position.x - l.at.x, q.position.z - l.at.z) < 0.26 && q.position.y - l.at.y < 0.6);
        if (on !== l.lit) l.glow.color.set(color(on ? "gold" : "muted"));
        l.lit = on;
      }
      const goal = lights.every((l) => l.lit) ? DOOR_H : 0;
      lift = goal > lift ? Math.min(goal, lift + RATE * h) : Math.max(goal, lift - RATE * h);
      target.copy(closed).setY(closed.y + lift);
      body.drive(target, still, h);
      slab.position.copy(target);
    },
    dispose() {
      b.world.remove(body);
    },
  };
}
