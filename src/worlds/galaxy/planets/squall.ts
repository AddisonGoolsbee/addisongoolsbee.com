import { AdditiveBlending, BoxGeometry, CircleGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { box, frameQuaternion, sphere, zone, type Body } from "../../../engine/physics3d";
import { color, faceted, paint, withOutline } from "../../../engine/style";
import { ball, halo, orient } from "../kit/art";
import { createGlower, glowerMesh, GLOWER } from "../kit/e-glower";
import { G, dir, lift, on, perpendicular, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { PUFFBALL, SQUALL, WICK } from "../layout";

const C = SQUALL.center;
const R = SQUALL.radius;
const HOST = toward(SQUALL.center, PUFFBALL.center);
export const STORM = { normal: perpendicular(HOST, dir(1, 0, 0)), islands: 8, low: 1.6, high: 9, window: 0.55, speed: (2 * Math.PI) / 48, size: 3.6, thick: 0.5, eye: 3.2, gap: 7.4, range: 5.6, pier: 3.4, off: 3.7, reach: 30 };
const U = HOST.clone().negate();
const V = STORM.normal.clone().cross(U).normalize();

export const ringDir = (a: number, out = new Vector3()) => out.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a)).normalize();
const tangent = (a: number) => ringDir(a + Math.PI / 2);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const liftOf = (a: number) => {
  const d = Math.abs(wrap(a)) / STORM.window;
  return d >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d);
};

export function islandPose(i: number, t: number, at = new Vector3(), q = new Quaternion()) {
  const a = Math.PI + STORM.speed * t + (i * 2 * Math.PI) / STORM.islands;
  const up = ringDir(a);
  const h = STORM.low + (STORM.high - STORM.low) * liftOf(a);
  at.copy(C).addScaledVector(up, R + h);
  return { at, q: frameQuaternion(up, tangent(a), q), lift: liftOf(a), angle: a };
}

export const CLOUDS = [
  { at: 1.28 * Math.PI, phase: 0 },
  { at: 1.55 * Math.PI, phase: 1.5 },
  { at: 1.8 * Math.PI, phase: 0.6 },
];
export const BOLT = { height: 7.2, radius: 1.2, cycle: 4.2, charge: 1.1, strike: 0.35 };
export const boltState = (phase: number, t: number) => {
  const k = (((t + phase) % BOLT.cycle) + BOLT.cycle) % BOLT.cycle;
  const calm = BOLT.cycle - BOLT.charge - BOLT.strike;
  return k < calm ? "calm" : k < calm + BOLT.charge ? "charge" : "strike";
};
export const cloudAt = (a: number) => C.clone().addScaledVector(ringDir(a), R + BOLT.height);
export const struck = (feet: Vector3, a: number) => {
  const axis = ringDir(a);
  const rel = feet.clone().sub(C);
  const high = rel.dot(axis);
  return high > R && high < R + BOLT.height && rel.projectOnPlane(axis).length() < BOLT.radius;
};

export const EYE = C.clone().addScaledVector(ringDir(0), R + STORM.high + STORM.thick / 2 + STORM.gap + STORM.eye);
const PIER_UP = ringDir(Math.PI).applyAxisAngle(tangent(Math.PI), STORM.off / (R + STORM.low)).normalize();
export const PIER: Spot = { at: C.clone().addScaledVector(PIER_UP, R + STORM.low + STORM.thick / 2), up: PIER_UP };
const across = (s: Spot, metres: number): Spot => ({ at: s.at.clone().addScaledVector(tangent(Math.PI), metres), up: s.up.clone() });
const EYE_UP = ringDir(0);
export const ARENA = { home: EYE_UP.clone().applyAxisAngle(STORM.normal, 0.9), check: EYE_UP.clone().negate() };

export const squall: Planet = {
  id: "squall",
  name: "Squall",
  region: "open",
  center: C,
  size: R,
  build(b) {
    b.zone(zone.sphere(C, R, { g: G, range: STORM.reach, name: "squall" }));
    b.still(sphere(R), C);
    const cloud = ball(b.kit, C, R, "paper", "moon", 91.7, 2);
    b.add(cloud);
    b.hazard({ kind: "sink", at: C, radius: R, hit: (feet) => feet.distanceTo(C) < R + 0.2, looks: () => "a churning sea of cloud" });

    b.still(box(STORM.pier, STORM.thick, STORM.pier), lift(PIER, -STORM.thick / 2).at, frameQuaternion(PIER.up, tangent(Math.PI)));
    const pier = withOutline(new Mesh(paint(faceted(new BoxGeometry(STORM.pier, STORM.thick, STORM.pier, 2, 1, 2)), "dusk", 0.06, (c) => (c.y > 0.2 ? color("cream") : null)).translate(0, -STORM.thick / 2, 0), b.kit.lit));
    orient(pier, PIER);
    pier.quaternion.copy(frameQuaternion(PIER.up, tangent(Math.PI)));
    b.add(pier);
    const dock = b.spot("puffball", across(PIER, -1.1));
    const arrival: Spot = { at: dock.at.clone(), up: dock.up.clone() };
    b.arrival(arrival);
    const eyeSpot = on(EYE, STORM.eye, ARENA.check);
    b.bloom({ id: "squall-back", pad: across(PIER, 1.1), to: "puffball:squall", tint: "plum" });
    b.spot("wick", { at: PIER.at.clone().addScaledVector(STORM.normal, 1.2), up: PIER.up.clone() });

    const slab = new BoxGeometry(STORM.size, STORM.thick, STORM.size, 2, 1, 2);
    const islands = Array.from({ length: STORM.islands }, (_, i) => {
      const pose = islandPose(i, 0);
      const body: Body = b.body({ shape: box(STORM.size, STORM.thick, STORM.size), kind: "kinematic", position: pose.at.clone(), quaternion: pose.q.clone(), friction: 0.95, restitution: 0.02, grabbable: false, name: `squall-isle-${i}` });
      const g = new Group();
      g.add(withOutline(new Mesh(paint(faceted(slab.clone()), "seafoam", 0.08, (c) => (c.y > 0 ? color(i % 2 ? "go" : "lagoon") : null)), b.kit.lit)));
      b.add(g);
      b.world.bind(body, g);
      return body;
    });
    b.dispose(() => slab.dispose());

    const boltMat = new MeshBasicMaterial({ color: color("cream"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
    const glowMat = (tint: string) => new MeshBasicMaterial({ color: color(tint), transparent: true, opacity: 0, side: DoubleSide, blending: AdditiveBlending, depthWrite: false });
    const zig = new BoxGeometry(0.16, 1, 0.16);
    const storms = CLOUDS.map((c) => {
      const at = cloudAt(c.at);
      const up = ringDir(c.at);
      const q = frameQuaternion(up, tangent(c.at));
      const puff = new Group();
      for (let k = 0; k < 5; k++) {
        const m = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(0.9 + (k % 2) * 0.4, 0)), "dusk", 0.12, (p) => (p.y < -0.4 ? color("night") : null)), b.kit.lit));
        m.position.set((k - 2) * 0.75, Math.sin(k * 2.1) * 0.3, Math.cos(k * 1.7) * 0.6);
        puff.add(m);
      }
      puff.position.copy(at);
      puff.quaternion.copy(q);
      const bolt = new Group();
      const segs = 7;
      for (let k = 0; k < segs; k++) {
        const m = new Mesh(zig, boltMat);
        const y0 = -k / segs;
        m.scale.set(1, BOLT.height / segs + 0.2, 1);
        m.position.set(Math.sin(k * 2.7) * 0.35, (y0 - 0.5 / segs) * (BOLT.height - 0.8), Math.cos(k * 1.9) * 0.3);
        m.rotation.z = Math.sin(k * 3.3) * 0.4;
        bolt.add(m);
      }
      bolt.position.copy(at);
      bolt.quaternion.copy(q);
      const ring = new Mesh(new CircleGeometry(BOLT.radius, 18), glowMat("gold"));
      ring.position.copy(C).addScaledVector(up, R + STORM.low + STORM.thick + 0.05);
      ring.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), up);
      b.add(puff, bolt, ring);
      return { ...c, puff, bolt, ring, ringMat: ring.material as MeshBasicMaterial, state: "calm" as ReturnType<typeof boltState> };
    });
    b.dispose(() => {
      boltMat.dispose();
      zig.dispose();
      storms.forEach((s) => (s.ringMat.dispose(), s.ring.geometry.dispose()));
    });
    storms.forEach((s, i) => b.hazard({ kind: "lightning", at: cloudAt(s.at), radius: BOLT.height + 2, active: () => s.state === "strike", hit: (feet) => struck(feet, s.at), looks: () => (s.state === "calm" ? "a dark storm cloud" : "a storm cloud crackling with light"), id: `squall:lightning${i}` }));

    b.zone(zone.sphere(EYE, STORM.eye, { g: G, range: STORM.range, priority: 1, name: "squall-eye" }));
    b.still(sphere(STORM.eye), EYE);
    const eye = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(STORM.eye, 2)), "crystal", 0.06, (c) => (c.dot(EYE_UP) < -2.4 ? color("seafoam") : null)), b.kit.lit));
    eye.position.copy(EYE);
    b.add(eye);
    const ring = halo("crystal", STORM.eye + 2.2, 0.25);
    ring.position.copy(EYE);
    ring.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), STORM.normal);
    b.add(ring);
    b.bloom({ id: "squall-home", pad: on(EYE, STORM.eye, toward(EYE, WICK.center)), to: "wick:squall", tint: "lagoon" });

    const piece = b.piece("squall", "Squall", on(EYE, STORM.eye, ARENA.home));
    const glower = createGlower({ center: EYE, radius: STORM.eye, home: ARENA.home, hits: piece.finished ? GLOWER.hits : 0 });
    const beast = glowerMesh(b.kit);
    b.add(beast.group);
    const glowerAt = new Vector3();
    const glowerQ = new Quaternion();
    const beastBody = b.body({ shape: box(...GLOWER.size), kind: "kinematic", position: glower.pose(glowerAt).clone(), quaternion: frameQuaternion(glower.dir, glower.heading), friction: 0.9, restitution: 0.02, grabbable: false, name: "squall-glower" });
    const waveMat = glowMat("berry");
    const wave = new Mesh(new TorusGeometry(1, 0.12, 3, 32), waveMat);
    b.add(wave);
    b.dispose(() => {
      waveMat.dispose();
      wave.geometry.dispose();
    });
    b.hazard({ kind: "glower", at: EYE, radius: STORM.eye + 3, active: () => glower.mode === "lunge", hit: (feet) => glower.bites(feet), looks: () => "a squat beast with one huge eye", id: "squall:bite" });
    b.hazard({ kind: "shockwave", at: EYE, radius: STORM.eye + 3, active: () => glower.wave >= 0, hit: (feet) => glower.swept(feet), looks: () => "a ring of force rolling over the moon", id: "squall:wave" });

    const gem = new Mesh(faceted(new OctahedronGeometry(0.26, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    const goal = on(EYE, STORM.eye, ARENA.home);
    orient(gem, goal, 0.6);
    b.add(gem);
    let spent = glower.mode === "gone";
    let solid = !spent;
    let jolt = { kind: "none" as "hit" | "bonk" | "none", at: -10 };
    let now = 0;
    b.pound((point, ground) => {
      if (ground !== beastBody) return;
      const r = glower.pound(point);
      if (r === "none") return;
      jolt = { kind: r, at: now };
      const up = b.character.up;
      const away = b.character.feet.sub(beastBody.position).projectOnPlane(up).normalize();
      b.moves.boost(away.multiplyScalar(r === "hit" ? 4.5 : 3).addScaledVector(up, r === "hit" ? 6.5 : 4), 0.2);
      b.note(r === "hit" ? "squall:hit" : "squall:bonk");
    });
    b.reset(() => glower.reset());

    const at = new Vector3();
    const q = new Quaternion();
    let high = 0;
    let riding = -1;
    b.step(({ h, t }) => {
      high = 0;
      islands.forEach((body, i) => {
        const pose = islandPose(i, t, at, q);
        if (pose.lift > 0.9) high = i + 1;
        body.drive(pose.at, pose.q, h);
      });
      for (const s of storms) s.state = boltState(s.phase, t);
      const ch = b.character;
      const ground = ch.grounded ? ch.ground?.body : null;
      riding = islands.findIndex((x) => x === ground);
      const here = b.world.zoneAt(ch.body.position)?.name === "squall-eye";
      if (here && ch.grounded) {
        arrival.at.copy(eyeSpot.at);
        arrival.up.copy(eyeSpot.up);
      }
      glower.step(h, ch.feet, here);
      if (solid && (glower.mode === "leave" || glower.mode === "gone")) {
        solid = false;
        b.world.remove(beastBody);
      }
      if (glower.mode === "gone" && !spent) {
        spent = true;
        b.note("squall:gone");
      }
      if (solid) beastBody.drive(glower.pose(glowerAt), frameQuaternion(glower.dir, glower.heading, glowerQ), h);
      const touch = ch.body.position.clone().addScaledVector(ch.up, -ch.ride * 0.4);
      if (spent && !piece.finished && touch.distanceTo(lift(goal, 0.6).at) < 1.1) piece.done();
    });
    if (spent) b.world.remove(beastBody);
    else b.world.bind(beastBody, beast.group);

    b.frame((_dt, t) => {
      now = t;
      gem.visible = glower.mode === "gone";
      gem.rotation.y = b.reduced ? 0 : t * 1.5;
      gem.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
      if (!b.reduced) ring.rotation.z = t * 0.3;
      for (const s of storms) {
        const k = s.state === "charge" ? 0.25 + 0.25 * Math.abs(Math.sin(t * 22)) : s.state === "strike" ? 0.75 : 0;
        s.ringMat.opacity = k;
        boltMat.opacity = Math.max(...storms.map((x) => (x.state === "strike" ? 0.95 : 0)));
        s.bolt.visible = s.state === "strike";
        s.puff.scale.setScalar(s.state === "charge" && !b.reduced ? 1 + 0.05 * Math.sin(t * 30) : 1);
      }
      if (glower.mode === "leave") beast.group.position.copy(glower.pose(glowerAt));
      beast.group.visible = glower.mode !== "gone";
      const flare = glower.mode === "wind" ? 1 : glower.mode === "hurt" ? 0.6 : 0;
      beast.iris.material.color.set(color(flare > 0.8 ? "cream" : glower.mode === "hurt" ? "berry" : glower.mode === "daze" ? "paper-dim" : "gold"));
      const reel = glower.mode === "daze" && !b.reduced ? t * 9 : 0;
      beast.pupil.position.x = 0.09 * Math.sin(reel);
      beast.pupil.position.y = 0.05 + (reel ? 0.09 * Math.cos(reel) : 0);
      beast.iris.scale.setScalar(1 + flare * 0.35);
      beast.gill.visible = glower.mode !== "hurt" || Math.sin(t * 30) > 0;
      beast.group.scale.set(1, glower.mode === "wind" ? 0.85 : glower.mode === "hurt" ? 0.8 + 0.1 * Math.sin(t * 25) : 1, 1);
      const since = t - jolt.at;
      const bonk = jolt.kind === "bonk" && since < 0.45 ? Math.sin((Math.PI * since) / 0.45) : 0;
      const hit = jolt.kind === "hit" && since < 0.5 ? 1 - since / 0.5 : 0;
      beast.turn.rotation.x = b.reduced ? 0 : 0.4 * bonk;
      beast.turn.position.set(b.reduced ? 0 : 0.08 * hit * Math.sin(t * 70), 0, 0);
      beast.spark.material.opacity = 0.9 * bonk;
      beast.spark.scale.setScalar(0.6 + bonk);
      beast.cracks.forEach((m, i) => (m.visible = i < glower.hits));
      beast.seam.color.set(color(hit > 0 ? "cream" : glower.mode === "hurt" ? "berry" : "gold")).multiplyScalar(b.reduced || hit > 0 ? 1 : 0.75 + 0.25 * Math.sin(t * 4));
      wave.visible = glower.wave >= 0;
      if (wave.visible) {
        const a = glower.wave / STORM.eye;
        wave.position.copy(EYE).addScaledVector(glower.dir, Math.cos(a) * (STORM.eye + 0.15));
        wave.scale.setScalar(Math.max(0.05, Math.sin(a) * (STORM.eye + 0.15)));
        wave.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), glower.dir);
        waveMat.opacity = 0.85;
      }
    });
    b.status(() => ({ squallHigh: high, squallRiding: riding, squallBolts: storms.filter((s) => s.state === "strike").length, squallGlower: glower.mode, squallHits: glower.hits, squallBeast: [...glower.dir.toArray(), ...glower.heading.toArray()].map((x) => x.toFixed(2)).join(" "), squallWave: Number(glower.wave.toFixed(2)) }));
  },
};
