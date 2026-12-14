import { Box3, BufferAttribute, BufferGeometry, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, Material, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Points, PointsMaterial, Quaternion, TorusGeometry, Vector2, Vector3 } from "three";
import { TriMesh, box, frameQuaternion, sphere, zone } from "../../../engine/physics3d";
import { color, faceted, hash, paint, rock, toon, withOutline } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { registerSky } from "../../../pocket/sky";
import { orient, shaded, slab, thistle, type Kit } from "../kit/art";
import { G, beside, facing, mix, on, perpendicular } from "../kit/place";
import { WARPS, warp } from "./warp";
import type { Builder, Planet, Spot } from "../kit/types";
import { EWER, LOCKET, LOCKET_HOLE } from "../layout";

export const SHELL = { inner: 7.2, core: 1.3, hole: 0.21, coreReach: 2.2, chute: 1.05 };
export const HOLE_AXIS = LOCKET_HOLE;
export const FRAME = { half: 1.7, wall: 0.4, height: 4.8 };

const C = LOCKET.center;
const SIDE = perpendicular(HOLE_AXIS);
const ACROSS = HOLE_AXIS.clone().cross(SIDE).normalize();
const BOTTOM = HOLE_AXIS.clone().negate();

export const inside = (d: Vector3): Spot => {
  const n = d.clone().normalize();
  return { at: C.clone().addScaledVector(n, SHELL.inner), up: n.negate() };
};

export const insideAt = (polar: number, az: number) => inside(mix([BOTTOM, Math.cos(polar)], [SIDE, Math.sin(polar) * Math.cos(az)], [ACROSS, Math.sin(polar) * Math.sin(az)]));

export const LOCKET_SPOTS = {
  frame: inside(BOTTOM),
  compass: on(C, SHELL.core, BOTTOM),
  pillar: insideAt(1.25, 0.4),
  beds: [insideAt(0.62, 0.3), insideAt(0.66, 1.5), insideAt(0.6, 2.7), insideAt(0.64, 3.9), insideAt(0.62, 5.1)],
  checkpoint: insideAt(1.0, 2.1),
};

export function shellGeometry() {
  const R = LOCKET.radius;
  const { inner: r, hole } = SHELL;
  const pts: Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI - (i / 14) * (Math.PI - hole);
    pts.push(new Vector2(Math.max(0, R * Math.sin(a)), R * Math.cos(a)));
  }
  for (let i = 0; i <= 13; i++) {
    const a = hole + (i / 13) * (Math.PI - hole);
    pts.push(new Vector2(Math.max(0, r * Math.sin(a)), r * Math.cos(a)));
  }
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;
  return new LatheGeometry(pts, 18);
}

export const shellMatrix = () => new Matrix4().compose(C, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), HOLE_AXIS), new Vector3(1, 1, 1));

function bottle(kit: Kit) {
  const g = new Group();
  const glass = new Mesh(faceted(new CylinderGeometry(0.13, 0.16, 0.34, 7)), toon("crystal", { transparent: true }));
  (glass.material as Material).opacity = 0.8;
  glass.position.y = 0.17;
  const neck = shaded(kit, new CylinderGeometry(0.06, 0.08, 0.1, 7), "crystal", 0.02, false);
  neck.position.y = 0.39;
  const cork = shaded(kit, new CylinderGeometry(0.065, 0.06, 0.07, 6), "#b07a45", 0.05, false);
  cork.position.y = 0.47;
  const glow = new Mesh(new IcosahedronGeometry(0.07, 0), new MeshBasicMaterial({ color: color("starlight") }));
  glow.position.y = 0.17;
  g.add(withOutline(glass), neck, cork, glow);
  return g;
}

function frameWalls(b: Builder) {
  const f = LOCKET_SPOTS.frame;
  const q = frameQuaternion(f.up, SIDE);
  const { half, wall, height } = FRAME;
  const sink = 0.4;
  const tall = height + sink;
  for (const [x, z, w, d] of [
    [half + wall / 2, 0, wall, half * 2 + wall * 2],
    [-half - wall / 2, 0, wall, half * 2 + wall * 2],
    [0, half + wall / 2, half * 2, wall],
    [0, -half - wall / 2, half * 2, wall],
  ]) {
    const at = new Vector3(x, tall / 2 - sink, z).applyQuaternion(q).add(f.at);
    b.still(box(w, tall, d), at, q, { name: "locket-frame" });
    const m = slab(b.kit, w, tall, d, "plum", "gold");
    m.position.copy(at);
    m.quaternion.copy(q);
    b.add(m);
  }
}

export const locket: Planet = {
  id: "locket",
  name: "Locket",
  region: "locket",
  center: C,
  size: LOCKET.radius,
  build(b) {
    registerSky(pocket);
    const R = LOCKET.radius;
    b.zone(zone.sphere(C, R, { g: G, range: 9, name: "locket" }));
    b.zone(zone.shell(C, SHELL.inner, { g: G, range: SHELL.inner - SHELL.core - SHELL.coreReach, priority: 1, name: "locket-inside" }));
    b.zone(zone.sphere(C, SHELL.core, { g: G, range: SHELL.coreReach, priority: 2, name: "locket-core" }));
    const k = SHELL.chute;
    b.zone(zone.plane(HOLE_AXIS.clone().multiplyScalar(-G), new Box3(new Vector3(C.x - k, C.y + SHELL.core + SHELL.coreReach, C.z - k), new Vector3(C.x + k, C.y + R + 3, C.z + k)), { priority: 3, name: "locket-chute" }));

    b.mesh(TriMesh.fromGeometry(shellGeometry(), shellMatrix(), { cell: 1.5, friction: 0.9, restitution: 0.05 }));
    b.still(sphere(SHELL.core), C);
    const shell = withOutline(new Mesh(paint(faceted(shellGeometry()), "portal", 0.08, (p) => (p.length() < SHELL.inner + 0.05 ? (Math.sin(p.x * 1.3) * Math.sin(p.z * 1.1) > 0.55 ? color("plum") : color("plum-deep")) : p.y > R * 0.75 ? color("gold") : p.y > R * 0.55 ? color("plum") : null)), b.kit.lit));
    shell.applyMatrix4(shellMatrix());
    b.add(shell);
    const core = withOutline(new Mesh(paint(rock(SHELL.core, 9.2, 1, 0.08, 1), "gold", 0.08), b.kit.lit));
    core.position.copy(C);
    b.add(core);
    const lip = new Mesh(paint(faceted(new TorusGeometry(R * Math.sin(SHELL.hole) + 0.15, 0.22, 4, 18)), "gold", 0.05), b.kit.lit);
    orient(lip, { at: C.clone().addScaledVector(HOLE_AXIS, R * Math.cos(SHELL.hole)), up: HOLE_AXIS });
    lip.rotateX(Math.PI / 2);
    b.add(lip);

    const glints: number[] = [];
    for (let i = 0; i < 140; i++) {
      const u = hash(i, 4, 9) * 2 - 1;
      const a = hash(9, i, 4) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (d.angleTo(HOLE_AXIS) < SHELL.hole + 0.1) continue;
      glints.push(...C.clone().addScaledVector(d, SHELL.inner - 0.06).toArray());
    }
    const gg = new BufferGeometry();
    gg.setAttribute("position", new BufferAttribute(new Float32Array(glints), 3));
    b.add(new Points(gg, new PointsMaterial({ color: color("starlight"), size: 2.2, sizeAttenuation: false })));

    const motes = new MeshBasicMaterial({ color: color("crystal"), transparent: true, opacity: 0.7, depthWrite: false });
    const moteGeo = new OctahedronGeometry(0.08, 0);
    const stream = Array.from({ length: 14 }, (_, i) => {
      const m = new Mesh(moteGeo, motes);
      b.add(m);
      const a = i * 2.399;
      return { m, s: i / 14, off: SIDE.clone().multiplyScalar(Math.cos(a) * 0.7).addScaledVector(ACROSS, Math.sin(a) * 0.7) };
    });
    const top = R + 2.5;
    const low = SHELL.core + 0.4;
    b.frame((dt) => {
      for (const p of stream) {
        p.s = (p.s + dt * (b.reduced ? 0.08 : 0.25)) % 1;
        p.m.position.copy(C).addScaledVector(HOLE_AXIS, top - (top - low) * p.s).add(p.off);
      }
    });

    const marker = new Mesh(new TorusGeometry(0.38, 0.05, 3, 12), b.kit.glow("gold"));
    orient(marker, LOCKET_SPOTS.compass, 0.03);
    marker.rotateX(Math.PI / 2);
    b.add(marker);

    frameWalls(b);
    for (const bed of LOCKET_SPOTS.beds) {
      const patch = thistle(b.kit, 1.1);
      orient(patch, bed);
      b.add(patch);
      b.hazard({ kind: "thistle", at: bed.at, radius: 1.1, hit: (feet) => feet.distanceTo(bed.at) < 1.05 });
    }
    const pillar = LOCKET_SPOTS.pillar;
    const pq = frameQuaternion(pillar.up, SIDE);
    for (const [h, w] of [
      [1.2, 1.6],
      [2.4, 1.1],
    ]) {
      const at = pillar.at.clone().addScaledVector(pillar.up, h / 2 - 0.3);
      b.still(box(w, h + 0.6, w), at, pq, { name: "locket-pillar" });
      const m = slab(b.kit, w, h + 0.6, w, "plum-deep", "crystal");
      m.position.copy(at);
      m.quaternion.copy(pq);
      b.add(m);
    }

    const homeDir = mix([HOLE_AXIS, 1], [SIDE, 1.1]);
    b.bloom({ id: "locket-home", pad: on(C, R, homeDir), to: "wick:locket", tint: "crystal" });
    b.arrival(b.spot("wick", beside(C, R, homeDir, 1.9, HOLE_AXIS)));
    b.bloom({ id: "locket-out", pad: on(C, SHELL.core, HOLE_AXIS), to: "wick:locket", tint: "gold" });
    warp(b, WARPS.locket);
    b.find("sky-echo", "Bottled echo", bottle(b.kit), on(C, SHELL.core, mix([HOLE_AXIS, -1], [SIDE, 0.9])));
    b.beacon("locket", "Locket", LOCKET_SPOTS.frame);
    b.glint(on(C, SHELL.core, mix([HOLE_AXIS, 0.2], [ACROSS, 1])));
    for (const [a, az] of [
      [0.78, 0.4],
      [0.55, 0.85],
      [0.32, 1.3],
    ]) b.glint(on(C, R, mix([HOLE_AXIS, Math.cos(a)], [SIDE, Math.sin(a) * Math.cos(az)], [ACROSS, Math.sin(a) * Math.sin(az)])));
    const onDir = facing(C, EWER.center, 0.4);
    b.bloom({ id: "locket-on", pad: on(C, R, onDir), to: "ewer:locket", tint: "lagoon" });
    b.spot("ewer", beside(C, R, onDir, 1.8));
    b.glint({ at: pillar.at.clone().addScaledVector(pillar.up, 2.4), up: pillar.up.clone() });
    b.glint(insideAt(0.63, 0.9));
    b.checkpoint(LOCKET_SPOTS.checkpoint);
  },
};
