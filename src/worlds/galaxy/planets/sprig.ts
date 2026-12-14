import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, Quaternion, SphereGeometry, Vector3 } from "three";
import { box, capsule, convex, sphere, type Body } from "../../../engine/physics3d";
import { faceted, toon, withOutline } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { SKY_DELAYS, GALAXY_SKY_PLACES, registerSky } from "../../../pocket/sky";
import { orient, shaded, tree, type Kit } from "../kit/art";
import { beside, facing, frame, globe, lift, mix, on, rotateDir, toward } from "../kit/place";
import { moonlet, orbit } from "../kit/a-moons";
import { WARPS, warp } from "./warp";
import type { Builder, Planet, Spot } from "../kit/types";
import { MOTE, PEBBLES, SPRIG, WICK } from "../layout";

function pear(kit: Kit) {
  const g = new Group();
  const body = shaded(kit, new IcosahedronGeometry(0.16, 1).scale(1, 1.25, 1), "#c9d96b", 0.08);
  body.position.y = 0.17;
  const stem = shaded(kit, new CylinderGeometry(0.015, 0.02, 0.12, 4), "#7a5a2e", 0, false);
  stem.position.y = 0.42;
  g.add(body, stem);
  return g;
}

export function treeBodies(b: Builder, spot: Spot, scale: number, spin: number) {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), spot.up).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));
  const base = spot.at.clone().addScaledVector(spot.up, -0.05);
  const still = (shape: ReturnType<typeof sphere>, local: Vector3) => b.still(shape, local.applyQuaternion(q).add(base), q);
  const crown: [number, number, number, number][] = [
    [0.85, 0, 1.55, 0],
    [0.62, 0.32, 1.95, 0.25],
    [0.5, -0.3, 2.1, -0.2],
  ];
  return [still(capsule(0.16 * scale, 1.82 * scale), new Vector3(0, 0.75 * scale, 0)), ...crown.map(([r, x, y, z]) => still(sphere(r * scale * 0.92), new Vector3(x * scale, y * scale, z * scale)))];
}

export const POD = { radius: 1.3, range: 1.8, height: 13.3, speed: 3.2, count: 2 };
export const ACORN = { radius: 0.9, range: 1.5, height: 6.6 };
export const STUMP = { radius: 0.55, height: 1.6 };
export const SPIRE = { foot: 1.45, top: 1.1, height: 5.6 };
export const SPRIG_RANGE = 18;
export const podOrbit = () => orbit(SPRIG.center, mix([toward(SPRIG.center, PEBBLES.center), 1], [toward(SPRIG.center, MOTE.center), -1]), SPRIG.radius + POD.height);
const homeDir = () => facing(SPRIG.center, WICK.center, 0.5);
export const TRACK = { acorn: 0.75, spire: 1.9 };
export const trackDir = (k: number) => {
  const o = podOrbit();
  return o.dir(o.angleOf(homeDir()) + k);
};
export const podAt = (i: number, t: number, out = new Vector3()) => {
  const o = podOrbit();
  return o.at(o.angleOf(homeDir()) + TRACK.acorn - 0.6 + (i / POD.count) * Math.PI * 2 + (t * POD.speed) / (SPRIG.radius + POD.height), out);
};

function column(kit: Kit, foot: number, top: number, height: number, tint: string, cap: string) {
  const g = new Group();
  const bands = 4;
  for (let i = 0; i < bands; i++) {
    const a = foot + ((top - foot) * i) / bands;
    const z = foot + ((top - foot) * (i + 1)) / bands;
    g.add(shaded(kit, new CylinderGeometry(z, a, height / bands, 7).translate(0, (height / bands) * (i + 0.5), 0), i % 2 ? tint : "dusk", 0.07));
  }
  g.add(shaded(kit, new CylinderGeometry(top + 0.08, top + 0.08, 0.14, 7).translate(0, height - 0.02, 0), cap, 0.05));
  return g;
}

function solidColumn(b: Builder, spot: Spot, foot: number, top: number, height: number) {
  const pts: Vector3[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    pts.push(new Vector3(Math.cos(a) * foot, -0.3, Math.sin(a) * foot), new Vector3(Math.cos(a) * top, height, Math.sin(a) * top));
  }
  const hull = convex(pts);
  const q = frame(spot.up);
  return b.still(hull.shape, spot.at.clone().add(hull.center.clone().applyQuaternion(q)), q);
}

function crate() {
  const g = new Group();
  const slat = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = withOutline(new Mesh(faceted(new BoxGeometry(w, h, d)), toon("#b07a45")));
    m.position.set(x, y, z);
    g.add(m);
  };
  for (const s of [-1, 1]) {
    slat(1.3, 0.12, 0.14, 0, 0.12, s * 0.58);
    slat(1.3, 0.12, 0.14, 0, 1.12, s * 0.58);
    slat(0.14, 0.12, 1.3, s * 0.58, 0.12, 0);
    slat(0.14, 0.12, 1.3, s * 0.58, 1.12, 0);
    for (const t of [-1, 1]) slat(0.14, 1.0, 0.14, s * 0.58, 0.62, t * 0.58);
    slat(1.16, 0.1, 0.3, 0, 1.2, s * 0.25);
  }
  slat(1.3, 0.08, 0.14, 0, 0.62, 0.58);
  slat(0.14, 0.08, 1.3, 0.58, 0.62, 0);
  return g;
}

export const sprig: Planet = {
  id: "sprig",
  name: "Sprig",
  region: "sprig",
  center: SPRIG.center,
  size: SPRIG.radius,
  build(b) {
    registerSky(pocket);
    const c = SPRIG.center;
    const r = SPRIG.radius;
    const ground = globe(b, { center: c, radius: r, range: SPRIG_RANGE, tint: "seafoam", floor: "lagoon", seed: 3.1 }).mesh;
    const track = podOrbit();
    const side = track.n.clone();
    const home = homeDir();
    b.bloom({ id: "sprig-home", pad: on(c, r, home), to: "wick:sprig", tint: "seafoam" });
    const arrive = b.spot("wick", beside(c, r, home, 1.8, side));
    b.arrival(arrive);

    const stump = on(c, r, trackDir(TRACK.acorn));
    const stumpView = column(b.kit, STUMP.radius + 0.12, STUMP.radius, STUMP.height, "#b07a45", "#d9b27c");
    orient(stumpView, stump, -0.05);
    b.add(stumpView);
    solidColumn(b, stump, STUMP.radius + 0.12, STUMP.radius, STUMP.height);
    b.glint(lift(stump, STUMP.height));
    const acorn = moonlet(b, { name: "sprig-acorn", radius: ACORN.radius, range: ACORN.range, tint: "#b07a45", floor: "#d9b27c", seed: 7.7, at: c.clone().addScaledVector(stump.up, r + ACORN.height) });
    const cap = shaded(b.kit, new SphereGeometry(ACORN.radius * 1.08, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2.4), "#7a5a2e", 0.06);
    orient(cap, { at: acorn.center, up: stump.up.clone() });
    b.add(cap);
    b.glint(acorn.pin(stump.up));

    const spire = on(c, r, trackDir(TRACK.spire));
    const spireView = column(b.kit, SPIRE.foot, SPIRE.top, SPIRE.height, "paper-dim", "cream");
    orient(spireView, spire, -0.05);
    b.add(spireView);
    solidColumn(b, spire, SPIRE.foot, SPIRE.top, SPIRE.height);
    const goal = lift(spire, SPIRE.height + 0.05);
    b.glint(on(c, r, rotateDir(spire.up, side, -0.42)));

    const q = new Quaternion();
    const pods = Array.from({ length: POD.count }, (_, i) => {
      const pod = moonlet(b, { name: `sprig-pod-${i}`, radius: POD.radius, range: POD.range, tint: i ? "gold" : "seafoam", floor: i ? "gold-deep" : "go", seed: 17 + i, at: podAt(i, 0) });
      b.glint(pod.pin(pod.center.clone().sub(c)));
      return pod;
    });
    const placePods = (t: number, h: number) =>
      pods.forEach((pod, i) => {
        const at = podAt(i, t);
        const a = (t * POD.speed) / (r + POD.height);
        pod.move(at, h, q.setFromAxisAngle(track.n, a));
      });
    placePods(0, 1 / 60);
    pods.forEach((p) => p.body.teleport(p.center, p.turn));
    b.step(({ h, t }) => placePods(t, h));

    const treeSpot = on(c, r, mix([side, 1], [home, 0.35]));
    const t = tree(b.kit);
    orient(t.group, treeSpot, -0.05, 0.6);
    b.add(t.group);
    treeBodies(b, treeSpot, 1, 0.6);

    const groveSpot = on(c, r, mix([side, 0.8], [home, -0.9]));
    const grove = tree(b.kit, 0.7);
    orient(grove.group, groveSpot, -0.05, 2.1);
    b.add(grove.group);
    let solid = false;
    let grow = -1;
    const showGrove = () => {
      grove.group.visible = pocket.found("sky-grove");
      if (grove.group.visible && !solid) {
        solid = true;
        treeBodies(b, groveSpot, 0.7, 2.1);
      }
    };
    showGrove();
    b.dispose(pocket.on("change", () => grow < 0 && showGrove()));
    b.dispose(
      pocket.onUse("sky-sapling", (ctx) => {
        if (ctx.rule.unlock !== "sky-grove") return;
        grow = 0;
        grove.group.visible = true;
        grove.group.scale.setScalar(0.01);
        if (!solid) {
          solid = true;
          treeBodies(b, groveSpot, 0.7, 2.1);
        }
      }),
    );
    b.place(GALAXY_SKY_PLACES.sprig);
    b.target({ id: "sprig-ground", object: ground });
    b.frame((dt) => {
      if (grow < 0) return;
      grow = Math.min(1, grow + dt / (SKY_DELAYS.grow / 1000));
      grove.group.scale.setScalar(Math.max(0.01, grow * grow * (3 - 2 * grow)));
      if (grow >= 1) grow = -1;
    });

    b.find("sky-pear", "Tiny pear", pear(b.kit), on(c, r, mix([side, 1.1], [home, 0.05], [treeSpot.up, 0.4])));

    b.spot("crate", lift(goal, 1.97));
    const view = crate();
    orient(view, goal, 0, 0.3);
    view.scale.set(1, 1.55, 1);
    b.add(view);
    const middle = goal.at.clone().addScaledVector(goal.up, 0.97);
    let cage: Body | null = b.still(box(1.3, 1.95, 1.3), middle, frame(goal.up, 0.3));
    const shards: { m: Mesh; v: Vector3; spin: Vector3 }[] = [];
    let broke = 0;
    const onward = track.dir(track.angleOf(goal.up) + 1);
    const smash = () => {
      if (!cage) return;
      b.world.remove(cage);
      cage = null;
      view.children.forEach((m, i) => {
        const v = goal.up.clone().multiplyScalar(3 + (i % 4)).add(rotateDir(onward, goal.up, i * 1.7).multiplyScalar(2.5));
        shards.push({ m: m as Mesh, v, spin: new Vector3(i % 3, (i + 1) % 2, 1).multiplyScalar(4) });
      });
      broke = 0;
    };
    b.pound((point) => {
      if (cage && point.distanceTo(middle) < 1.9) smash();
    });
    b.frame((dt) => {
      if (!shards.length) return;
      broke += dt;
      const g = goal.up;
      for (const s of shards) {
        s.v.addScaledVector(g, -9 * dt);
        s.m.position.addScaledVector(s.v.clone().applyQuaternion(view.quaternion.clone().invert()), dt);
        s.m.rotation.x += s.spin.x * dt;
        s.m.rotation.z += s.spin.z * dt;
        s.m.scale.setScalar(Math.max(0.01, 1 - broke / 1.4));
      }
      if (broke > 1.4) {
        for (const s of shards) s.m.visible = false;
        shards.length = 0;
      }
    });
    b.beacon("sprig", "Sprig", goal, { locked: () => !!cage });
    b.status(() => ({ sprigCrate: cage ? "shut" : "broken" }));

    const moteDir = facing(c, MOTE.center, 0.2);
    b.bloom({ id: "sprig-mote", pad: on(c, r, moteDir), to: "mote:sprig", tint: "gold", hidden: () => b.taken() < 5 });
    b.spot("mote", beside(c, r, moteDir, 1.7));
    warp(b, WARPS.sprig);
    b.jug(on(c, r, mix([treeSpot.up, 1], [home, 0.9])), 0.6, false);
    const onDir = facing(c, PEBBLES.center, 0.4);
    b.bloom({ id: "sprig-on", pad: on(c, r, onDir), to: "pebbles:sprig", tint: "go" });
    b.spot("pebbles", beside(c, r, onDir, -1.8));
  },
};
