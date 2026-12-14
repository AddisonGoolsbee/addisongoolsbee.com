import { AdditiveBlending, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector3 } from "three";
import { color, hash } from "../../../engine/style";
import { sphere, zone } from "../../../engine/physics3d";
import { ball } from "../kit/art";
import { G, dir, on, perpendicular } from "../kit/place";
import type { Planet } from "../kit/types";
import { SPRIG } from "../layout";

export const BLINK = { radius: 1.2, range: 1.6, orbit: SPRIG.radius + 6.6, watch: 30, speed: 0.12, unseen: 0.25, hop: Math.PI / 2, settle: 0.6 };
export const TELL = { margin: 0.16, shake: 0.09, trail: 11, fade: 2.6 };
const NORMAL = dir(0.9, 0.25, 0.35);
const TAU = Math.PI * 2;
const U = perpendicular(NORMAL);
const V = NORMAL.clone().cross(U).normalize();

export const blinkAt = (phase: number, out = new Vector3()) => out.copy(SPRIG.center).addScaledVector(U, Math.cos(phase) * BLINK.orbit).addScaledVector(V, Math.sin(phase) * BLINK.orbit);

const LIVE = blinkAt(0);

export const blink: Planet = {
  id: "blink",
  name: "Blink",
  region: "hidden",
  center: LIVE,
  size: BLINK.radius,
  build(b) {
    let phase = 0;
    let unseen = 0;
    let hops = 0;
    let stood = 0;
    const center = blinkAt(phase, LIVE);
    const body = b.body({ shape: sphere(BLINK.radius), kind: "kinematic", position: center.clone(), friction: 0.9, restitution: 0.05, grabbable: false, name: "blink" });
    const mesh: Mesh = ball(b.kit, new Vector3(), BLINK.radius, "paper", "moon", 51.5, 1);
    b.add(mesh);
    b.world.bind(body, mesh);
    const field = b.zone(zone.sphere(center.clone(), BLINK.radius, { g: G, range: BLINK.range, name: "blink" }));
    const up = new Vector3(0, 1, 0);
    const arrival = on(center, BLINK.radius, up.clone());
    b.arrival(arrival);
    const goal = on(center, BLINK.radius, up.clone());
    const piece = b.piece("blink", "Blink", goal);
    const q = new Quaternion();
    const next = new Vector3();
    const place = () => {
      field.center.copy(center);
      const away = center.clone().sub(SPRIG.center).normalize();
      arrival.at.copy(center).addScaledVector(away, BLINK.radius);
      arrival.up.copy(away);
      goal.at.copy(arrival.at);
      goal.up.copy(away);
    };
    place();
    const wisp = new MeshBasicMaterial({ color: color("cream"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
    const ghost = new Mesh(mesh.geometry, wisp);
    const motes = Array.from({ length: TELL.trail }, () => new Mesh(new OctahedronGeometry(0.24, 0), wisp));
    for (const m of [ghost, ...motes]) {
      m.visible = false;
      b.add(m);
    }
    const trail = { from: 0, arc: 0, at: center.clone(), t: TELL.fade };
    let seenAt = phase;
    const eye = new Vector3();
    const look = new Vector3();
    const side = new Vector3();
    const rise = new Vector3();
    const probe = new Vector3();
    let edge = 0;
    const leaving = () => {
      b.character.eye(1, eye);
      look.copy(center).sub(eye);
      const d = look.length();
      if (d > BLINK.watch || !b.sees(center)) return 0;
      look.divideScalar(d);
      side.crossVectors(look, b.character.up).normalize();
      rise.crossVectors(side, look).normalize();
      const reach = d * Math.tan(TELL.margin);
      let out = 0;
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!b.sees(probe.copy(center).addScaledVector(side, x * reach).addScaledVector(rise, y * reach))) out++;
      return Math.min(1, out / 2);
    };
    b.frame((dt, t) => {
      edge += ((stood > 0 ? 0 : leaving()) - edge) * Math.min(1, dt * 12);
      if (!b.reduced && edge > 0.01) {
        const k = edge * TELL.shake;
        mesh.position.x += Math.sin(t * 61) * k;
        mesh.position.y += Math.sin(t * 53 + 1.3) * k;
        mesh.position.z += Math.sin(t * 47 + 2.1) * k;
      }
      trail.t += dt;
      const left = Math.max(0, 1 - trail.t / TELL.fade);
      wisp.opacity = 0.9 * left;
      ghost.visible = left > 0;
      ghost.position.copy(trail.at);
      ghost.scale.setScalar(0.6 + 0.4 * left);
      motes.forEach((m, i) => {
        const s = (i + 1) / (TELL.trail + 1);
        m.visible = left > 0 && (b.reduced || trail.t > s * 0.35);
        blinkAt(trail.from + trail.arc * s, m.position);
        m.scale.setScalar(0.6 + 0.8 * s);
      });
    });
    b.step(({ h }) => {
      const on = b.character.grounded && b.character.ground?.body === body;
      stood = on ? stood + h : 0;
      if (stood > BLINK.settle) piece.done();
      const seen = b.sees(center);
      if (seen) seenAt = phase;
      unseen = !on && b.character.feet.distanceTo(center) < BLINK.watch && !seen ? unseen + h : 0;
      if (unseen > BLINK.unseen) {
        hops++;
        phase += BLINK.hop + hash(hops, 3, 7) * Math.PI;
        trail.from = seenAt;
        trail.arc = ((((phase - seenAt) % TAU) + TAU * 1.5) % TAU) - TAU / 2;
        blinkAt(seenAt, trail.at);
        trail.t = 0;
        unseen = 0;
        blinkAt(phase, center);
        body.teleport(center, q);
        b.note("blink:hop");
      } else {
        phase += BLINK.speed * h;
        blinkAt(phase, next);
        body.drive(next, q, h);
        center.copy(next);
      }
      place();
    });
    b.status(() => ({ blinkHops: hops, blinkPhase: Number(phase.toFixed(2)), blinkEdge: Number(edge.toFixed(2)), blinkTrail: `${trail.from.toFixed(2)} ${trail.arc.toFixed(2)} ${Math.max(0, 1 - trail.t / TELL.fade).toFixed(2)}` }));
  },
};
