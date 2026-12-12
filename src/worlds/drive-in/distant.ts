import { AdditiveBlending, BoxGeometry, CircleGeometry, Group, Mesh, MeshBasicMaterial, type Matrix4 } from "three";
import { toon, withOutline } from "../../engine/style";
import { BOOTH, LOT, SCREEN, nucleusGeometry } from "./lot";
import { LIGHT, landing } from "./routes";
import { buildTail } from "./sky";

const CARS: [number, number, string][] = [
  [-12.5, -7.5, "#ff4d6d"],
  [-2.5, -7.5, "#7fe283"],
  [12.5, -7.5, "#ffcf3f"],
  [-7.5, -1.5, "#5fd6e8"],
  [7.5, -1.5, "#a26bff"],
  [-12.5, 4.5, "#ff9ad0"],
  [2.5, 4.5, "#e8edff"],
  [12.5, 4.5, "#ff4d6d"],
];

export function glow() {
  const m = new Mesh(new CircleGeometry(1, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#fff5dc", transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }));
  m.scale.set(LIGHT.r / Math.sin(LIGHT.pitch) / 2, 1, LIGHT.r);
  m.rotation.y = LIGHT.bearing - Math.PI / 2;
  landing(m.position).setY(0.04);
  return m;
}

export function buildDistantLot(place: Matrix4) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  group.matrix.copy(place);
  group.add(withOutline(new Mesh(nucleusGeometry(), toon("#ffffff", { vertexColors: true }))));
  const asphalt = new Mesh(new BoxGeometry(LOT.w, 0.1, LOT.back - LOT.front), toon("#3a3a4e"));
  asphalt.position.set(0, -0.03, (LOT.back + LOT.front) / 2);
  group.add(asphalt);
  const frame = new Mesh(new BoxGeometry(SCREEN.w + 0.6, SCREEN.h + 0.6, 0.3), toon("#e8edff"));
  frame.position.set(0, SCREEN.center.y, SCREEN.z);
  const face = new Mesh(new BoxGeometry(SCREEN.w, SCREEN.h, 0.05), new MeshBasicMaterial({ color: "#b8c2e8" }));
  face.position.set(0, SCREEN.center.y, SCREEN.z + 0.18);
  group.add(frame, face);
  const booth = new Mesh(new BoxGeometry(BOOTH.w, BOOTH.h, BOOTH.d), toon("#c7b8a0"));
  booth.position.set(BOOTH.x, BOOTH.h / 2, BOOTH.z);
  group.add(booth);
  for (const [x, z, color] of CARS) {
    const car = new Mesh(new BoxGeometry(1.9, 1.3, 4.2), toon(color));
    car.position.set(x, 0.65, z);
    group.add(car);
  }
  group.add(glow());
  const tail = buildTail();
  group.add(tail.group);
  return { group, update: tail.update };
}
