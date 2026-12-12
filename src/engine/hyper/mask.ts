import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from "three";

const FAR = 400;

export function createMask(origin: Vector3, axis: Vector3, forward: Vector3, width: number, height: number) {
  const w = width / 2;
  const quads: [number, number, number, number][] = [
    [-FAR, -w, -FAR, FAR],
    [w, FAR, -FAR, FAR],
    [-w, w, -FAR, 0],
    [-w, w, height, FAR],
  ];
  const positions: number[] = [];
  for (const [u0, u1, y0, y1] of quads)
    for (const [u, y] of [
      [u0, y0],
      [u1, y0],
      [u1, y1],
      [u0, y0],
      [u1, y1],
      [u0, y1],
    ])
      positions.push(u, y, 0);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }));
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(new Matrix4().makeBasis(axis, new Vector3(0, 1, 0), forward).setPosition(origin));
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = -1000;
  mesh.name = "hyper-mask";
  mesh.visible = false;
  return {
    mesh,
    update(on: boolean) {
      mesh.visible = on;
    },
    dispose() {
      geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.removeFromParent();
    },
  };
}
