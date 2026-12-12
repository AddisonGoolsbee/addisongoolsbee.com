import { AdditiveBlending, CylinderGeometry, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector2, Vector3 } from "three";
import { TriMesh, capsule } from "../../../engine/physics3d";
import { pocket } from "../../../pocket";
import { GALAXY_PLACES, registerGalaxy } from "../../../pocket/galaxy";
import { color, rock, toon } from "../../../engine/style";
import { frameOf } from "../../../engine/portals";
import { ARRIVALS, EXITS, endOf } from "../exits";
import { orient, shaded } from "../kit/art";
import { beside, dir, facing, frame, globe, mix, on, toward } from "../kit/place";
import type { Planet } from "../kit/types";
import { CRUMBLE, CUBE, DIAL, DIVOT, GATES, GUST, HUSH, SPOKE, SQUALL, YONDER, INKWELL, LOCKET, LULL, MOON, SPRIG, TICK, WICK } from "../layout";

const Y = new Vector3(0, 1, 0);
export const WINDOWS = 20;
const GALLERY = 2.7;
const ROOF = 6.6;

const gallery = () => new CylinderGeometry(1.95, 1.95, 0.16, 10, 1);
const roof = () => new CylinderGeometry(1.32, 1.32, 0.18, 10, 1);

function lantern() {
  const pts = [
    [0.0, 0],
    [0.9, 0],
    [1.15, 0.25],
    [1.2, 0.9],
    [1.05, 1.35],
    [0.55, 1.65],
    [0.4, 1.95],
    [0.42, 2.15],
    [0, 2.15],
  ].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(pts, 10);
}

export const wick: Planet = {
  id: "wick",
  name: "Wick",
  region: "hub",
  center: WICK.center,
  size: WICK.radius,
  build(b) {
    const c = WICK.center;
    const r = WICK.radius;
    registerGalaxy(pocket);
    const ground = globe(b, { center: c, radius: r, tint: "lagoon", floor: "seafoam", seed: 1.3 }).mesh;
    b.place(GALAXY_PLACES.wick);
    b.target({ id: "wick-ground", object: ground });
    const top = on(c, r, Y);
    const tower = new Group();
    tower.add(shaded(b.kit, new CylinderGeometry(0.85, 1.2, 4.2, 8).translate(0, 2.1, 0), "cream", 0.05));
    for (let i = 0; i < 3; i++) tower.add(shaded(b.kit, new CylinderGeometry(1.24 - i * 0.12, 1.24 - i * 0.12, 0.3, 8).translate(0, 0.6 + i * 1.35, 0), "berry", 0.04));
    tower.add(shaded(b.kit, new CylinderGeometry(1.25, 1.25, 0.2, 8).translate(0, 4.3, 0), "dusk", 0.04));
    tower.add(shaded(b.kit, gallery().translate(0, GALLERY, 0), "dusk", 0.04));
    tower.add(shaded(b.kit, roof().translate(0, ROOF, 0), "berry", 0.04));
    const glass = new Mesh(lantern().translate(0, 4.4, 0), toon("crystal", { transparent: true }));
    (glass.material as { opacity: number }).opacity = 0.45;
    tower.add(glass);
    const core = new Mesh(new OctahedronGeometry(0.42, 0), new MeshBasicMaterial({ color: color("muted") }));
    core.position.y = 5.1;
    tower.add(core);
    const windows: Mesh[] = [];
    for (let i = 0; i < WINDOWS; i++) {
      const a = (i / WINDOWS) * Math.PI * 2;
      const m = new Mesh(new OctahedronGeometry(0.07, 0), new MeshBasicMaterial({ color: color("muted") }));
      m.position.set(Math.cos(a) * 1.18, 5.0 + (i % 2) * 0.35, Math.sin(a) * 1.18);
      tower.add(m);
      windows.push(m);
    }
    const beam = new Mesh(new CylinderGeometry(0.2, 2.6, 14, 8, 1, true).translate(0, 7, 0), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
    beam.position.y = 5.1;
    beam.rotation.z = Math.PI / 2;
    const sweep = new Group();
    sweep.position.y = 0;
    sweep.add(beam);
    tower.add(sweep);
    orient(tower, top);
    b.add(tower);
    b.still(capsule(1.15, 6.5), top.at.clone().addScaledVector(Y, 3.2), frame(Y));
    const lift = new Matrix4().makeTranslation(top.at.x, top.at.y, top.at.z);
    b.mesh(TriMesh.fromGeometry(gallery().translate(0, GALLERY, 0), lift, { cell: 1, friction: 0.9, restitution: 0.05 }));
    b.mesh(TriMesh.fromGeometry(roof().translate(0, ROOF, 0), lift, { cell: 1, friction: 0.9, restitution: 0.05 }));
    b.bloom({ id: "wick-lull", pad: { at: top.at.clone().addScaledVector(Y, ROOF + 0.1), up: Y.clone() }, to: "lull:wick", tint: "plum" });
    b.spot("lull", on(c, r, facing(c, LULL.center, 0.2)));

    for (let i = 0; i < 7; i++) {
      const d = mix([dir(Math.sin(i * 2.3), Math.cos(i * 1.7) * 0.6, Math.cos(i * 2.3)), 1]);
      if (d.dot(Y) > 0.8) continue;
      const m = shaded(b.kit, rock(0.3 + (i % 3) * 0.15, i + 0.5, 0, 0.3, 0.7), i % 2 ? "muted" : "dusk", 0.08);
      orient(m, on(c, r, d), 0.05, i);
      b.add(m);
    }

    const toMoon = toward(c, MOON.center);
    b.arrival(on(c, r, mix([toMoon, 0.55], [Y, 1])));
    for (const x of EXITS) {
      const end = endOf(x);
      b.bloom({ id: `wick-${x.id}`, pad: on(c, r, x.dir), to: `wick:${x.id}ward`, leave: x.route, tint: x.tint, time: x.time });
      b.spot(`${x.id}ward`, { at: new Vector3(...end.position), up: new Vector3(...frameOf(x.edge, "galaxy").up) });
      if (Object.values(ARRIVALS).includes(`wick:${x.id}`)) b.spot(x.id, beside(c, r, x.dir, 1.9));
    }
    const dock = (id: string, target: Vector3, lean: number, tint: string, need: number) => {
      const d = facing(c, target, lean);
      b.bloom({ id: `wick-${id}`, pad: on(c, r, d), to: `${id}:wick`, tint, need });
      b.spot(id, beside(c, r, d, 1.9));
    };
    dock("sprig", SPRIG.center, 0.8, "seafoam", GATES.sprig);
    dock("cube", CUBE.center, 0.8, "cream", GATES.hoop);
    dock("inkwell", INKWELL.center, 0.7, "portal", GATES.inkwell);
    dock("locket", LOCKET.center, 0.1, "crystal", GATES.locket);
    for (const [id, at] of [["gust", GUST.center], ["tick", TICK.center], ["hush", HUSH.center], ["divot", DIVOT.center], ["yonder", YONDER.center], ["crumble", CRUMBLE.center], ["spoke", SPOKE.center], ["dial", DIAL.center], ["squall", SQUALL.center]] as const) b.spot(id, on(c, r, facing(c, at, at.y < 0 ? -0.2 : 0.6)));

    b.jug(on(c, r, mix([toMoon, -0.4], [Y, 1], [dir(1, 0, 0), 0.45])), 0.8, true);
    b.jug(on(c, r, mix([toMoon, -1], [Y, 1], [dir(1, 0, 0), 0.05])), 0.35, false);

    b.frame((dt, t) => {
      const gold = pocket.found("galaxy-gold");
      const n = gold ? WINDOWS : b.count();
      windows.forEach((m, i) => (m.material as MeshBasicMaterial).color.set(color(i < n ? "gold" : "muted")));
      (core.material as MeshBasicMaterial).color.set(color(n > 0 ? "gold" : "muted"));
      core.scale.setScalar(gold ? 1.5 : 1);
      core.rotation.y += dt * (0.4 + Math.min(n, 12) * 0.1);
      (beam.material as MeshBasicMaterial).opacity = gold ? 0.3 : n > 0 ? 0.08 + 0.01 * Math.min(n, 12) : 0;
      sweep.rotation.y = b.reduced ? 0.6 : t * 0.5;
    });
  },
};
