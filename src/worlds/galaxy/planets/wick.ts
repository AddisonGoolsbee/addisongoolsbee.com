import { AdditiveBlending, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector2, Vector3 } from "three";
import { capsule } from "../../../engine/physics3d";
import { color, rock, toon } from "../../../engine/style";
import { orient, shaded } from "../kit/art";
import { beside, dir, facing, frame, globe, mix, on, toward } from "../kit/place";
import type { Planet } from "../kit/types";
import { CUBE, GATES, GUST, HUSH, INKWELL, LOCKET, MOON, SPRIG, TICK, WICK } from "../layout";

const Y = new Vector3(0, 1, 0);
export const WINDOWS = 20;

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
    globe(b, { center: c, radius: r, tint: "lagoon", floor: "seafoam", seed: 1.3 });
    const top = on(c, r, Y);
    const tower = new Group();
    tower.add(shaded(b.kit, new CylinderGeometry(0.85, 1.2, 4.2, 8).translate(0, 2.1, 0), "cream", 0.05));
    for (let i = 0; i < 3; i++) tower.add(shaded(b.kit, new CylinderGeometry(1.24 - i * 0.12, 1.24 - i * 0.12, 0.3, 8).translate(0, 0.6 + i * 1.35, 0), "berry", 0.04));
    tower.add(shaded(b.kit, new CylinderGeometry(1.25, 1.25, 0.2, 8).translate(0, 4.3, 0), "dusk", 0.04));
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

    for (let i = 0; i < 7; i++) {
      const d = mix([dir(Math.sin(i * 2.3), Math.cos(i * 1.7) * 0.6, Math.cos(i * 2.3)), 1]);
      if (d.dot(Y) > 0.8) continue;
      const m = shaded(b.kit, rock(0.3 + (i % 3) * 0.15, i + 0.5, 0, 0.3, 0.7), i % 2 ? "muted" : "dusk", 0.08);
      orient(m, on(c, r, d), 0.05, i);
      b.add(m);
    }

    const toMoon = toward(c, MOON.center);
    b.arrival(on(c, r, mix([toMoon, 0.55], [Y, 1])));
    b.spot("moonward", { at: c.clone().addScaledVector(toMoon, 46), up: toMoon.clone().negate() });
    b.bloom({ id: "wick-moon", pad: on(c, r, mix([toMoon, 1.4], [Y, 1])), to: "wick:moonward", leave: "/moon?from=galaxy", tint: "moon", time: 2.8 });
    const dock = (id: string, target: Vector3, lean: number, tint: string, need: number) => {
      const d = facing(c, target, lean);
      b.bloom({ id: `wick-${id}`, pad: on(c, r, d), to: `${id}:wick`, tint, need });
      b.spot(id, beside(c, r, d, 1.9));
    };
    dock("sprig", SPRIG.center, 0.8, "seafoam", GATES.sprig);
    dock("cube", CUBE.center, 0.8, "cream", GATES.hoop);
    dock("inkwell", INKWELL.center, 0.7, "portal", GATES.inkwell);
    dock("locket", LOCKET.center, 0.1, "crystal", GATES.locket);
    for (const [id, at] of [["gust", GUST.center], ["tick", TICK.center], ["hush", HUSH.center]] as const) b.spot(id, on(c, r, facing(c, at, at.y < 0 ? -0.2 : 0.6)));

    b.jug(on(c, r, mix([toMoon, -0.4], [Y, 1], [dir(1, 0, 0), 0.45])), 0.8, true);
    b.jug(on(c, r, mix([toMoon, -1], [Y, 1], [dir(1, 0, 0), 0.05])), 0.35, false);

    b.frame((dt, t) => {
      const n = b.count();
      windows.forEach((m, i) => (m.material as MeshBasicMaterial).color.set(color(i < n ? "gold" : "muted")));
      (core.material as MeshBasicMaterial).color.set(color(n > 0 ? "gold" : "muted"));
      core.rotation.y += dt * (0.4 + n * 0.1);
      (beam.material as MeshBasicMaterial).opacity = n > 0 ? 0.08 + 0.01 * Math.min(n, 12) : 0;
      sweep.rotation.y = b.reduced ? 0.6 : t * 0.5;
    });
  },
};
