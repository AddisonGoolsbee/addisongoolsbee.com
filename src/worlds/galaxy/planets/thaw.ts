import { AdditiveBlending, BoxGeometry, ConeGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box, frameQuaternion, sphere, zone, type Body, type Shape } from "../../../engine/physics3d";
import { color, faceted, paint, rock, toon, withOutline } from "../../../engine/style";
import { createCarry, createIce } from "../kit/e-ice";
import { G, dir, perpendicular, rotateDir } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { WICK } from "../layout";

export const THAW = { a: 70, q: 16, period: 150, shell: 4.6, core: 2.4, melt: 30, tail: 14, range: 16, reach: 14.5, sky: 0.55 };
const E = 1 - THAW.q / THAW.a;
const B = THAW.a * Math.sqrt(1 - E * E);
export const AWAY = dir(0.15, 0.55, 1);
const MINOR = perpendicular(AWAY, new Vector3(1, 0, 0));
export const NORTH = AWAY.clone().cross(MINOR).normalize();
const SOUTH_EAST = MINOR.clone();

export const SPIRE = { height: 10.5, width: 1.4, top: 3, steps: 7, rise: 1.3, out: 2.4, step: 1.6, turn: Math.PI / 3 };
export const CHUTE = { from: Math.PI / 2 + 0.14, to: Math.PI + 0.37, lip: 4.8, kick: 0.5, width: 2.4, thick: 0.3, segments: 20, gaps: [4, 16], gap: 2, step: [1.4, 1.6], top: 10.5, drag: 0.03, need: 5, fling: 7, lift: 3 };
export const SPIKES = { inner: 0.65, outer: 1.12, height: 3.1 };
export const SHRINE = { tilt: 0.2, pillar: 1 };

export function cometAt(t: number, out = new Vector3()) {
  const phase = Math.PI + (2 * Math.PI * t) / THAW.period;
  return out
    .copy(WICK.center)
    .addScaledVector(AWAY, THAW.a * (E - Math.cos(phase)))
    .addScaledVector(MINOR, B * Math.sin(phase));
}

const LIVE = cometAt(0);

export const meltAt = (p: Vector3) => p.distanceTo(WICK.center) < THAW.melt;
export const homeOpen = (t: number) => {
  const c = cometAt(t);
  return !meltAt(c) && WICK.center.clone().sub(c).normalize().dot(PAD) > THAW.sky;
};

export const chuteDir = (theta: number, out = new Vector3()) => out.copy(NORTH).multiplyScalar(Math.cos(theta)).addScaledVector(AWAY, Math.sin(theta)).normalize();
const LAST = CHUTE.from + (CHUTE.to - CHUTE.from) * 0.9;
const RISE = CHUTE.step.reduce((a, b) => a + b, 0);
const segmentOf = (theta: number) => Math.floor(((theta - CHUTE.from) * CHUTE.segments) / (CHUTE.to - CHUTE.from));
const inGap = (i: number) => CHUTE.gaps.some((g) => i >= g && i < g + CHUTE.gap);
const terrace = (theta: number, i: number) => CHUTE.gaps.reduce((r, g, k) => (g + CHUTE.gap <= i ? r + CHUTE.step[k] : r), 0) - (RISE * (theta - CHUTE.from)) / (CHUTE.to - CHUTE.from);
export const chuteHeight = (theta: number, i = segmentOf(theta)) => SPIRE.height + ((CHUTE.lip - SPIRE.height) * (Math.min(theta, LAST) - CHUTE.from)) / (LAST - CHUTE.from) + (theta > LAST ? (CHUTE.kick * (theta - LAST)) / (CHUTE.to - LAST) : 0) + terrace(theta, i);
const chuteTheta = (p: Vector3) => {
  const th = Math.atan2(p.dot(AWAY), p.dot(NORTH));
  return th < -1 ? th + 2 * Math.PI : th;
};
export const chutePoint = (theta: number, i = segmentOf(theta)) => chuteDir(theta).multiplyScalar(THAW.shell + chuteHeight(theta, i));

const FROM_WICK_SIDE = AWAY.clone().negate();
export const spiked = (d: Vector3) => {
  const a = d.angleTo(FROM_WICK_SIDE);
  return a > SPIKES.inner && a < SPIKES.outer;
};
export const PILLAR = rotateDir(FROM_WICK_SIDE, MINOR, SHRINE.tilt);
export const PAD = rotateDir(FROM_WICK_SIDE, MINOR, -SHRINE.tilt * 1.6);
export const TOP = AWAY.clone();
const SPIRE_SIDE = perpendicular(TOP, NORTH.clone().negate());
export const ARRIVE = rotateDir(TOP, NORTH, 0.48);
const azOf = (d: Vector3) => {
  const flat = d.clone().projectOnPlane(TOP).normalize();
  return Math.atan2(SPIRE_SIDE.clone().cross(flat).dot(TOP), SPIRE_SIDE.dot(flat));
};
const WIND = azOf(ARRIVE) > 0 ? 1 : -1;
const FIRST = azOf(ARRIVE) + WIND * 0.9;
export const stepAt = (k: number) =>
  TOP.clone()
    .multiplyScalar(THAW.shell + SPIRE.rise * k - 0.6)
    .add(SPIRE_SIDE.clone().applyAxisAngle(TOP, FIRST + WIND * (k - 1) * SPIRE.turn).multiplyScalar(SPIRE.out));

interface Part {
  shape: Shape;
  offset: Vector3;
  q: Quaternion;
  ice: boolean;
  name: string;
  body: Body | null;
}

export function chuteParts() {
  const parts: { offset: Vector3; q: Quaternion; length: number }[] = [];
  const n = CHUTE.segments;
  for (let i = 0; i < n; i++) {
    if (inGap(i)) continue;
    const t0 = CHUTE.from + ((CHUTE.to - CHUTE.from) * i) / n;
    const t1 = CHUTE.from + ((CHUTE.to - CHUTE.from) * (i + 1)) / n;
    const a = chutePoint(t0, i);
    const b = chutePoint(t1, i);
    const forward = b.clone().sub(a).normalize();
    const radial = a.clone().add(b).normalize();
    const up = radial.clone().addScaledVector(forward, -radial.dot(forward)).normalize();
    parts.push({ offset: a.clone().add(b).multiplyScalar(0.5).addScaledVector(up, -CHUTE.thick / 2), q: frameQuaternion(up, forward), length: a.distanceTo(b) + 0.12 });
  }
  return parts;
}

export const thaw: Planet = {
  id: "thaw",
  name: "Thaw",
  region: "hidden",
  center: LIVE,
  size: THAW.shell,
  build(b) {
    const center = cometAt(0, LIVE);
    const q = new Quaternion();
    const coreBody = b.body({ shape: sphere(THAW.core), kind: "kinematic", position: center.clone(), friction: 0.9, restitution: 0.05, grabbable: false, name: "thaw-core" });
    const field = b.zone(zone.sphere(center.clone(), THAW.shell, { g: G, range: THAW.range, name: "thaw" }));

    const parts: Part[] = [];
    const part = (shape: Shape, offset: Vector3, pq: Quaternion, ice: boolean, name: string) => parts.push({ shape, offset, q: pq, ice, name, body: null });
    part(sphere(THAW.shell), new Vector3(), new Quaternion(), false, "thaw-mantle");
    const nq = frameQuaternion(TOP, SPIRE_SIDE);
    part(box(SPIRE.width, SPIRE.height + 0.6, SPIRE.width), TOP.clone().multiplyScalar(THAW.shell + SPIRE.height / 2 - 0.3), nq, true, "thaw-spire");
    part(box(SPIRE.top, 0.4, SPIRE.top), TOP.clone().multiplyScalar(THAW.shell + SPIRE.height - 0.2), nq, false, "thaw-crown");
    const steps: Vector3[] = [];
    for (let k = 1; k <= SPIRE.steps; k++) {
      const at = stepAt(k);
      steps.push(at);
      part(box(SPIRE.step, 0.4, SPIRE.step), at, frameQuaternion(at.clone().normalize(), SPIRE_SIDE), false, `thaw-step-${k}`);
    }
    const chute = chuteParts();
    chute.forEach((c, i) => part(box(CHUTE.width, CHUTE.thick, c.length), c.offset, c.q, true, `thaw-chute-${i}`));
    const pillarTop = THAW.shell + 0.5;
    part(box(SHRINE.pillar, pillarTop - THAW.core + 0.4, SHRINE.pillar), PILLAR.clone().multiplyScalar((pillarTop + THAW.core - 0.4) / 2), frameQuaternion(PILLAR, perpendicular(PILLAR)), false, "thaw-pillar");

    const ice = new Set<Body>();
    const glide = createIce(b.character, ice, { top: CHUTE.top, drag: CHUTE.drag });
    const flung = createCarry(b.character);
    let frozen = false;
    const freeze = () => {
      if (frozen) return;
      frozen = true;
      if (b.character.feet.distanceTo(center) < THAW.shell + 0.2) b.character.teleport(center.clone().addScaledVector(ARRIVE, THAW.shell + 0.1), ARRIVE);
      for (const p of parts) {
        p.body = b.body({ shape: p.shape, kind: "kinematic", position: center.clone().add(p.offset), quaternion: p.q, friction: p.ice ? 0.05 : 0.9, restitution: 0.02, grabbable: false, name: p.name });
        if (p.ice) ice.add(p.body);
      }
    };
    const thawOut = () => {
      if (!frozen) return;
      frozen = false;
      for (const p of parts) if (p.body) b.world.remove(p.body);
      for (const p of parts) p.body = null;
      ice.clear();
      glide.reset();
      flung.stop();
    };
    freeze();

    const glass = toon("crystal", { transparent: true });
    (glass as unknown as { opacity: number }).opacity = 0.75;
    const snow = paint(faceted(new IcosahedronGeometry(THAW.shell, 2)), "cream", 0.05, (c) => (c.clone().normalize().dot(TOP) > 0.9 ? color("seafoam") : null));
    const mantle = withOutline(new Mesh(snow, b.kit.lit));
    const pieces: BufferGeometry[] = [];
    const placed = (g: BufferGeometry, offset: Vector3, pq: Quaternion) => g.applyQuaternion(pq).translate(offset.x, offset.y, offset.z);
    const add = (g: BufferGeometry, offset: Vector3, pq: Quaternion) => pieces.push(placed(g, offset, pq));
    add(new BoxGeometry(SPIRE.width, SPIRE.height + 0.6, SPIRE.width), TOP.clone().multiplyScalar(THAW.shell + SPIRE.height / 2 - 0.3), nq);
    add(new BoxGeometry(SPIRE.top, 0.4, SPIRE.top), TOP.clone().multiplyScalar(THAW.shell + SPIRE.height - 0.2), nq);
    for (const s of steps) add(new BoxGeometry(SPIRE.step, 0.4, SPIRE.step), s, frameQuaternion(s.clone().normalize(), SPIRE_SIDE));
    for (const c of chute) add(new BoxGeometry(CHUTE.width, CHUTE.thick, c.length), c.offset, c.q);
    const iceMesh = new Mesh(faceted(mergeGeometries(pieces.map((g) => g.toNonIndexed()))), glass);
    pieces.forEach((g) => g.dispose());
    const spikes: BufferGeometry[] = [];
    for (let i = 0; i < 260; i++) {
      const y = 1 - (2 * (i + 0.5)) / 260;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996;
      const d = FROM_WICK_SIDE.clone().multiplyScalar(y).addScaledVector(MINOR, r * Math.cos(a)).addScaledVector(NORTH, r * Math.sin(a)).normalize();
      if (!spiked(d)) continue;
      const tall = SPIKES.height * (0.75 + 0.25 * Math.abs(Math.sin(i * 1.7)));
      const cone = new ConeGeometry(0.22, tall, 4).translate(0, tall / 2, 0);
      spikes.push(placed(cone, d.clone().multiplyScalar(THAW.shell - 0.05), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d)));
    }
    const spikeMesh = withOutline(new Mesh(paint(faceted(mergeGeometries(spikes.map((g) => g.toNonIndexed()))), "crystal", 0.12), b.kit.lit));
    spikes.forEach((g) => g.dispose());
    const pillar = withOutline(new Mesh(paint(faceted(new BoxGeometry(SHRINE.pillar, pillarTop - THAW.core + 0.4, SHRINE.pillar)), "dusk", 0.08), b.kit.lit));
    pillar.quaternion.copy(frameQuaternion(PILLAR, perpendicular(PILLAR)));
    const core = withOutline(new Mesh(paint(rock(THAW.core, 61.3, 1, 0.08, 1), "dusk", 0.08, (p) => (p.y > 0.3 ? color("paper-dim") : null)), b.kit.lit));
    const comet = new Group();
    comet.add(mantle, iceMesh, spikeMesh, core);
    b.add(comet, pillar);

    const arrival: Spot = { at: new Vector3(), up: new Vector3() };
    b.arrival(arrival);
    const pad: Spot = { at: new Vector3(), up: PAD.clone() };
    b.bloom({ id: "thaw-home", pad, to: "wick", tint: "crystal", hidden: () => !frozen || !homeOpen(clock) });
    const seed: Spot = { at: new Vector3(), up: PILLAR.clone() };
    const piece = b.piece("thaw", "Thaw", seed);
    const gem = new Mesh(faceted(new OctahedronGeometry(0.26, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    b.add(gem);
    b.hazard({ kind: "icicles", at: center, radius: THAW.shell + SPIKES.height, active: () => frozen, hit: (feet) => spiked(feet.clone().sub(center).normalize()) && feet.distanceTo(center) < THAW.shell + SPIKES.height, looks: () => "a forest of tall icicles" });

    const mote = new OctahedronGeometry(0.16, 0);
    const tailMat = new MeshBasicMaterial({ color: color("crystal"), transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false });
    const tail = Array.from({ length: THAW.tail }, () => {
      const m = new Mesh(mote, tailMat);
      b.add(m);
      return m;
    });
    b.dispose(() => {
      mote.dispose();
      tailMat.dispose();
      glass.dispose();
    });

    let melt = 0;
    let clock = 0;
    const next = new Vector3();
    const out = new Vector3();
    const base = new Vector3();
    let last = 0;
    let grounded = false;
    const place = () => {
      field.center.copy(center);
      field.radius = frozen ? THAW.shell : THAW.core;
      const ground = frozen ? THAW.shell : THAW.core;
      arrival.at.copy(center).addScaledVector(ARRIVE, ground);
      arrival.up.copy(ARRIVE);
      pad.at.copy(center).addScaledVector(PAD, ground);
      seed.at.copy(center).addScaledVector(PILLAR, pillarTop);
    };
    place();
    b.step(({ h, t }) => {
      clock = t;
      cometAt(t, next);
      coreBody.drive(next, q, h);
      for (const p of parts) if (p.body) p.body.drive(out.copy(next).add(p.offset), p.q, h);
      center.copy(next);
      const hot = meltAt(center);
      melt = Math.min(1, Math.max(0, melt + (hot ? h : -h) / 3));
      if (hot && melt > 0.5 && frozen) {
        thawOut();
        b.note("thaw:melt");
      }
      if (!hot && melt < 0.5) freeze();
      place();
      glide.step(h);
      flung.step();
      const feet = b.character.feet.sub(center);
      const th = chuteTheta(feet);
      const near = frozen && th >= CHUTE.to - 0.05 && th < CHUTE.to + 0.3;
      if (near && !b.character.grounded && (grounded || last < CHUTE.to - 0.05)) {
        const up = feet.clone().normalize();
        const above = feet.length() - THAW.shell - chuteHeight(CHUTE.to);
        const v = b.character.body.velocity;
        coreBody.pointVelocity(b.character.body.position, base);
        const fast = v.clone().sub(base).projectOnPlane(up).length() >= CHUTE.need;
        if (fast && above > -0.6 && above < 4.5 && Math.abs(feet.dot(MINOR)) < CHUTE.width / 2 + 0.6) {
          v.copy(base).addScaledVector(chuteDir(CHUTE.to + Math.PI / 2).projectOnPlane(up).normalize(), CHUTE.fling).addScaledVector(up, CHUTE.lift);
          flung.start();
          b.note("thaw:fling");
        }
      }
      last = th;
      grounded = b.character.grounded;
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      if (!piece.finished && frozen && touch.distanceTo(seed.at.clone().addScaledVector(PILLAR, 0.6)) < 1.1) piece.done();
    });
    b.frame((_dt, t) => {
      comet.position.copy(center);
      const k = Math.max(0.01, 1 - melt * 0.98);
      mantle.scale.setScalar(Math.max(THAW.core / THAW.shell, k));
      iceMesh.scale.setScalar(k);
      spikeMesh.scale.setScalar(k);
      pillar.position.copy(center).addScaledVector(PILLAR, (pillarTop + THAW.core - 0.4) / 2);
      gem.position.copy(seed.at).addScaledVector(PILLAR, 0.6);
      gem.rotation.y = b.reduced ? 0 : t * 2;
      gem.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
      out.copy(center).sub(WICK.center).normalize();
      tail.forEach((m, i) => {
        const s = (i + 1) / THAW.tail;
        m.position.copy(center).addScaledVector(out, THAW.reach + s * 9 * (0.6 + 0.4 * melt)).addScaledVector(SOUTH_EAST, b.reduced ? 0 : Math.sin(t * 2 + i) * 0.3 * s);
        m.scale.setScalar(1.4 - s);
      });
    });
    b.status(() => ({ thawMelt: Number(melt.toFixed(2)), thawFrom: Number(center.distanceTo(WICK.center).toFixed(1)), thawIce: glide.on, thawSpeed: Number(glide.speed.toFixed(1)), thawFrozen: frozen }));
  },
};
