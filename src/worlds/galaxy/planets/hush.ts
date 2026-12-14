import { CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Shape, ShapeGeometry, Vector3, type Material } from "three";
import { sphere, zone } from "../../../engine/physics3d";
import { color, faceted, paint, toon } from "../../../engine/style";
import { Y, ball, halo, orient, shaded, type Kit } from "../kit/art";
import { G, beside, facing, globe, lift, on, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { HUSH, TIDE, WICK } from "../layout";
import { MOTH, createMoth, type MothState } from "./hush-moth";

const C = HUSH.center;
const R = HUSH.radius;
const DEG = Math.PI / 180;
export const HUSH_TOP = facing(C, WICK.center, 0.4);
const TO_TIDE = toward(C, TIDE.center);
const REF = TO_TIDE.clone().addScaledVector(HUSH_TOP, -TO_TIDE.dot(HUSH_TOP)).normalize();
const SIDE = HUSH_TOP.clone().cross(REF).normalize();

export const crown = (polar: number, az: number) =>
  HUSH_TOP.clone()
    .multiplyScalar(Math.cos(polar * DEG))
    .addScaledVector(REF, Math.sin(polar * DEG) * Math.cos(az * DEG))
    .addScaledVector(SIDE, Math.sin(polar * DEG) * Math.sin(az * DEG))
    .normalize();

const LOOKS: Record<MothState, string> = {
  rise: "lifting off a dimmed flower",
  circle: "circling high overhead",
  travel: "flying high toward a flower",
  mark: "hovering, shedding a line of dust on the ground",
  swoop: "swooping low along the dust line",
  seek: "flying up to the little moon",
  drink: "perched on a lamp flower, drinking its glow",
  leave: "flying off into space",
  gone: "gone",
};

export const FLOWERS = [crown(82, 45), crown(118, 135), crown(82, 225), crown(118, 315)];
const HOME = crown(125, 180);
export const MOONLET = { radius: 1.4, alt: 7.4, range: 3.6, period: 22, polar: 100 };
export const moonDir = (t: number) => crown(MOONLET.polar, (t / MOONLET.period) * 360);
export const moonCenter = (t: number) => C.clone().addScaledVector(moonDir(t), R + MOONLET.alt);

function wing(material: Material, fore: boolean) {
  const s = new Shape();
  const pts: [number, number][] = fore
    ? [
        [0, 0.15],
        [0.9, 0.75],
        [1.85, 0.55],
        [1.7, -0.1],
        [0.9, -0.35],
        [0, -0.2],
      ]
    : [
        [0, -0.1],
        [0.8, -0.3],
        [1.15, -0.95],
        [0.55, -1.15],
        [0, -0.6],
      ];
  s.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
  return new Mesh(paint(faceted(new ShapeGeometry(s).rotateX(Math.PI / 2)), fore ? "dusk" : "plum-deep", 0.1, (p) => (p.x > 1.3 ? color("ink") : null)), material);
}

function mothMesh(kit: Kit) {
  const g = new Group();
  const body = shaded(kit, new IcosahedronGeometry(0.42, 0).scale(0.75, 0.7, 1.7), "plum-deep", 0.1);
  const collar = shaded(kit, new IcosahedronGeometry(0.34, 0), "paper-dim", 0.12);
  collar.position.z = 0.45;
  const head = shaded(kit, new IcosahedronGeometry(0.22, 0), "ink", 0.05);
  head.position.z = 0.78;
  const feeler = new ConeGeometry(0.05, 0.75, 3).translate(0, 0.37, 0);
  const feelers = [-1, 1].map((s) => {
    const f = shaded(kit, feeler.clone(), "paper-dim", 0.05, false);
    f.position.set(s * 0.1, 0.12, 0.85);
    f.rotation.set(1.0, 0, -s * 0.5);
    return f;
  });
  feeler.dispose();
  const tongue = new Mesh(new CylinderGeometry(0.025, 0.02, 0.9, 4).translate(0, -0.45, 0), new MeshBasicMaterial({ color: color("gold") }));
  tongue.position.set(0, -0.1, 0.85);
  tongue.rotation.x = -0.5;
  const eyes = new MeshBasicMaterial({ color: color("muted") });
  const spot = new CircleGeometry(0.2, 6).rotateX(-Math.PI / 2);
  const skin = toon("#ffffff", { vertexColors: true });
  skin.side = DoubleSide;
  const wings = [-1, 1].flatMap((s) =>
    [true, false].map((fore) => {
      const pivot = new Group();
      const w = wing(skin, fore);
      w.scale.x = s;
      pivot.add(w);
      if (fore) {
        const e = new Mesh(spot, eyes);
        e.position.set(s * 1.15, 0.02, 0.2);
        pivot.add(e);
      }
      pivot.position.set(s * 0.18, 0.08, fore ? 0.15 : -0.15);
      return { pivot, s, fore };
    }),
  );
  g.add(body, collar, head, ...feelers, tongue, ...wings.map((w) => w.pivot));
  return { group: g, wings, tongue, eyes };
}

function lampFlower(kit: Kit) {
  const g = new Group();
  const stalk = shaded(kit, new CylinderGeometry(0.06, 0.1, 1.15, 5).translate(0, 0.57, 0), "lagoon-deep", 0.08);
  const leaf = new ConeGeometry(0.16, 0.6, 3).translate(0, 0.3, 0);
  const leaves = [-1, 1].map((s) => {
    const l = shaded(kit, leaf.clone(), "go", 0.1);
    l.position.y = 0.3;
    l.rotation.set(0, 0, s * 1.0);
    return l;
  });
  leaf.dispose();
  const cup = shaded(kit, new CylinderGeometry(0.36, 0.1, 0.28, 6).translate(0, 1.25, 0), "plum", 0.08);
  const glow = new MeshBasicMaterial({ color: color("gold") });
  const bulb = new Mesh(new IcosahedronGeometry(0.22, 0), glow);
  bulb.position.y = 1.36;
  const pool = halo("gold", 1.1, 0.5);
  pool.rotation.x = Math.PI / 2;
  pool.position.y = 0.05;
  g.add(stalk, ...leaves, cup, bulb, pool);
  return { group: g, bulb, glow, pool };
}

export const hush: Planet = {
  id: "hush",
  name: "The Hush",
  region: "locket",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "night", floor: "dusk", seed: 17.7 });
    const homeDir = facing(C, TIDE.center, 0.4);
    b.bloom({ id: "hush-home", pad: on(C, R, homeDir), to: "tide:hush", tint: "plum" });
    b.arrival(b.spot("tide", beside(C, R, homeDir, 1.9)));

    const beaten = b.lit("hush");
    const moonUp = moonDir(0);
    const moonAt = moonCenter(0);
    const moonQ = new Quaternion().setFromUnitVectors(Y, moonUp);
    const moon = b.body({ shape: sphere(MOONLET.radius), kind: "kinematic", position: moonAt.clone(), quaternion: moonQ.clone(), friction: 0.9, restitution: 0.05, grabbable: false, name: "hush-moon" });
    const moonField = b.zone(zone.sphere(moonAt.clone(), MOONLET.radius, { g: G, range: MOONLET.range, priority: 1, name: "hush" }));
    const moonGlint: Spot = { at: new Vector3(), up: new Vector3() };
    const glintSide = new Vector3(1, 0, 0);
    const placeMoon = (t: number) => {
      moonUp.copy(moonDir(t));
      moonAt.copy(C).addScaledVector(moonUp, R + MOONLET.alt);
      moonQ.setFromUnitVectors(Y, moonUp);
      moonField.center.copy(moonAt);
      moonGlint.up.copy(glintSide).applyQuaternion(moonQ);
      moonGlint.at.copy(moonAt).addScaledVector(moonGlint.up, MOONLET.radius);
    };
    placeMoon(0);
    b.step(({ h, t }) => {
      placeMoon(t);
      moon.drive(moonAt, moonQ, h);
    });
    const moth = createMoth({ center: C, radius: R, flowers: FLOWERS, home: HOME, reduced: b.reduced, gone: beaten, moon: { dir: moonUp, alt: MOONLET.alt + MOONLET.radius } });
    const free = () => moth.state === "leave" || moth.state === "gone";
    b.bloom({ id: "hush-wick", pad: on(C, R, HUSH_TOP), to: "wick:hush", tint: "gold", hidden: () => !free() });
    const nest = on(C, R, crown(20, 180));
    b.beacon("hush", "The Hush", nest, { mastery: true, locked: () => !free() });
    b.checkpoint(on(C, R, crown(36, 205)));
    b.glint(on(C, R, crown(100, 0)));
    b.glint(on(C, R, crown(95, 180)));
    b.glint(on(C, R, crown(150, 90)));
    b.glint(lift(on(C, R, crown(118, 270)), 2.2));
    b.glint(moonGlint);

    const moonView = new Group();
    moonView.add(ball(b.kit, new Vector3(), MOONLET.radius, "dusk", "plum", 18.3, 1));
    const moonFlower = lampFlower(b.kit);
    moonFlower.group.position.y = MOONLET.radius - 0.05;
    moonView.add(moonFlower.group);
    b.add(moonView);
    b.world.bind(moon, moonView);

    const cocoon = shaded(b.kit, new IcosahedronGeometry(1.05, 0).scale(0.8, 1.3, 0.8), "plum-deep", 0.12);
    orient(cocoon, lift(nest, 1.1));
    cocoon.visible = !beaten;
    b.add(cocoon);
    let shell = beaten ? null : b.still(sphere(1.05), lift(nest, 1.1).at);

    const flowers = FLOWERS.map((f) => {
      const v = lampFlower(b.kit);
      orient(v.group, on(C, R, f), -0.05);
      b.add(v.group);
      return v;
    });

    const view = mothMesh(b.kit);
    view.group.visible = !beaten;
    b.add(view.group);
    const shadow = new Mesh(new CircleGeometry(1.2, 10).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: color("abyss"), transparent: true, opacity: 0, depthWrite: false }));
    b.add(shadow);
    const dust = new MeshBasicMaterial({ color: color("berry"), transparent: true, opacity: 0, depthWrite: false });
    const fleck = new OctahedronGeometry(0.14, 0).scale(1, 0.4, 1);
    const marks = Array.from({ length: 15 }, () => {
      const m = new Mesh(fleck, dust);
      m.visible = false;
      b.add(m);
      return m;
    });

    b.step(({ h }) => {
      const feet = b.character.feet;
      moth.step(h, feet, feet.distanceTo(C) < R + 8);
      if (free() && shell) {
        b.world.remove(shell);
        shell = null;
      }
    });
    b.pound((point) => {
      if (!moth.pound(point)) return;
      jolt = 1;
      b.note(`hit:hush:${moth.hits}`);
      if (free()) b.note("free:hush");
    });
    b.reset(() => moth.reset());
    b.hazard({ id: "hush:moth", kind: "moth", at: moth.position, radius: 2.5, hit: (feet) => moth.touches(feet, b.character.up), active: () => moth.state === "swoop", looks: () => LOOKS[moth.state] });
    b.status(() => ({ hushState: moth.state, hushHits: moth.hits, hushFlower: moth.flower, hushMoon: moth.onMoon }));

    const basis = new Matrix4();
    const fwd = new Vector3();
    const side = new Vector3();
    const dim = new Color(color("muted"));
    const bright = new Color(color("gold"));
    const eyeLit = new Color(color("crystal"));
    const along = new Vector3();
    let carried = 0;
    let shrink = beaten ? 0 : 1;
    let jolt = 0;
    b.frame((dt, t) => {
      const calm = b.reduced ? 0.4 : 1;
      [...flowers, moonFlower].forEach((f, i) => {
        const l = i < flowers.length ? moth.light[i] : moth.hits >= MOTH.hits - 1 && !free() ? moth.light[i] : 0;
        f.glow.color.copy(dim).lerp(bright, l);
        f.bulb.scale.setScalar(0.55 + 0.45 * l);
        (f.pool.material as { opacity: number }).opacity = 0.5 * l;
      });
      const whole = free() ? 0 : 1 - (0.6 * moth.hits) / MOTH.hits;
      shrink = Math.max(whole, shrink - dt / 1.5);
      jolt = Math.max(0, jolt - dt * 3);
      cocoon.visible = shrink > 0.01;
      cocoon.scale.setScalar(Math.max(0.01, shrink) * (1 + 0.15 * jolt * Math.sin(t * 40)));
      view.group.visible = moth.state !== "gone";
      if (!view.group.visible) {
        shadow.visible = false;
        for (const m of marks) m.visible = false;
        return;
      }
      const s = moth.state;
      carried = s === "drink" ? Math.min(1, carried + dt / 2) : Math.max(0, carried - dt / 6);
      view.eyes.color.copy(dim).lerp(eyeLit, Math.max(carried, s === "mark" ? 0.5 + 0.5 * Math.sin(t * 12 * calm) : 0));
      const up = moth.up;
      fwd.copy(moth.heading);
      side.copy(up).cross(fwd).normalize();
      basis.makeBasis(side, up, fwd);
      view.group.position.copy(moth.position);
      view.group.quaternion.setFromRotationMatrix(basis);
      const flap = s === "swoop" ? 0.15 : s === "mark" ? 0.75 : s === "drink" ? 0.35 + 0.25 * Math.sin(t * 2 * calm) : 0.25 + 0.6 * Math.sin(t * 7 * calm);
      const sweep = s === "swoop" ? 0.55 : 0;
      for (const w of view.wings) {
        w.pivot.rotation.set(0, w.s * (sweep + (w.fore ? 0 : 0.15)), w.s * (flap + (w.fore ? 0 : -0.1)));
      }
      view.tongue.visible = s === "drink";
      shadow.visible = true;
      shadow.position.copy(C).addScaledVector(up, R + 0.06);
      shadow.quaternion.setFromUnitVectors(Y, up);
      (shadow.material as { opacity: number }).opacity = 0.6 * Math.max(0, 1 - (moth.altitude - 1) / 5);
      const showing = s === "mark" || s === "swoop";
      dust.opacity = s === "mark" ? 0.35 + 0.55 * moth.progress * (0.75 + 0.25 * Math.sin(t * 10 * calm)) : 0.9;
      marks.forEach((m, i) => {
        const u = i / (marks.length - 1);
        m.visible = showing && (s === "mark" || u > moth.progress + 0.04);
        if (!m.visible) return;
        moth.pathDir(u, along);
        m.position.copy(C).addScaledVector(along, R + 0.1);
        m.quaternion.setFromUnitVectors(Y, along);
      });
    });
  },
};
