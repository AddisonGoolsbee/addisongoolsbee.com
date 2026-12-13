import { BufferAttribute, Group, InstancedMesh, Matrix4, Vector3, type BufferGeometry, type Color } from "three";
import type { M3 } from "./lorentz";
import { ink, surface, type HyperUniforms } from "./warp";

interface Part {
  mesh: InstancedMesh;
  outline: InstancedMesh | null;
  count: number;
}

function hullNormals(geometry: BufferGeometry) {
  if (geometry.getAttribute("hullNormal")) return;
  const pos = geometry.getAttribute("position");
  const nor = geometry.getAttribute("normal");
  const sums = new Map<string, Vector3>();
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const s = sums.get(k) ?? new Vector3();
    s.add(new Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)));
    sums.set(k, s);
  }
  const hull = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sums.get(key(i))!.clone().normalize();
    hull.set([s.x, s.y, s.z], i * 3);
  }
  geometry.setAttribute("hullNormal", new BufferAttribute(hull, 3));
}

const tmp = new Matrix4();

export class Parts {
  readonly group = new Group();
  private parts = new Map<string, Part>();

  constructor(private u: HyperUniforms) {
    this.group.name = "hyper-parts";
  }

  define(name: string, geometry: BufferGeometry, o: { capacity: number; tint?: Color; glow?: number; clear?: number; outline?: boolean }) {
    const mesh = new InstancedMesh(geometry, surface(this.u, { tint: o.tint, glow: o.glow, clear: o.clear, vertexColors: !!geometry.getAttribute("color") }), o.capacity);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = name;
    mesh.raycast = () => {};
    mesh.renderOrder = -2000;
    this.group.add(mesh);
    let outline: InstancedMesh | null = null;
    if (o.outline !== false) {
      hullNormals(geometry);
      outline = new InstancedMesh(geometry, ink(this.u), o.capacity);
      outline.instanceMatrix = mesh.instanceMatrix;
      outline.frustumCulled = false;
      outline.renderOrder = -2000;
      outline.count = 0;
      outline.raycast = () => {};
      this.group.add(outline);
    }
    this.parts.set(name, { mesh, outline, count: 0 });
  }

  begin() {
    for (const p of this.parts.values()) p.count = 0;
  }

  put(name: string, m: M3, tint?: Color) {
    const p = this.parts.get(name)!;
    if (p.count >= p.mesh.instanceMatrix.count) return;
    tmp.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
    if (tint) p.mesh.setColorAt(p.count, tint);
    p.mesh.setMatrixAt(p.count++, tmp);
  }

  end() {
    for (const p of this.parts.values()) {
      p.mesh.count = p.count;
      if (p.outline) p.outline.count = p.count;
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
    }
  }

  get instances() {
    let n = 0;
    for (const p of this.parts.values()) n += p.count;
    return n;
  }

  get triangles() {
    const per: Record<string, number> = {};
    for (const [name, p] of this.parts) {
      const g = p.mesh.geometry;
      const tris = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
      per[name] = p.count * tris * (p.outline ? 2 : 1);
    }
    return per;
  }

  dispose() {
    for (const p of this.parts.values()) {
      p.mesh.geometry.dispose();
      (p.mesh.material as { dispose(): void }).dispose();
      (p.outline?.material as { dispose(): void } | undefined)?.dispose();
      p.mesh.dispose();
    }
    this.parts.clear();
    this.group.removeFromParent();
  }
}

