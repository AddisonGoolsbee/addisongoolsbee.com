import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Object3D,
} from "three";
import { box, type Body, type World } from "../../engine/physics3d";
import { faceted, hash, paint, stars, toon, withOutline } from "../../engine/style";
import { GLYPHS, drawGlyph } from "../../pocket/farGlyphs";
import { frame, type Station } from "./rock";

const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
export const DIAL_STEP = Math.PI / 3;

function placed(station: Station, x: number, y: number, z: number, turn = 0) {
  const g = new Group();
  g.position.copy(station.local(x, y, z));
  g.quaternion.copy(station.q).multiply(new Quaternion().setFromAxisAngle(Y, turn));
  return g;
}

const solid = (world: World, object: Object3D, size: [number, number, number], at: Vector3, kind: "static" | "kinematic" = "static") => {
  object.updateMatrixWorld(true);
  const q = object.getWorldQuaternion(new Quaternion());
  const body = world.add({ shape: box(...size), kind, position: object.localToWorld(at.clone()), quaternion: q, friction: 0.9 });
  if (kind === "kinematic") world.keepAwake(body);
  return body;
};

function dialTexture() {
  const c = document.createElement("canvas");
  c.width = 6 * 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff5dc";
  g.fillRect(0, 0, c.width, c.height);
  GLYPHS.forEach((glyph, i) => {
    g.save();
    g.translate(i * 64 + 32, 32);
    g.rotate(-Math.PI / 2);
    drawGlyph(g, glyph, 0, 0, 44, "#1a2138");
    g.restore();
    g.fillStyle = "#c9b48a";
    g.fillRect(i * 64, 0, 2, 64);
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = NearestFilter;
  return t;
}

export function buildSuitcase(world: World, scene: Group, station: Station) {
  const group = placed(station, -0.25, 0.15, 1.3, Math.PI / 2);
  scene.add(group);
  const leather = toon("#8a4a3a");
  const shell = withOutline(new Mesh(faceted(new BoxGeometry(0.8, 0.24, 0.5)), leather));
  shell.position.y = 0.12;
  group.add(shell);
  for (const x of [-0.3, 0.3]) {
    const strap = new Mesh(new BoxGeometry(0.05, 0.25, 0.51), toon("#5a2e26"));
    strap.position.set(x, 0.12, 0);
    group.add(strap);
  }
  solid(world, group, [0.8, 0.24, 0.56], new Vector3(0, 0.12, 0.01));
  const hinge = new Group();
  hinge.position.set(0, 0.24, -0.25);
  group.add(hinge);
  const lid = withOutline(new Mesh(faceted(new BoxGeometry(0.8, 0.05, 0.5)), leather));
  lid.position.set(0, 0.025, 0.25);
  hinge.add(lid);
  const handle = withOutline(new Mesh(faceted(new BoxGeometry(0.2, 0.04, 0.04)), toon("ink")));
  handle.position.set(0, 0.07, 0.43);
  hinge.add(handle);
  const lidBody = solid(world, lid, [0.8, 0.05, 0.5], new Vector3(), "kinematic");
  const inside = new Mesh(new BoxGeometry(0.72, 0.01, 0.42), toon("#3a2a4a"));
  inside.position.y = 0.235;
  group.add(inside);
  const ticket = new Group();
  const paper = withOutline(new Mesh(faceted(new BoxGeometry(0.22, 0.012, 0.09)), toon("paper")));
  const stripe = new Mesh(new BoxGeometry(0.05, 0.014, 0.09), toon("berry"));
  stripe.position.x = 0.06;
  ticket.add(paper, stripe);
  ticket.position.set(0.05, 0.245, 0.02);
  ticket.rotation.y = 0.3;
  group.add(ticket);

  const texture = dialTexture();
  const face = new MeshBasicMaterial({ map: texture });
  const rim = toon("gold");
  const dials = [-0.18, 0, 0.18].map((x) => {
    const d = new Mesh(new CylinderGeometry(0.07, 0.07, 0.12, 6), [face, rim, rim]);
    d.position.set(x, 0.18, 0.28);
    group.add(d);
    return d;
  });
  return {
    group,
    hinge,
    lid,
    lidBody,
    ticket,
    dials,
    axis: () => X.clone().applyQuaternion(group.getWorldQuaternion(new Quaternion())),
    drive(open: number, h: number) {
      hinge.rotation.x = -open * 1.85;
      lid.updateMatrixWorld(true);
      lidBody.drive(lid.getWorldPosition(new Vector3()), lid.getWorldQuaternion(new Quaternion()), h);
    },
    show(angles: number[]) {
      dials.forEach((d, i) => d.rotation.set(angles[i], 0, Math.PI / 2));
    },
  };
}

export function buildTurnstile(world: World, scene: Group, station: Station) {
  const base = placed(station, -0.35, 0.15, -2.35);
  scene.add(base);
  const post = withOutline(new Mesh(faceted(new CylinderGeometry(0.09, 0.12, 1.0, 8)), toon("ink")));
  post.position.y = 0.5;
  base.add(post);
  solid(world, base, [0.22, 1.0, 0.22], new Vector3(0, 0.5, 0));
  const arch = new Group();
  for (const x of [-0.85, 0.85]) {
    const leg = withOutline(new Mesh(faceted(new BoxGeometry(0.1, 2.2, 0.1)), toon("gold")));
    leg.position.set(x, 1.1, 0);
    arch.add(leg);
    solid(world, base, [0.1, 2.2, 0.1], new Vector3(x, 1.1, 0));
  }
  const top = withOutline(new Mesh(faceted(new BoxGeometry(1.8, 0.14, 0.14)), toon("gold")));
  top.position.y = 2.2;
  arch.add(top);
  const roofA = withOutline(new Mesh(faceted(new BoxGeometry(0.5, 0.06, 0.06)), toon("berry")));
  roofA.position.set(-0.17, 2.45, 0);
  roofA.rotation.z = 0.7;
  const roofB = roofA.clone();
  roofB.position.x = 0.17;
  roofB.rotation.z = -0.7;
  arch.add(roofA, roofB);
  base.add(arch);
  const rotor = new Group();
  rotor.position.y = 0.9;
  base.add(rotor);
  const arms: { body: Body; mesh: Mesh }[] = [];
  for (let i = 0; i < 3; i++) {
    const arm = withOutline(new Mesh(faceted(new BoxGeometry(0.62, 0.06, 0.06)), toon("gold-deep")));
    const a = (i / 3) * Math.PI * 2;
    arm.position.set(Math.cos(a) * 0.36, 0, -Math.sin(a) * 0.36);
    arm.rotation.y = a;
    rotor.add(arm);
    arms.push({ body: solid(world, arm, [0.62, 0.06, 0.06], new Vector3(), "kinematic"), mesh: arm });
  }
  const p = new Vector3();
  const q = new Quaternion();
  return {
    rotor,
    center: () => rotor.getWorldPosition(new Vector3()),
    up: station.up,
    arm: () => arms[0].mesh.getWorldPosition(new Vector3()),
    drive(angle: number, h: number) {
      rotor.rotation.y = angle;
      rotor.updateMatrixWorld(true);
      for (const a of arms) a.body.drive(a.mesh.getWorldPosition(p), a.mesh.getWorldQuaternion(q), h);
    },
  };
}

export function buildClock(world: World, scene: Group, station: Station) {
  const base = placed(station, -0.4, 0.15, 0.4, Math.PI / 2);
  scene.add(base);
  const post = withOutline(new Mesh(faceted(new CylinderGeometry(0.06, 0.08, 1.9, 6)), toon("ink")));
  post.position.y = 0.95;
  base.add(post);
  solid(world, base, [0.14, 1.9, 0.14], new Vector3(0, 0.95, 0));
  const face = new Group();
  face.position.set(0, 2.05, 0.1);
  base.add(face);
  const disc = withOutline(new Mesh(faceted(new CylinderGeometry(0.36, 0.36, 0.08, 18)), toon("paper")));
  disc.rotation.x = Math.PI / 2;
  face.add(disc);
  solid(world, face, [0.72, 0.72, 0.08], new Vector3());
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    for (let k = 0; k <= i; k++) {
      const dot = new Mesh(new CircleGeometry(0.03, 8), toon("ink"));
      const r = 0.27;
      dot.position.set(Math.sin(a) * r + (k - i / 2) * 0.07 * Math.cos(a), Math.cos(a) * r - (k - i / 2) * 0.07 * Math.sin(a), 0.045);
      face.add(dot);
    }
  }
  const hand = new Group();
  const blade = new Mesh(new BoxGeometry(0.035, 0.26, 0.02), toon("berry"));
  blade.position.y = 0.11;
  const loco = new Mesh(new BoxGeometry(0.08, 0.05, 0.02), toon("berry"));
  loco.position.y = 0.25;
  hand.add(blade, loco);
  hand.position.z = 0.06;
  face.add(hand);
  return {
    set(theta: number) {
      hand.rotation.z = -(theta - station.lon);
    },
  };
}

export function buildSky() {
  const group = new Group();
  group.add(stars(1600, 1500, 7));
  const g = new IcosahedronGeometry(1, 3);
  const planet = new Mesh(
    paint(faceted(g), "#8a6ac8", 0.05, (c) => {
      const band = Math.sin(c.y * 11 + hash(Math.round(c.x * 4), 0, 3) * 0.6);
      return new Color(band > 0.4 ? "#c9a8ff" : band < -0.5 ? "#5a3f9a" : "#8a6ac8");
    }),
    toon("#ffffff", { vertexColors: true }),
  );
  planet.scale.setScalar(260);
  planet.position.set(330, -300, -820);
  group.add(planet);
  const ring = new Mesh(new CylinderGeometry(470, 470, 1, 64, 1, true), new MeshBasicMaterial({ color: "#e8d8ff", transparent: true, opacity: 0.16, side: 2, depthWrite: false }));
  ring.position.copy(planet.position);
  ring.rotation.set(0.35, 0, 0.25);
  ring.scale.y = 40;
  group.add(ring);
  return group;
}

export function buildSteam(scene: Group) {
  const geo = new IcosahedronGeometry(0.16, 0);
  const puffs = Array.from({ length: 14 }, () => {
    const m = new Mesh(geo, new MeshBasicMaterial({ color: "#f4f0ff", transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false;
    scene.add(m);
    return { m, age: 9, v: new Vector3() };
  });
  let next = 0;
  return {
    emit(at: Vector3, up: Vector3, carry: Vector3) {
      const p = puffs[next++ % puffs.length];
      p.age = 0;
      p.m.position.copy(at);
      p.v.copy(up).multiplyScalar(2.4).addScaledVector(carry, 0.6);
      p.m.visible = true;
    },
    update(dt: number) {
      for (const p of puffs) {
        if (p.age > 1.1) {
          p.m.visible = false;
          continue;
        }
        p.age += dt;
        p.m.position.addScaledVector(p.v, dt);
        p.m.scale.setScalar(0.7 + p.age * 1.3);
        (p.m.material as MeshBasicMaterial).opacity = Math.max(0, 0.6 * (1 - p.age / 1.1));
      }
    },
  };
}

export function buildExitRails(scene: Group) {
  const group = new Group();
  group.visible = false;
  scene.add(group);
  const mat = new MeshBasicMaterial({ color: "#ffcf3f", transparent: true, opacity: 0 });
  const sleepers: Mesh[] = [];
  for (let i = 0; i < 40; i++) {
    const s = new Mesh(new BoxGeometry(1.6, 0.06, 0.2), mat);
    s.position.z = i * 1.1;
    group.add(s);
    sleepers.push(s);
  }
  for (const x of [-0.5, 0.5]) {
    const rail = new Mesh(new BoxGeometry(0.06, 0.06, 44), mat);
    rail.position.set(x, 0.06, 22);
    group.add(rail);
  }
  return {
    group,
    lay(at: Vector3, up: Vector3, forward: Vector3) {
      group.position.copy(at);
      frame(up, forward, group.quaternion);
      group.visible = true;
    },
    set(k: number) {
      mat.opacity = Math.min(1, k);
    },
  };
}
