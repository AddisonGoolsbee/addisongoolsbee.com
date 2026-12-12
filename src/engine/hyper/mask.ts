import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3, type PerspectiveCamera } from "three";

const DEPTH = 0.2;
const FAR = 400;

export function createMask() {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(6 * 6 * 3);
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }));
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = -1000;
  mesh.name = "hyper-mask";

  const view: Vector3[] = [0, 1, 2, 3].map(() => new Vector3());
  const world = new Vector3();
  const tmp = new Vector3();

  const clip = (poly: Vector3[]) => {
    const out: Vector3[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const ina = a.z < -DEPTH;
      const inb = b.z < -DEPTH;
      if (ina) out.push(a.clone());
      if (ina !== inb) out.push(a.clone().lerp(b, (-DEPTH - a.z) / (b.z - a.z)));
    }
    return out.map((p) => p.multiplyScalar(-DEPTH / p.z));
  };

  return {
    mesh,
    update(camera: PerspectiveCamera, corners: Vector3[], on: boolean) {
      mesh.visible = on;
      if (!on) return;
      camera.updateMatrixWorld();
      const inverse = camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      corners.forEach((c, i) => view[i].copy(c).applyMatrix4(inverse));
      const hole = clip(view);
      const w = camera.matrixWorld;
      let n = 0;
      const put = (v: Vector3) => {
        world.copy(v).applyMatrix4(w);
        positions[n++] = world.x;
        positions[n++] = world.y;
        positions[n++] = world.z;
      };
      if (hole.length < 3) {
        const s = FAR;
        const quad = [new Vector3(-s, -s, -DEPTH), new Vector3(s, -s, -DEPTH), new Vector3(s, s, -DEPTH), new Vector3(-s, s, -DEPTH)];
        for (const i of [0, 1, 2, 0, 2, 3]) put(quad[i]);
      } else {
        const center = hole.reduce((s, p) => s.add(p), new Vector3()).divideScalar(hole.length);
        const far = hole.map((p) => tmp.copy(p).sub(center).setZ(0).normalize().multiplyScalar(FAR).add(p).setZ(-DEPTH).clone());
        for (let i = 0; i < hole.length; i++) {
          const j = (i + 1) % hole.length;
          for (const v of [hole[i], hole[j], far[j], hole[i], far[j], far[i]]) put(v);
        }
      }
      positions.fill(0, n);
      geometry.attributes.position.needsUpdate = true;
      geometry.setDrawRange(0, n / 3);
    },
    dispose() {
      geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.removeFromParent();
    },
  };
}
