import { AdditiveBlending, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Matrix4 } from "three";
import { World } from "../../engine/physics3d";
import { REACH } from "../drive-in/routes";
import { buildIsland } from "./build";
import { COMET, LENS, cometDir } from "./routes";

export function buildDistantLighthouse(place: Matrix4) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  group.matrix.copy(place);
  group.add(buildIsland(new World()).group);
  const lamp = new Mesh(new IcosahedronGeometry(0.5, 1), new MeshBasicMaterial({ color: COMET.color }));
  lamp.position.copy(LENS);
  group.add(lamp);
  const dir = cometDir();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
  for (const [r0, r1, opacity] of [
    [0.35, 2.4, 0.07],
    [0.2, 0.9, 0.16],
  ]) {
    const m = new Mesh(new CylinderGeometry(r1, r0, COMET.far + REACH, 16, 1, true), new MeshBasicMaterial({ color: COMET.color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
    m.quaternion.copy(q);
    m.position.copy(LENS).addScaledVector(dir, (COMET.far + REACH) / 2);
    group.add(m);
  }
  return group;
}
