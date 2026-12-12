import { AdditiveBlending, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector3 } from "three";
import { planet, sphere, type Body, type GravityField } from "../../../engine/physics3d";
import { color, faceted, paint, rock, toon, withOutline } from "../../../engine/style";
import { dir, on, perpendicular } from "../kit/place";
import type { Planet } from "../kit/types";
import { WICK } from "../layout";

export const THAW = { a: 70, q: 12, period: 150, shell: 2.1, core: 1, melt: 30, pull: 13, tail: 14 };
const E = 1 - THAW.q / THAW.a;
const B = THAW.a * Math.sqrt(1 - E * E);
export const AWAY = dir(0.15, 0.55, 1);
const MINOR = perpendicular(AWAY, new Vector3(1, 0, 0));

export function cometAt(t: number, out = new Vector3()) {
  const phase = Math.PI + (2 * Math.PI * t) / THAW.period;
  return out
    .copy(WICK.center)
    .addScaledVector(AWAY, THAW.a * (E - Math.cos(phase)))
    .addScaledVector(MINOR, B * Math.sin(phase));
}

const LIVE = cometAt(0);

export const meltAt = (p: Vector3) => p.distanceTo(WICK.center) < THAW.melt;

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
    let shell: Body | null = null;
    const freeze = () => {
      if (shell) return;
      const feet = b.character.feet;
      if (feet.distanceTo(center) < THAW.shell + 0.2) b.character.teleport(center.clone().addScaledVector(feet.clone().sub(center).normalize(), THAW.shell + 0.1), feet.clone().sub(center).normalize());
      shell = b.body({ shape: sphere(THAW.shell), kind: "kinematic", position: center.clone(), friction: 0.2, restitution: 0.05, grabbable: false, name: "thaw-ice" });
    };
    freeze();
    const field = b.field(planet(center.clone(), THAW.shell + 1.5, THAW.pull, THAW.shell + 7, "thaw")) as Extract<GravityField, { kind: "point" }>;
    const ice = new Mesh(faceted(new IcosahedronGeometry(THAW.shell, 1)), toon("crystal", { transparent: true }));
    (ice.material as { opacity: number }).opacity = 0.7;
    const core = withOutline(new Mesh(paint(rock(THAW.core, 61.3, 1, 0.08, 1), "dusk", 0.08, (p) => (p.y > 0.3 ? color("paper-dim") : null)), b.kit.lit));
    b.add(ice, core);
    const arrival = on(center, THAW.shell, AWAY.clone().negate());
    b.arrival(arrival);
    const seed = { at: center.clone(), up: new Vector3(0, 1, 0) };
    const piece = b.piece("thaw", "Thaw", seed);
    const gem = new Mesh(faceted(new OctahedronGeometry(0.2, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    b.add(gem);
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
    });

    let melt = 0;
    const next = new Vector3();
    const out = new Vector3();
    const place = () => {
      field.center.copy(center);
      out.copy(center).sub(WICK.center).normalize();
      arrival.at.copy(center).addScaledVector(out, shell ? THAW.shell : THAW.core);
      arrival.up.copy(out);
      seed.up.copy(out);
      seed.at.copy(center).addScaledVector(out, THAW.core + 0.25);
    };
    place();
    b.step(({ h, t }) => {
      cometAt(t, next);
      coreBody.drive(next, q, h);
      shell?.drive(next, q, h);
      center.copy(next);
      const hot = meltAt(center);
      melt = Math.min(1, Math.max(0, melt + (hot ? h : -h) / 3));
      if (hot && melt > 0.5 && shell) {
        b.world.remove(shell);
        shell = null;
        b.note("thaw:melt");
      }
      if (!hot && melt < 0.5) freeze();
      place();
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      if (!piece.finished && !shell && touch.distanceTo(seed.at) < 1.1) piece.done();
    });
    b.frame((_dt, t) => {
      ice.position.copy(center);
      core.position.copy(center);
      ice.scale.setScalar(Math.max(0.01, 1 - melt * 0.98));
      gem.position.copy(seed.at);
      gem.rotation.y = b.reduced ? 0 : t * 2;
      gem.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
      tail.forEach((m, i) => {
        const k = (i + 1) / THAW.tail;
        m.position.copy(center).addScaledVector(out, 1.6 + k * 9 * (0.6 + 0.4 * melt)).addScaledVector(MINOR, b.reduced ? 0 : Math.sin(t * 2 + i) * 0.3 * k);
        m.scale.setScalar(1.4 - k);
      });
    });
    b.status(() => ({ thawMelt: Number(melt.toFixed(2)), thawFrom: Number(center.distanceTo(WICK.center).toFixed(1)) }));
  },
};
