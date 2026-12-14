import { AdditiveBlending, Matrix4, Mesh, MeshBasicMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { color } from "../../../engine/style";
import { Y } from "../kit/art";
import { moonlet } from "../kit/a-moons";
import { beside, facing, globe, on } from "../kit/place";
import type { Planet } from "../kit/types";
import { ORRERY, PUFFBALL, WICK } from "../layout";

export const CORE = { radius: 3, range: 7 };
export const ORBITS = [
  { radius: 7, y: 0, speed: 0.3, phase: 0, size: 2, tint: "seafoam", floor: "go" },
  { radius: 11.5, y: 2.5, speed: -0.2, phase: 2.2, size: 2, tint: "moon", floor: "paper-dim" },
  { radius: 16, y: 5, speed: 0.15, phase: 4.1, size: 2, tint: "crystal", floor: "lagoon" },
  { radius: 20.5, y: 8, speed: -0.16, phase: 1.3, size: 2.1, tint: "gold", floor: "gold-deep" },
];
export const MOON_RANGE = 3.6;
export const SATELLITE = { radius: 0.9, range: 1.4, orbit: 6.4, period: 12 };

export const orbitAt = (i: number, t: number, out = new Vector3()) => {
  const o = ORBITS[i];
  const a = o.phase + o.speed * t;
  return out.set(Math.cos(a) * o.radius, o.y, Math.sin(a) * o.radius).add(ORRERY.center);
};

export const satelliteAngle = (t: number) => (t / SATELLITE.period) * Math.PI * 2;
export const ahead = (t: number, out = new Vector3()) => {
  const o = ORBITS[3];
  const a = o.phase + o.speed * t;
  return out.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(Math.sign(o.speed));
};
export const satelliteAt = (t: number, out = new Vector3()) => {
  const a = satelliteAngle(t);
  return orbitAt(3, t, out).addScaledVector(Y, Math.cos(a) * SATELLITE.orbit).addScaledVector(ahead(t), Math.sin(a) * SATELLITE.orbit);
};
export const TELL = { lead: 0.3, beat: 0.4, ticks: 3, plane: 0.2 };
const TAU = Math.PI * 2;
const side = new Vector3();
export const passIn = (up: Vector3, t: number) => {
  ahead(t, side);
  const rem = (((Math.atan2(up.dot(side), up.dot(Y)) - satelliteAngle(t)) % TAU) + TAU) % TAU;
  return { time: (rem / TAU) * SATELLITE.period, off: Math.abs(up.dot(side.cross(Y))) };
};

const basis = new Matrix4();
export function satelliteTurn(t: number, out = new Quaternion()) {
  const a = satelliteAngle(t);
  const side = ahead(t);
  const up = Y.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
  const k = Y.clone().cross(side);
  return out.setFromRotationMatrix(basis.makeBasis(k, up, k.clone().cross(up)));
}

export const orrery: Planet = {
  id: "orrery",
  name: "The Orrery",
  region: "sprig",
  center: ORRERY.center,
  size: 23,
  build(b) {
    const c = ORRERY.center;
    globe(b, { center: c, radius: CORE.radius, tint: "berry", floor: "gold", seed: 8.1, range: CORE.range });
    const back = facing(c, PUFFBALL.center, 0.6);
    b.bloom({ id: "orrery-home", pad: on(c, CORE.radius, back), to: "puffball:orrery", tint: "plum" });
    b.arrival(b.spot("puffball", beside(c, CORE.radius, back, 1.6)));
    for (const o of ORBITS) {
      const ring = new Mesh(new TorusGeometry(o.radius, 0.03, 3, 64), new MeshBasicMaterial({ color: color("starlight"), transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(c).setY(c.y + o.y);
      b.add(ring);
    }

    const movers = ORBITS.map((o, i) => moonlet(b, { name: `orbiter-${i}`, radius: o.size, range: MOON_RANGE, tint: o.tint, floor: o.floor, seed: 20 + i, at: orbitAt(i, 0) }));
    const satellite = moonlet(b, { name: "orrery-satellite", radius: SATELLITE.radius, range: SATELLITE.range, tint: "cream", floor: "gold", seed: 31, at: satelliteAt(0) });
    const path = new Mesh(new TorusGeometry(SATELLITE.orbit, 0.025, 3, 48), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false }));
    b.add(path);
    const start = satelliteTurn(0).invert();

    b.glint(movers[0].pin(Y));
    b.glint(movers[1].pin(new Vector3(0, -1, 0)));
    b.glint(movers[2].pin(Y));
    b.checkpoint(movers[1].pin(Y));
    b.checkpoint(movers[2].pin(new Vector3(1, 0.4, 0)));
    b.glint(movers[3].pin(new Vector3(0, -1, 0)));
    b.beacon("orrery", "The Orrery", satellite.pin(Y), { mastery: true });
    const pad = { at: new Vector3(), up: new Vector3() };
    b.bloom({ id: "orrery-wick", pad, to: "wick:sprig", tint: "gold" });

    const outer = movers[3];
    const shadowMat = new MeshBasicMaterial({ color: color("abyss"), transparent: true, opacity: 0.4, depthWrite: false });
    const shadow = new Mesh(new SphereGeometry(outer.radius + 0.04, 14, 3, 0, Math.PI * 2, 0, 0.5), shadowMat);
    const glowMat = new MeshBasicMaterial({ color: color("muted") });
    const glow = new Mesh(new TorusGeometry(SATELLITE.radius + 0.4, 0.05, 3, 24), glowMat);
    const mark = new Mesh(new TorusGeometry(0.5, 0.05, 3, 20), b.kit.glow("gold"));
    const dim = color("muted").clone();
    const bright = color("gold").clone();
    const FACE = new Vector3(0, 0, 1);
    mark.rotation.x = Math.PI / 2;
    b.add(shadow, glow, mark);
    const me = new Vector3();
    const over = new Vector3();
    let wait = Infinity;
    let near = 0;
    b.step(({ t }) => {
      const ch = b.character;
      const standing = ch.grounded && ch.ground?.body === outer.body;
      me.copy(ch.feet).sub(outer.center).normalize();
      const due = passIn(me, t).time - TELL.lead;
      const left = standing && passIn(me, t + Math.max(0, due)).off < TELL.plane ? due : Infinity;
      for (let k = TELL.ticks; k >= 0; k--) {
        const at = k * TELL.beat;
        if (wait > at && left <= at && left > at - 0.25) b.note(k ? "orrery:tick" : "orrery:chime");
      }
      wait = left;
      near = Number.isFinite(left) ? Math.max(0, Math.min(1, 1 - left / (TELL.beat * (TELL.ticks + 1)))) : 0;
    });
    b.frame(() => {
      const d = over.copy(satellite.center).sub(outer.center).normalize();
      shadow.position.copy(outer.center);
      shadow.quaternion.setFromUnitVectors(Y, d);
      shadowMat.opacity = 0.35 + 0.3 * near;
      glow.position.copy(satellite.center);
      mark.position.copy(outer.center).addScaledVector(Y, outer.radius + 0.03);
      glow.quaternion.setFromUnitVectors(FACE, d);
      glow.scale.setScalar(1 + 0.35 * near);
      glowMat.color.copy(dim).lerp(bright, near);
    });

    const turn = new Quaternion();
    const next = new Vector3();
    const Z = new Vector3(0, 0, 1);
    const place = (t: number, h: number) => {
      movers.forEach((m, i) => m.move(orbitAt(i, t, next), h));
      satellite.move(satelliteAt(t, next), h, satelliteTurn(t, turn).multiply(start));
      path.position.copy(movers[3].center);
      path.quaternion.setFromUnitVectors(Z, Y.clone().cross(ahead(t, next)));
      const m = movers[3];
      pad.up.copy(facing(m.center, WICK.center, 0.35));
      pad.at.copy(m.center).addScaledVector(pad.up, m.radius);
    };
    b.step(({ h, t }) => place(t, h));
    place(0, 1 / 60);
    for (const m of [...movers, satellite]) m.body.teleport(m.center, m.turn);
  },
};
