import { BoxGeometry, CylinderGeometry, Group, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { box, type Body, type World } from "../../engine/physics3d";
import { faceted, paint, toon, withOutline } from "../../engine/style";
import { painted } from "./kit";
import { LAB_DOOR } from "./layout";

export const LEAF = { open: 1.55, thick: 0.06, gap: 0.05 };

const POST = 0.14;

function part(size: [number, number, number], tint: string) {
  return withOutline(new Mesh(paint(faceted(new BoxGeometry(...size)), tint, 0.04), painted()));
}

export function buildLabDoor(world: World, at: Matrix4) {
  const [w, h] = LAB_DOOR;
  const group = new Group();
  at.decompose(group.position, group.quaternion, group.scale);
  const bodies: Body[] = [];
  const fixed = (size: [number, number, number], tint: string, local: Vector3) => {
    const mesh = part(size, tint);
    mesh.position.copy(local);
    group.add(mesh);
    group.updateMatrixWorld(true);
    const p = mesh.getWorldPosition(new Vector3());
    const q = mesh.getWorldQuaternion(new Quaternion());
    bodies.push(world.add({ shape: box(...size), kind: "static", position: p, quaternion: q, friction: 0.8 }));
  };
  for (const side of [-1, 1]) {
    fixed([POST, h + POST, 0.22], "night", new Vector3(side * (w / 2 + POST / 2), (h + POST) / 2, 0));
    const foot = part([POST + 0.12, 0.08, 0.5], "ink");
    foot.position.set(side * (w / 2 + POST / 2), 0.04, 0);
    group.add(foot);
  }
  fixed([w + POST * 2, POST, 0.22], "night", new Vector3(0, h + POST / 2, 0));
  const trimTop = new Mesh(new BoxGeometry(w + POST * 2 + 0.04, 0.04, 0.24), toon("gold"));
  trimTop.position.set(0, h + POST + 0.02, 0);
  group.add(trimTop);

  const hinge = new Group();
  hinge.position.set(-w / 2, 0, LEAF.gap);
  group.add(hinge);
  const leaf = part([w - 0.02, h - 0.02, LEAF.thick], "plum-deep");
  leaf.position.set(w / 2, h / 2, 0);
  hinge.add(leaf);
  for (const [y, s] of [
    [h * 0.72, 0.5],
    [h * 0.3, 0.5],
  ] as const) {
    const panel = new Mesh(paint(faceted(new BoxGeometry((w - 0.3) * s * 2, h * 0.3, 0.02)), "plum", 0.05), painted());
    panel.position.set(0, y - h / 2, LEAF.thick / 2 + 0.01);
    leaf.add(panel);
  }
  const knob = new Mesh(faceted(new CylinderGeometry(0.045, 0.045, 0.1, 8)), toon("gold"));
  knob.rotation.x = Math.PI / 2;
  knob.position.set(w / 2 - 0.14, -0.08, LEAF.thick / 2 + 0.05);
  leaf.add(knob);
  group.updateMatrixWorld(true);
  const leafBody = world.add({
    shape: box(w - 0.02, h - 0.02, LEAF.thick),
    kind: "kinematic",
    position: leaf.getWorldPosition(new Vector3()),
    quaternion: leaf.getWorldQuaternion(new Quaternion()),
  });
  const hingeAt = hinge.getWorldPosition(new Vector3());
  let open = 0;
  const target = new Vector3();
  const turn = new Quaternion();
  return {
    group,
    leaf: leaf as Object3D,
    hingeAt,
    get open() {
      return open;
    },
    swing(by: number) {
      const next = Math.max(0, Math.min(LEAF.open, open + by));
      const took = next - open;
      open = next;
      hinge.rotation.y = -open;
      hinge.updateMatrixWorld(true);
      return took;
    },
    step(h: number) {
      leafBody.drive(leaf.getWorldPosition(target), leaf.getWorldQuaternion(turn), h);
    },
    dispose() {
      for (const b of bodies) world.remove(b);
      world.remove(leafBody);
    },
  };
}

export type LabDoor = ReturnType<typeof buildLabDoor>;
