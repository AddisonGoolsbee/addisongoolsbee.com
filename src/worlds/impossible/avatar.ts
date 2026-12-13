import { CylinderGeometry, Group, IcosahedronGeometry, Mesh, Vector3 } from "three";
import type { CharacterController } from "../../engine/physics3d";
import { faceted, paint, withOutline } from "../../engine/style";
import { painted } from "./kit";

export function buildAvatar() {
  const group = new Group();
  group.name = "you";
  const body = withOutline(new Mesh(paint(faceted(new CylinderGeometry(0.2, 0.28, 1.15, 7)), "lagoon-deep", 0.05), painted()));
  body.position.y = 0.72;
  const head = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(0.17, 0)), "moonlit", 0.04), painted()));
  head.position.y = 1.5;
  const visor = new Mesh(paint(faceted(new IcosahedronGeometry(0.1, 0)), "gold", 0.02), painted());
  visor.scale.set(1.1, 0.55, 0.6);
  visor.position.set(0, 1.52, -0.12);
  group.add(body, head, visor);
  const feet = new Vector3();
  return {
    group,
    follow(c: CharacterController, alpha: number) {
      feet.lerpVectors(c.body.previous.position, c.body.position, alpha).addScaledVector(c.up, -c.ride);
      group.position.copy(feet);
      group.quaternion.copy(c.view(0, group.quaternion));
      group.scale.setScalar(c.o.height / 1.75);
    },
  };
}
