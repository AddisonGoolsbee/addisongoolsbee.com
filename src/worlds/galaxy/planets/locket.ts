import { BufferAttribute, BufferGeometry, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, Material, Matrix4, Mesh, MeshBasicMaterial, Points, PointsMaterial, Quaternion, Vector2, Vector3 } from "three";
import { TriMesh, planet, sphere } from "../../../engine/physics3d";
import { color, faceted, hash, paint, rock, toon, withOutline } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { registerSky } from "../../../pocket/sky";
import { shaded, type Kit } from "../kit/art";
import { PULL, beside, facing, mix, on } from "../kit/place";
import { WARPS, warp } from "./warp";
import type { Planet } from "../kit/types";
import { EWER, LOCKET, LOCKET_HOLE } from "../layout";

export const SHELL = { inner: 4.3, core: 1.3, hole: 0.42 };
export const HOLE_AXIS = LOCKET_HOLE;

export function shellGeometry() {
  const R = LOCKET.radius;
  const { inner: r, hole } = SHELL;
  const pts: Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * (Math.PI - hole);
    pts.push(new Vector2(Math.max(0, R * Math.sin(a)), R * Math.cos(a)));
  }
  for (let i = 0; i <= 7; i++) {
    const a = hole + (i / 7) * (Math.PI - hole);
    pts.push(new Vector2(Math.max(0, r * Math.sin(a)), r * Math.cos(a)));
  }
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;
  return new LatheGeometry(pts, 12);
}

export const shellMatrix = () => new Matrix4().compose(LOCKET.center, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), HOLE_AXIS), new Vector3(1, 1, 1));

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

export const locket: Planet = {
  id: "locket",
  name: "Locket",
  region: "locket",
  center: LOCKET.center,
  size: LOCKET.radius,
  build(b) {
    registerSky(pocket);
    const c = LOCKET.center;
    b.field(planet(c, LOCKET.radius, PULL, LOCKET.radius + 9, "locket"));
    b.mesh(TriMesh.fromGeometry(shellGeometry(), shellMatrix(), { cell: 1.5, friction: 0.9, restitution: 0.05 }));
    b.still(sphere(SHELL.core), c);
    const shell = withOutline(new Mesh(paint(faceted(shellGeometry()), "portal", 0.08, (p) => (p.length() < SHELL.inner + 0.05 ? color("plum-deep") : p.y > LOCKET.radius * 0.6 ? color("plum") : null)), b.kit.lit));
    shell.applyMatrix4(shellMatrix());
    b.add(shell);
    const core = withOutline(new Mesh(paint(rock(SHELL.core, 9.2, 1, 0.08, 1), "gold", 0.08), b.kit.lit));
    core.position.copy(c);
    b.add(core);
    const glints: number[] = [];
    for (let i = 0; i < 70; i++) {
      const u = hash(i, 4, 9) * 2 - 1;
      const a = hash(9, i, 4) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (d.angleTo(HOLE_AXIS) < SHELL.hole + 0.1) continue;
      glints.push(...c.clone().addScaledVector(d, SHELL.inner - 0.06).toArray());
    }
    const gg = new BufferGeometry();
    gg.setAttribute("position", new BufferAttribute(new Float32Array(glints), 3));
    b.add(new Points(gg, new PointsMaterial({ color: color("starlight"), size: 2.2, sizeAttenuation: false })));

    const side = HOLE_AXIS.clone().cross(new Vector3(0, 0, 1)).normalize();
    const homeDir = mix([HOLE_AXIS, 1], [side, 1.1]);
    b.bloom({ id: "locket-home", pad: on(c, LOCKET.radius, homeDir), to: "wick:locket", tint: "crystal" });
    b.arrival(b.spot("wick", beside(c, LOCKET.radius, homeDir, 1.9, HOLE_AXIS)));
    b.bloom({ id: "locket-out", pad: on(c, SHELL.core, HOLE_AXIS), to: "wick:locket", tint: "gold" });
    warp(b, WARPS.locket);
    b.find("sky-echo", "Bottled echo", bottle(b.kit), on(c, SHELL.core, mix([HOLE_AXIS, -1], [side, 0.3])));
    b.beacon("locket", "Locket", on(c, SHELL.core, mix([HOLE_AXIS, -0.2], [side, -1])));
    b.glint(on(c, SHELL.core, mix([HOLE_AXIS, 0.2], [side, 1])));
    for (let i = 0; i < 3; i++) b.glint(on(c, LOCKET.radius, mix([HOLE_AXIS, 0.2 - i * 0.6], [side, 1.2 - i * 0.3])));
    const onDir = facing(c, EWER.center, 0.4);
    b.bloom({ id: "locket-on", pad: on(c, LOCKET.radius, onDir), to: "ewer:locket", tint: "lagoon" });
    b.spot("ewer", beside(c, LOCKET.radius, onDir, 1.8));
  },
};
