import { AdditiveBlending, CylinderGeometry, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector2, Vector3 } from "three";
import { TriMesh, capsule, convex, zone, type Body } from "../../../engine/physics3d";
import { pocket } from "../../../pocket";
import { GALAXY_PLACES, registerGalaxy } from "../../../pocket/galaxy";
import { color, rock, toon } from "../../../engine/style";
import { frameOf } from "../../../engine/portals";
import { ARRIVALS, EXITS, endOf, routed } from "../exits";
import { edgeOpen } from "../../../secrets/keys";
import { orient, shaded } from "../kit/art";
import { poundLid } from "../kit/cues-lid";
import { BORE, Round, boreFrame, boreGeometry, boreView, holedBall, lidView, mouthDepth, postView } from "../kit/a-wick";
import { G, RANGE, beside, dir, facing, frame, mix, on, toward } from "../kit/place";
import type { Planet } from "../kit/types";
import { CRUMBLE, CUBE, DIAL, DIVOT, GATES, GUST, HUSH, SPOKE, SQUALL, YONDER, INKWELL, LOCKET, LULL, MOON, SPRIG, TICK, WICK } from "../layout";

const Y = new Vector3(0, 1, 0);
export const WINDOWS = 20;
const GALLERY = 2.7;
const ROOF = 6.6;
export const ROUND = { posts: 6, burn: 8.5, reach: 1.3 };
export const LID_DIR = dir(0.35, 0.87, 0.35);
export const BORE_AXIS = dir(0.963, -0.159, 0.216);
const ROUND_NORMAL = dir(0.256, 0.783, -0.566);
const ROUND_SIDE = ROUND_NORMAL.clone().cross(BORE_AXIS).normalize();
export const roundDir = (angle: number) => BORE_AXIS.clone().multiplyScalar(Math.cos(angle)).addScaledVector(ROUND_SIDE, Math.sin(angle)).normalize();
export const postAngle = (i: number) => (i + 0.5) * ((Math.PI * 2) / ROUND.posts);

const gallery = () => new CylinderGeometry(2.25, 2.25, 0.16, 10, 1);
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
    b.zone(zone.sphere(c, r, { g: G, range: RANGE, name: "wick" }));
    b.mesh(TriMesh.fromGeometry(boreGeometry(r), boreFrame(c, BORE_AXIS), { cell: 1.5, friction: 0.9, restitution: 0.05 }));
    const ground = holedBall(b.kit, c, r, BORE_AXIS, "lagoon", "seafoam", 1.3);
    b.add(ground, boreView(b.kit, c, r, BORE_AXIS));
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

    const offPath = (d: Vector3) => Math.abs(d.dot(ROUND_NORMAL)) * r > 1.4 && Math.abs(d.dot(BORE_AXIS)) < 0.85;
    for (let i = 0; i < 7; i++) {
      const d = mix([dir(Math.sin(i * 2.3), Math.cos(i * 1.7) * 0.6, Math.cos(i * 2.3)), 1]);
      if (d.dot(Y) > 0.8 || !offPath(d)) continue;
      const m = shaded(b.kit, rock(0.3 + (i % 3) * 0.15, i + 0.5, 0, 0.3, 0.7), i % 2 ? "muted" : "dusk", 0.08);
      orient(m, on(c, r, d), 0.05, i);
      b.add(m);
    }

    const toMoon = toward(c, MOON.center);
    b.arrival(on(c, r, mix([toMoon, 0.55], [Y, 1])));
    for (const x of EXITS) {
      const end = endOf(x);
      b.bloom({ id: `wick-${x.id}`, pad: on(c, r, x.dir), to: `wick:${x.id}ward`, leave: x.route, tint: x.tint, time: x.time, shut: () => !edgeOpen(routed(x).edge, "galaxy") });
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

    b.glint({ at: top.at.clone().addScaledVector(Y, GALLERY + 0.08).add(new Vector3(0, 0, 1.55)), up: Y.clone() });

    const round = new Round(ROUND.posts, ROUND.burn);
    const posts = Array.from({ length: ROUND.posts }, (_, i) => {
      const spot = on(c, r, roundDir(postAngle(i)));
      const view = postView(b.kit);
      orient(view.group, spot, -0.04, i);
      b.add(view.group);
      return { spot, view, tip: spot.at.clone().addScaledVector(spot.up, 0.7) };
    });
    const depth = mouthDepth(r);
    const lids = [1, -1].map((s) => {
      const up = BORE_AXIS.clone().multiplyScalar(s);
      const rim: Vector3[] = [];
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        for (const y of [-0.28, 0]) rim.push(new Vector3(Math.cos(a) * (BORE.tube + 0.05), y, Math.sin(a) * (BORE.tube + 0.05)));
      }
      const hull = convex(rim);
      const spot = { at: c.clone().addScaledVector(up, depth + 0.02), up };
      const q = frame(up);
      const view = lidView(b.kit);
      orient(view, spot);
      b.add(view);
      const body: Body | null = b.still(hull.shape, spot.at.clone().add(hull.center.clone().applyQuaternion(q)), q);
      return { spot, view, body, fly: -1 };
    });
    b.glint({ at: c.clone(), up: BORE_AXIS.clone() });
    const open = () => {
      for (const lid of lids) {
        if (!lid.body) continue;
        b.world.remove(lid.body);
        lid.body = null;
        lid.fly = 0;
      }
      b.note("wick:open");
    };
    const kick = Math.sqrt(2 * G * (r + BORE.pop));
    let kicked = -1;
    b.step(({ t }) => {
      const body = b.character.body;
      if (!lids[0].body && t - kicked > 0.4 && body.position.distanceTo(c) < 0.9) {
        kicked = t;
        const way = body.velocity.dot(BORE_AXIS) < 0 ? -1 : 1;
        b.moves.boost(BORE_AXIS.clone().multiplyScalar(way * kick), 0.15);
        b.note("wick:core");
      }
      if (round.done) return;
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      posts.forEach((p, i) => {
        if (touch.distanceTo(p.tip) < ROUND.reach && round.touch(i, t)) open();
      });
    });
    b.reset(() => {
      if (!round.done) round.reset();
    });
    let now = 0;
    b.frame((dt, t) => {
      now = t;
      posts.forEach((p, i) => {
        const k = round.left(i, t);
        p.view.flame.scale.setScalar(0.3 + 0.7 * k);
        (p.view.flame.material as MeshBasicMaterial).color.set(color(round.done ? "gold" : k > 0.35 ? "cream" : k > 0 ? "berry" : "muted"));
        if (k > 0 && !b.reduced) p.view.flame.rotation.y += dt * 4;
      });
      for (const lid of lids) {
        if (lid.fly < 0) continue;
        lid.fly += dt;
        const k = Math.min(1, lid.fly / 1.1);
        orient(lid.view, { at: lid.spot.at.clone().addScaledVector(lid.spot.up, k * 6 - k * k * 2.5), up: lid.spot.up }, 0, b.reduced ? 0 : k * 5);
        lid.view.scale.setScalar(Math.max(0.01, 1 - k));
        if (k >= 1) lid.view.visible = false;
      }
    });
    b.status(() => ({ wickRound: round.done ? "done" : round.lit.filter((_, i) => round.burning(i, now)).length, wickBore: lids[0].body ? "shut" : "open" }));

    poundLid(b, on(c, r, LID_DIR));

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
