import { BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, Quaternion, SRGBColorSpace, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rgb } from "../../palette";
import { box, TriMesh, type Body, type World } from "../physics3d";

export const HATCH_SHAFT = {
  radius: 0.96,
  lip: 0.2,
  sides: 16,
  row: 16 / 6,
  fade: 16,
  rung: { radius: 0.86, first: 0.15, spacing: 0.42, size: [0.06, 0.06, 0.55] as [number, number, number], fade: 14 * 0.42 },
};

const srgb = (name: "dusk" | "gold", k: number) => {
  const [r, g, b] = rgb(name);
  return new Color().setRGB(r * k, g * k, b * k, SRGBColorSpace);
};

export const liningTone = (fromLip: number) => srgb("dusk", 1.1 * Math.pow(Math.max(0, 1 - fromLip / HATCH_SHAFT.fade), 3.5));

export const rungTone = (depth: number) => {
  const { first, fade } = HATCH_SHAFT.rung;
  return srgb("gold", 0.25 + 0.75 * Math.pow(Math.max(0, 1 - (depth - first) / fade), 2.5));
};

export function rungDepths(depth: number) {
  const { first, spacing, size } = HATCH_SHAFT.rung;
  const out: number[] = [];
  for (let i = 0; first + i * spacing + size[1] / 2 <= depth; i++) out.push(first + i * spacing);
  return out;
}

function liningGeometry(depth: number) {
  const { radius, lip, sides, row } = HATCH_SHAFT;
  const length = lip + depth;
  const rows: number[] = [];
  for (let s = 0; s < length - 1e-6; s += row) rows.push(s);
  rows.push(length);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  for (const s of rows) {
    const c = liningTone(s);
    for (let x = 0; x <= sides; x++) {
      const a = (x / sides) * Math.PI * 2;
      positions.push(radius * Math.sin(a), lip - s, radius * Math.cos(a));
      normals.push(Math.sin(a), 0, Math.cos(a));
      colors.push(c.r, c.g, c.b);
    }
  }
  const index: number[] = [];
  for (let y = 0; y < rows.length - 1; y++)
    for (let x = 0; x < sides; x++) {
      const a = y * (sides + 1) + x;
      const b = a + sides + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
  g.setIndex(index);
  return g;
}

function rungGeometry(depths: number[]) {
  const { radius, size } = HATCH_SHAFT.rung;
  const parts = depths.map((d) => {
    const g = new BoxGeometry(...size).toNonIndexed();
    g.translate(radius, -d, 0);
    const c = rungTone(d);
    const n = g.getAttribute("position").count;
    g.setAttribute("color", new BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  });
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

export interface HatchShaft {
  group: Group;
  lining: Mesh;
  rungs: Mesh;
  depth: number;
  depths: number[];
}

export function buildHatchShaft(depth: number): HatchShaft {
  const group = new Group();
  group.name = "hatch-shaft";
  const lining = new Mesh(liningGeometry(depth), new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }));
  lining.name = "hatch-shaft-lining";
  const depths = rungDepths(depth);
  const rungs = new Mesh(rungGeometry(depths), new MeshBasicMaterial({ vertexColors: true, fog: false }));
  rungs.name = "hatch-shaft-rungs";
  group.add(lining, rungs);
  return { group, lining, rungs, depth, depths };
}

export function addHatchShaftColliders(world: World, shaft: HatchShaft) {
  shaft.group.updateWorldMatrix(true, true);
  const lining = world.addMesh(TriMesh.fromGeometry(shaft.lining.geometry, shaft.lining.matrixWorld, { cell: 1, friction: 0.9, restitution: 0.1 }));
  const quaternion = shaft.group.getWorldQuaternion(new Quaternion());
  const rungs: Body[] = shaft.depths.map((d) =>
    world.add({
      shape: box(...HATCH_SHAFT.rung.size),
      kind: "static",
      position: shaft.group.localToWorld(new Vector3(HATCH_SHAFT.rung.radius, -d, 0)),
      quaternion,
      friction: 0.9,
      restitution: 0.1,
      grabbable: false,
      name: "rung",
    }),
  );
  return {
    lining,
    rungs,
    remove() {
      world.removeMesh(lining);
      for (const b of rungs) world.remove(b);
    },
  };
}
