import { AdditiveBlending, BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type Object3D } from "three";
import { box, type Body } from "../../../engine/physics3d";
import { faceted, toon, withOutline } from "../../../engine/style";
import { mountSpots, type Host, type Kit } from "../../../hidden/kit";

const G = 6;
const Y = new Vector3(0, 1, 0);
const ROPE_TOP = 8.6;

export const LIFT = { x: -19.25, z: 13, w: 1.4, top: 0.22, travel: 6.2, mass: 14, bucket: { x: -20.8, inner: 1.2, floor: 0.35, wall: 0.8, mass: 6 } };
export const BOARD = { x0: -18.5, x1: -13.9, z0: 12.4, z1: 13.6, top: LIFT.top + LIFT.travel, h: 1.6 };
export const JUG_HOMES = [
  [-18.15, 12.45],
  [-18.15, 13.55],
  [-17.5, 12.45],
  [-17.5, 13.55],
].map(([x, z]) => new Vector3(x, 0.03, z));

export const HUT = { x0: 15.5, x1: 18.5, z0: 11.7, z1: 14.7, h: 2.9, wall: 0.2, hole: { z0: 12.7, z1: 13.7, h: 1.3 } };

export const TOWER = { x: 17, z: -3, top: 4.6, deck: 2.2 };
export const CRATE = 1.1;
export const CRATE_HOMES = [new Vector3(14.2, CRATE / 2, 1.8), new Vector3(19.2, CRATE / 2, 1.4), new Vector3(14.6, CRATE / 2, -6)];

function lift(k: Kit) {
  const { x, z, w, top, travel, bucket: b } = LIFT;
  const mast = toon("#5a5478");
  for (const mz of [z - 0.85, z + 0.85]) k.solid([0.2, 18.6, 0.2], new Vector3(-20.1, -0.5, mz), "#5a5478", { material: mast });
  k.solid([2.4, 0.22, 1.9], new Vector3(-20.05, 8.95, z), "#5a5478", { material: mast, collide: false });
  for (const px of [x - w / 2 + 0.04, b.x]) {
    const wheel = withOutline(new Mesh(faceted(new CylinderGeometry(0.32, 0.32, 0.12, 12)), toon("gold-deep")));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(px, ROPE_TOP, z);
    k.group.add(wheel);
  }

  const platform = k.moving([w, 0.2, w], new Vector3(x, top - 0.1, z), "#b9c0cf", { name: "hidden-lift-platform" });
  const rail = k.moving([0.08, 0.5, w], new Vector3(x - w / 2 + 0.04, top + 0.25, z), "#ffcf3f");
  const t = 0.08;
  const half = b.inner / 2 + t / 2;
  const bucketParts: [Body, Vector3][] = [
    [k.moving([b.inner + 2 * t, 0.1, b.inner + 2 * t], new Vector3(), "#a87a4e").body, new Vector3(0, -0.05, 0)],
    [k.moving([t, b.wall, b.inner], new Vector3(), "#a87a4e").body, new Vector3(-half, b.wall / 2, 0)],
    [k.moving([t, b.wall, b.inner], new Vector3(), "#a87a4e").body, new Vector3(half, b.wall / 2, 0)],
    [k.moving([b.inner + 2 * t, b.wall, t], new Vector3(), "#a87a4e").body, new Vector3(0, b.wall / 2, -half)],
    [k.moving([b.inner + 2 * t, b.wall, t], new Vector3(), "#a87a4e").body, new Vector3(0, b.wall / 2, half)],
  ];

  const rope = new MeshBasicMaterial({ color: "#e8d4b0" });
  const ropes = [x - w / 2 + 0.04, b.x].map((rx) => {
    const m = new Mesh(new CylinderGeometry(0.025, 0.025, 1, 5), rope);
    m.position.set(rx, 0, z);
    k.group.add(m);
    return m;
  });

  const jugs = JUG_HOMES.map((at, i) => k.jug(`lift-jug-${i}`, { position: at, fill: 1, capped: true }));

  const board = toon("#2a2f4a");
  k.solid([BOARD.x1 - BOARD.x0, BOARD.h, BOARD.z1 - BOARD.z0], new Vector3((BOARD.x0 + BOARD.x1) / 2, BOARD.top - BOARD.h / 2, (BOARD.z0 + BOARD.z1) / 2), "#2a2f4a", { material: board });
  for (const px of [BOARD.x0 + 0.7, BOARD.x1 - 0.7]) k.solid([0.3, BOARD.top - BOARD.h, 0.3], new Vector3(px, (BOARD.top - BOARD.h) / 2, (BOARD.z0 + BOARD.z1) / 2), "#5a5478", { material: mast });
  const bulb = new MeshBasicMaterial({ color: "#fff5dc" });
  const bulbGeo = new IcosahedronGeometry(0.07, 0);
  for (let i = 0; i <= 18; i++) {
    const bx = BOARD.x0 + 0.15 + (i / 18) * (BOARD.x1 - BOARD.x0 - 0.3);
    for (const by of [BOARD.top - 0.12, BOARD.top - BOARD.h + 0.12]) {
      const m = new Mesh(bulbGeo, bulb);
      m.position.set(bx, by, BOARD.z0 - 0.02);
      k.group.add(m);
    }
  }
  for (let i = 0; i < 6; i++) {
    const tile = new Mesh(new BoxGeometry(0.5, 0.7, 0.04), toon(i % 2 ? "#fff5dc" : "#ffcf3f"));
    tile.position.set(BOARD.x0 + 0.9 + i * 0.6, BOARD.top - BOARD.h / 2, BOARD.z0 - 0.03);
    k.group.add(tile);
  }

  const { character, grabber } = k;
  const p = new Vector3();
  const inBucket = (q: Vector3, floor: number) => Math.abs(q.x - b.x) < b.inner / 2 && Math.abs(q.z - z) < b.inner / 2 && q.y > floor - 0.05 && q.y < floor + b.wall + 0.3;
  const onPlatform = (q: Vector3, deck: number) => Math.abs(q.x - x) < w / 2 + 0.05 && Math.abs(q.z - z) < w / 2 + 0.05 && q.y > deck - 0.3 && q.y < deck + 1.2;
  const dynamics = () => k.world.bodies.filter((body) => body.dynamic && body !== character.body && body !== character.legs);
  let s = 0;
  let v = 0;
  let idle = 0;
  k.step((h) => {
    const deck = top + s;
    const floor = b.floor - s;
    const rider = onPlatform(character.feet, deck) && character.grounded;
    let mb = b.mass;
    let mp = LIFT.mass + (rider ? character.o.mass + (grabber.held?.mass ?? 0) : 0);
    const inside: Body[] = [];
    for (const body of dynamics()) {
      if (body.held) continue;
      if (inBucket(body.position, floor)) {
        mb += body.mass;
        inside.push(body);
      } else if (onPlatform(body.position, deck)) mp += body.mass;
    }
    const want = Math.sign(mb - mp) * Math.min(1.8, (G * Math.abs(mb - mp)) / (mb + mp) * 4);
    v += Math.max(-2 * h, Math.min(2 * h, want - v));
    s += v * h;
    if (s <= 0) {
      s = 0;
      v = Math.max(0, v);
    }
    if (s >= travel) {
      s = travel;
      v = Math.min(0, v);
    }
    idle = s >= travel - 0.01 && !rider ? idle + h : 0;
    if (idle > 6) {
      inside.forEach((body, i) => body.teleport(JUG_HOMES[i % JUG_HOMES.length].clone().add(new Vector3(0, 0.3, -0.8 * Math.floor(i / JUG_HOMES.length))), new Quaternion()));
      idle = 0;
    }
    platform.body.drive(p.set(x, top - 0.1 + s, z), platform.body.quaternion, h);
    rail.body.drive(p.set(x - w / 2 + 0.04, top + 0.25 + s, z), rail.body.quaternion, h);
    for (const [body, at] of bucketParts) body.drive(p.set(b.x, b.floor - s, z).add(at), body.quaternion, h);
    const lengths = [ROPE_TOP - (top + s + 0.5), ROPE_TOP - (b.floor - s + b.wall)];
    ropes.forEach((m, i) => {
      m.scale.y = Math.max(0.05, lengths[i]);
      m.position.y = ROPE_TOP - lengths[i] / 2;
    });
    for (const j of jugs) if (j.body.position.y < -30) j.body.teleport(JUG_HOMES[jugs.indexOf(j)].clone().add(new Vector3(0, 0.3, 0)), new Quaternion());
  });
  for (const [body, at] of bucketParts) body.teleport(new Vector3(b.x, b.floor, z).add(at), new Quaternion());

  k.spot(
    "drivein-marquee",
    { center: new Vector3((BOARD.x0 + BOARD.x1) / 2, BOARD.top + 0.6, (BOARD.z0 + BOARD.z1) / 2), size: new Vector3(BOARD.x1 - BOARD.x0, 1.2, BOARD.z1 - BOARD.z0) },
    new Vector3(BOARD.x1 - 0.8, BOARD.top + 0.55, (BOARD.z0 + BOARD.z1) / 2),
  );
}

function hut(k: Kit) {
  const { x0, x1, z0, z1, h, wall, hole } = HUT;
  const tint = "#e8d4b0";
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const win = { x0: 16.6, x1: 17.9, y0: 1.0, y1: 2.1 };
  k.solid([win.x0 - x0, h, wall], new Vector3((x0 + win.x0) / 2, h / 2, z0 + wall / 2), tint);
  k.solid([x1 - win.x1, h, wall], new Vector3((win.x1 + x1) / 2, h / 2, z0 + wall / 2), tint);
  k.solid([win.x1 - win.x0, win.y0, wall], new Vector3((win.x0 + win.x1) / 2, win.y0 / 2, z0 + wall / 2), tint);
  k.solid([win.x1 - win.x0, h - win.y1, wall], new Vector3((win.x0 + win.x1) / 2, (win.y1 + h) / 2, z0 + wall / 2), tint);
  const glass = new MeshStandardMaterial({ color: "#a8d8f0", transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });
  k.solid([win.x1 - win.x0, win.y1 - win.y0, 0.04], new Vector3((win.x0 + win.x1) / 2, (win.y0 + win.y1) / 2, z0 + wall / 2), "#a8d8f0", { material: glass, outline: false });
  k.solid([0.9, 2.1, 0.04], new Vector3(x0 + 0.6, 1.05, z0 - 0.02), "#a87a4e", { collide: false });
  k.solid([wall, h, z1 - z0], new Vector3(x0 + wall / 2, h / 2, cz), tint);
  k.solid([x1 - x0, h, wall], new Vector3(cx, h / 2, z1 - wall / 2), tint);
  k.solid([wall, h, hole.z0 - z0], new Vector3(x1 - wall / 2, h / 2, (z0 + hole.z0) / 2), tint);
  k.solid([wall, h, z1 - hole.z1], new Vector3(x1 - wall / 2, h / 2, (hole.z1 + z1) / 2), tint);
  k.solid([wall, h - hole.h, hole.z1 - hole.z0], new Vector3(x1 - wall / 2, (hole.h + h) / 2, (hole.z0 + hole.z1) / 2), tint);
  k.solid([x1 - x0 + 0.3, 0.2, z1 - z0 + 0.3], new Vector3(cx, h + 0.1, cz), "berry");
  k.solid([0.9, 0.08, 0.5], new Vector3(17.25, 0.9, z0 + 0.45), "#a87a4e");
  const lamp = new Mesh(new IcosahedronGeometry(0.12, 1), new MeshBasicMaterial({ color: "#fff1c9" }));
  lamp.position.set(cx, h - 0.35, cz);
  k.group.add(lamp);
  const shade = withOutline(new Mesh(faceted(new ConeGeometry(0.3, 0.2, 8, 1, true)), toon("ink")));
  shade.position.set(cx, h - 0.22, cz);
  k.group.add(shade);
  k.spot("drivein-hut", { center: new Vector3(cx, 0.6, cz), size: new Vector3(x1 - x0 - 2 * wall, 1.2, z1 - z0 - 2 * wall) }, new Vector3(17.25, 1.25, z0 + 0.45));
}

function tower(k: Kit) {
  const { x, z, top, deck } = TOWER;
  k.solid([0.4, top - 0.2, 0.4], new Vector3(x, (top - 0.2) / 2, z), "#5a5478");
  k.solid([deck, 0.2, deck], new Vector3(x, top - 0.1, z), "dusk");
  k.solid([0.7, 0.5, 0.7], new Vector3(x + 0.45, top + 0.25, z + 0.45), "#b9c0cf");
  const lens = new Mesh(new CylinderGeometry(0.28, 0.28, 0.06, 14), new MeshBasicMaterial({ color: "#fff5dc" }));
  lens.position.set(x + 0.45, top + 0.53, z + 0.45);
  k.group.add(lens);
  const beam = new Mesh(new ConeGeometry(2.6, 60, 18, 1, true).translate(0, -30, 0).rotateX(Math.PI), new MeshBasicMaterial({ color: "#fff5dc", transparent: true, opacity: 0.045, blending: AdditiveBlending, depthWrite: false, side: 2 }));
  beam.position.copy(lens.position);
  k.group.add(beam);
  const sweep = new Quaternion();
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.32);
  let t = 0;
  k.step((h) => {
    t += h;
    beam.quaternion.copy(sweep.setFromAxisAngle(Y, t * 0.25)).multiply(tilt);
  });
  const crates = CRATE_HOMES.map((at, i) => {
    const object: Object3D = withOutline(new Mesh(faceted(new BoxGeometry(CRATE, CRATE, CRATE)), toon(i % 2 ? "#b88d58" : "#c9a06a")));
    return k.loose(box(CRATE, CRATE, CRATE), object, at, { mass: 15, label: "Crate", name: `hidden-crate-${i}` });
  });
  k.step(() => {
    crates.forEach((c, i) => {
      if (c.position.y < -30) c.teleport(CRATE_HOMES[i], new Quaternion());
    });
  });
  k.spot("drivein-tower", { center: new Vector3(x, top + 0.6, z), size: new Vector3(deck, 1.2, deck) }, new Vector3(x - 0.5, top + 0.55, z - 0.5));
}

export function mountHidden(host: Host) {
  return mountSpots(host, lift, hut, tower);
}
