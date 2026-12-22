import { BoxGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, TorusGeometry, Vector3 } from "three";
import { sphere, zone, type Body } from "../../../engine/physics3d";
import { color, faceted, hash, paint, rock } from "../../../engine/style";
import { orient } from "../kit/art";
import { poleFrame } from "../kit/c-frame";
import { G, beside, facing, lift, mix, on } from "../kit/place";
import type { Planet } from "../kit/types";
import { CRUMBLE, LODESTONE, TICK, WICK } from "../layout";
import { darkness } from "./lodestone-lamps";
import { stud } from "./lodestone-magnet";
import { framed, gate, offset, plate, slab, type Frame3 } from "./tick-gate";
import { beckon, climbGlow, flare, trail } from "./tick-trail";
import { TINT } from "../throw";

const c = TICK.center;
const r = TICK.radius;
const Y = new Vector3(0, 1, 0);

const homeDir = facing(c, LODESTONE.center, 0.4);
const wickDir = facing(c, WICK.center, 0.4);
const axis = mix([homeDir, -1], [wickDir, -1], [Y, 0.9]);
const F = poleFrame(c, r, axis, homeDir);
const base = framed({ at: c.clone().addScaledVector(axis, r), up: axis }, F.ex);
const local = (x: number, y: number, z: number): Frame3 => ({ at: offset(base, x, y, z), up: axis.clone(), q: base.q.clone() });
const ring = (angle: number, radius: number, y: number) => local(radius * Math.sin(angle), y, radius * Math.cos(angle));
const ground = (polar: number, az: number) => framed(F.spot(polar, az), F.ey);

export const CLOCK = { half: 1.2, height: 13, round: 0.5, reach: 1.6, gallery: 4.5, galleryHalf: 1.5, cling: 2.5, plate: 0.8, rim: 0.28 };
const galleryZ = -(CLOCK.half + CLOCK.galleryHalf);

export const TOWER = {
  axis,
  frame: F,
  window: { stairs: 9, practice: 1.5, wall: 5 },
  button: ground(0.45, -2.62),
  stairs: [ring(-0.2, 3.4, 0.6), ring(-0.95, 3.4, 1.6), ring(-1.7, 3.4, 2.6), ring(-2.45, 3.4, 3.6)],
  gallery: local(0, CLOCK.gallery, galleryZ),
  wallPlate: local(0, CLOCK.gallery + 0.07, galleryZ - 0.75),
  top: local(0, CLOCK.height, 0),
  side: { at: offset(base, CLOCK.half, 9, 0), up: new Vector3(1, 0, 0).applyQuaternion(base.q) },
  pad: ground(1.15, 0.55),
  step: framed(F.spot(0.9, 0.72, 1.25), F.ey),
  tiny: [F.spot(1.0, 2.6), F.spot(1.25, -1.0), F.spot(0.8, -2.3)],
  trail: [
    [2.08, -0.08],
    [1.79, -0.03],
    [1.5, 0.03],
    [1.21, -0.02],
    [0.93, -0.14],
    [0.67, -0.34],
    [0.45, -0.7],
  ].map(([polar, az]) => F.spot(polar, az)),
};

export const tick: Planet = {
  id: "tick",
  name: "Tick",
  region: "inkwell",
  center: c,
  size: r,
  dark: true,
  build(b) {
    b.zone(zone.sphere(c, r, { g: G, range: 24, name: "tick" }));
    b.still(sphere(r), c);
    const dark = darkness(b, c, r + 20);
    const g = rock(r, 14.4, 2, 0.03, 1);
    paint(g, "night", 0.12, (p) => (Math.sin(p.x * 1.5 + p.z) * Math.cos(p.y * 1.3 - p.z * 0.4) > 0.7 ? color("lagoon-deep") : null));
    const groundMesh = new Mesh(g, dark.lamp("#ffffff", { vertexColors: true, rim: 0.55 }));
    groundMesh.position.copy(c);
    b.add(groundMesh);
    b.target({ id: "tick-ground", object: groundMesh });

    b.bloom({ id: "tick-home", pad: on(c, r, homeDir), to: "lodestone:tick", tint: "crystal" });
    b.arrival(b.spot("lodestone", beside(c, r, homeDir, 1.9)), TOWER.top.at);
    trail(b, dark, groundMesh, TOWER.trail, "gold");
    b.bloom({ id: "tick-wick", pad: on(c, r, wickDir), to: "wick:tick", tint: "gold" });
    b.bloom({ id: "tick-crumble", pad: on(c, r, facing(c, CRUMBLE.center, 0.3)), to: "crumble:tick", tint: "paper" });

    const shard = new OctahedronGeometry(0.2, 0).scale(0.6, 1.8, 0.6);
    const shardMat = dark.lamp("crystal", { glow: 0.05 });
    for (let i = 0; i < 26; i++) {
      const u = hash(i, 7.1, 2) * 2 - 1;
      const a = hash(3, i, 5) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (d.dot(homeDir) > 0.9 || d.dot(wickDir) > 0.9 || d.dot(axis) > 0.5) continue;
      const m = new Mesh(shard, shardMat);
      orient(m, on(c, r, d), -0.05, i);
      m.rotation.z += 0.25 * Math.sin(i * 1.3);
      m.scale.setScalar(1 + hash(i, 2, 2));
      b.add(m);
    }

    const tinies: { body: Body; home: Vector3; lost: number }[] = [];
    const tinyGeo = faceted(new IcosahedronGeometry(0.3, 1));
    const ringGeo = new TorusGeometry(0.46, 0.025, 3, 14);
    (["seafoam", "berry", "plum"] as const).forEach((tint, i) => {
      const spot = TOWER.tiny[i];
      const view = new Group();
      view.add(new Mesh(tinyGeo, dark.lamp(tint, { glow: 0.3, rim: 0.4 })));
      const halo = new Mesh(ringGeo, new MeshBasicMaterial({ color: color(TINT.held) }));
      halo.rotation.set(Math.PI / 2 + 0.4, 0.3 * i, 0);
      view.add(halo);
      const home = spot.at.clone().addScaledVector(spot.up, 0.32);
      view.position.copy(home);
      b.add(view);
      const body = b.body({ shape: sphere(0.3), position: home, mass: 0.6, friction: 0.9, restitution: 0.15, linearDamping: 0.02, angularDamping: 0.9, name: "tiny-planet", sleeping: true });
      b.world.bind(body, view);
      b.loose(body, view, "Tiny planet");
      tinies.push({ body, home, lost: 0 });
    });
    const bodies = tinies.map((t) => t.body);

    const practice = plate(b, dark, TOWER.pad, 0.6, 0.18, "seafoam");
    const practiceGate = gate(b, dark, {
      window: TOWER.window.practice,
      tint: "seafoam",
      pips: 4,
      rings: [{ at: TOWER.pad.at, up: TOWER.pad.up, radius: 1.05 }, { at: TOWER.step.at, up: TOWER.step.up, radius: 0.5 }],
      held: () => practice.pressed(bodies, b.character.feet),
    });
    practiceGate.platform(TOWER.step, [1.5, 0.4, 1.5], "tick-step");
    b.glint(lift(TOWER.step, 2.6));

    const button = stud(b, dark, TOWER.button, "crystal");
    const stairs = gate(b, dark, {
      window: TOWER.window.stairs,
      tint: "crystal",
      pips: 8,
      rings: [{ at: TOWER.button.at, up: TOWER.button.up, radius: 0.8 }, ...TOWER.stairs.map((f) => ({ at: f.at, up: f.up, radius: 0.5 }))],
    });
    TOWER.stairs.forEach((f, i) => stairs.platform(f, [1.6, 0.4, 1.6], `tick-stair-${i}`));
    b.pound((p) => {
      if (p.distanceTo(button.top) > 1) return;
      button.press();
      stairs.trigger();
    });

    const sink = 1.5;
    slab(b, dark, TOWER.top, [CLOCK.half * 2, CLOCK.height + sink, CLOCK.half * 2], "dusk", "tick-tower");
    const ledgeHalf = new Vector3(CLOCK.galleryHalf, 0.25, CLOCK.galleryHalf);
    slab(b, dark, TOWER.gallery, [ledgeHalf.x * 2, ledgeHalf.y * 2, ledgeHalf.z * 2], "lagoon-deep", "tick-gallery");
    const wall = b.zone(
      zone.box(offset(base, 0, (CLOCK.height - sink) / 2, 0), new Vector3(CLOCK.half, (CLOCK.height + sink) / 2, CLOCK.half), {
        g: G,
        range: CLOCK.reach,
        round: CLOCK.round,
        quaternion: base.q.clone(),
        priority: 1,
        name: "tick-wall",
        on: false,
      }),
    );
    const ledge = b.zone(
      zone.box(TOWER.gallery.at.clone().addScaledVector(TOWER.gallery.up, -ledgeHalf.y), ledgeHalf, {
        g: G * CLOCK.cling,
        range: CLOCK.reach,
        round: CLOCK.round,
        quaternion: base.q.clone(),
        priority: 1,
        name: "tick-ledge",
        on: false,
      }),
    );
    const weigh = plate(b, dark, TOWER.wallPlate, CLOCK.plate, CLOCK.rim, "gold");
    b.throwTarget({ at: TOWER.wallPlate.at.clone(), up: TOWER.wallPlate.up.clone(), radius: CLOCK.plate - 0.3, weighed: () => weigh.holds(bodies) });
    const flash = flare(b, TOWER.wallPlate, CLOCK.plate + 0.35, "gold");
    const glow = climbGlow(b, base, CLOCK.half, CLOCK.height, "gold");
    let resting = false;
    const cue = beckon(b, TOWER.wallPlate, CLOCK.plate, 4, "gold");
    const wallGate = gate(b, dark, {
      window: TOWER.window.wall,
      tint: "gold",
      pips: 10,
      rings: [{ at: TOWER.wallPlate.at, up: TOWER.wallPlate.up, radius: 1.2 }, { at: TOWER.top.at, up: TOWER.top.up, radius: 1.0 }],
      held: () => weigh.pressed(bodies, b.character.feet),
    });
    const galleryInv = TOWER.gallery.q.clone().invert();
    const onGallery = (p: Vector3) => {
      const l = p.clone().sub(TOWER.gallery.at).applyQuaternion(galleryInv);
      return Math.abs(l.x) < CLOCK.galleryHalf + 0.3 && Math.abs(l.z) < CLOCK.galleryHalf + 0.3 && l.y > -0.3 && l.y < 2;
    };
    b.step(() => {
      wall.on = wallGate.open;
      glow.set(wall.on);
      const now = weigh.holds(bodies);
      if (now && !resting) {
        flash.fire();
        b.note("tick:gallery");
        b.note("orrery:chime");
      }
      resting = now;
      ledge.on = wall.on && (b.character.up.dot(axis) < 0.5 || onGallery(b.character.feet));
    });

    const face = new Group();
    orient(face, { at: offset(base, 0, 9.4, -CLOCK.half - 0.02), up: F.ex.clone() });
    const markGeo = new BoxGeometry(0.1, 0.04, 0.26);
    const markMat = new MeshBasicMaterial({ color: color("gold") });
    for (let i = 0; i < 12; i++) {
      const m = new Mesh(markGeo, markMat);
      const a = (i / 12) * Math.PI * 2;
      m.position.set(Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9);
      m.rotation.y = a;
      face.add(m);
    }
    const handMat = new MeshBasicMaterial({ color: color("cream") });
    const hands = [new Mesh(new BoxGeometry(0.08, 0.05, 0.75).translate(0, 0.02, 0.37), handMat), new Mesh(new BoxGeometry(0.12, 0.05, 0.5).translate(0, 0.03, 0.25), handMat)];
    face.add(...hands);
    b.add(face);

    b.glint(lift({ at: offset(TOWER.gallery, 0, 0, 0.9), up: TOWER.gallery.up }, 0));
    b.glint(TOWER.side);
    b.glint(on(c, r, mix([axis, -1], [F.ey, 1.2])));
    b.beacon("tick", "Tick", { at: TOWER.top.at.clone(), up: TOWER.top.up.clone() }, { mastery: true });

    const crownLight = TOWER.top.at.clone().addScaledVector(TOWER.top.up, 1.6);
    const galleryLight = TOWER.gallery.at.clone().addScaledVector(TOWER.gallery.up, 1.4);
    b.frame((_dt, t) => {
      hands[0].rotation.y = b.reduced ? 0 : -t * 0.6;
      hands[1].rotation.y = b.reduced ? 2 : -t * 0.05;
      dark.lights[0].copy(crownLight);
      const held = weigh.pressed(bodies, b.character.feet);
      weigh.glow(held);
      if (held) cue.done();
      practice.glow(practice.pressed(bodies, b.character.feet));
      if (wallGate.open) dark.lights[1].copy(galleryLight);
      else dark.lights[1].set(0, 0, 0);
      if (stairs.open) dark.lights[2].copy(button.top).addScaledVector(TOWER.button.up, 1.2);
      else dark.lights[2].set(0, 0, 0);
      if (practiceGate.open) dark.lights[3].copy(TOWER.step.at).addScaledVector(TOWER.step.up, 0.6);
      else dark.lights[3].set(0, 0, 0);
    });

    b.step(({ h }) => {
      for (const t of tinies) {
        const far = !t.body.held && t.body.position.distanceTo(c) > r + 20;
        t.lost = far ? t.lost + h : 0;
        if (t.lost > 3) {
          t.body.teleport(t.home);
          t.lost = 0;
        }
      }
    });
    b.reset(() => {
      for (const t of tinies) {
        t.body.teleport(t.home);
        t.body.sleep();
        t.lost = 0;
      }
      stairs.close();
      practiceGate.close();
      wallGate.close();
    });
    b.status(() => ({ tickStairs: stairs.open, tickStep: practiceGate.open, tickWall: wallGate.open, tickHeld: resting, tickFlash: flash.lit, tickGlow: glow.on }));
  },
};
