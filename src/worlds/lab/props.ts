import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshToonMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  BoxGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
} from "three";
import { box, capsule, convexObject, sphere, type BodyOptions } from "../../engine/physics3d";
import { color, faceted, paint, rock, toon, withOutline } from "../../engine/style";

export interface Prop {
  id: string;
  label: string;
  item?: string;
  object: Group;
  body: Omit<BodyOptions, "position" | "quaternion">;
}

const part = (geometry: BufferGeometry, material: Material, outline = true) => {
  const mesh = new Mesh(geometry, material);
  return outline ? withOutline(mesh) : mesh;
};

const shaded = (geometry: BufferGeometry, tint: string, jitter = 0.05) => part(paint(faceted(geometry), tint, jitter), toon("#ffffff", { vertexColors: true }));

const wrap = (...meshes: Mesh[]) => {
  const g = new Group();
  g.add(...meshes);
  return g;
};

function hullProp(id: string, label: string, object: Group, body: Omit<Prop["body"], "shape">): Prop {
  const { shape } = convexObject(object, 48);
  return { id, label, object, body: { ...body, shape } };
}

export function moonRock(i: number): Prop {
  const r = 0.17 + ((i * 37) % 5) * 0.03;
  const mesh = part(paint(rock(r, i * 3.7 + 1, 1, 0.3), i % 2 ? "moon" : "paper-dim", 0.08), toon("#ffffff", { vertexColors: true }));
  return hullProp(`rock-${i}`, "Moon rock", wrap(mesh), { mass: 2 + r * 12, friction: 0.8, restitution: 0.15 });
}

export function juggleBall(i: number): Prop {
  const tint = ["berry", "gold", "lagoon"][i % 3];
  const mesh = part(paint(faceted(new IcosahedronGeometry(0.065, 1)), tint, 0.07), toon("#ffffff", { vertexColors: true }));
  return { id: `ball-${i}`, label: "Juggling ball", object: wrap(mesh), body: { shape: sphere(0.065), mass: 0.13, restitution: 0.3, friction: 0.9, angularDamping: 0.6 } };
}

export function jug(i: number, full: boolean): Prop {
  const profile = [
    [0, 0],
    [0.13, 0],
    [0.145, 0.03],
    [0.145, 0.34],
    [0.12, 0.42],
    [0.05, 0.46],
    [0.045, 0.52],
    [0, 0.52],
  ].map(([x, y]) => new Vector2(x, y - 0.26));
  const shellMat = new MeshToonMaterial({ color: color("crystal"), transparent: true, opacity: 0.55, depthWrite: false });
  const shell = part(faceted(new LatheGeometry(profile, 10)), shellMat);
  const cap = part(faceted(new CylinderGeometry(0.05, 0.05, 0.03, 10)), toon("#1d5fb3"), false);
  cap.position.y = 0.27;
  const meshes = [shell, cap];
  if (full) {
    const water = part(faceted(new CylinderGeometry(0.135, 0.125, 0.36, 10)), toon("#3a80d6"), false);
    water.position.y = -0.07;
    meshes.push(water);
  }
  const object = wrap(...meshes);
  shell.renderOrder = 1;
  return hullProp(`jug-${i}`, full ? "Full water jug" : "Water jug", object, {
    mass: full ? 19 : 0.8,
    friction: 0.7,
    restitution: full ? 0.05 : 0.35,
  });
}

const MUSHROOMS = [
  { name: "Chanterelle", cap: "gold", stem: "paper", w: 0.09, h: 0.05 },
  { name: "King bolete", cap: "#8a5a35", stem: "paper-dim", w: 0.1, h: 0.06 },
  { name: "Fly agaric", cap: "berry", stem: "cream", w: 0.095, h: 0.055 },
];

export function mushroom(i: number): Prop {
  const m = MUSHROOMS[i % MUSHROOMS.length];
  const stem = shaded(new CylinderGeometry(0.03, 0.04, 0.12, 8), m.stem);
  const capGeo = new SphereGeometry(m.w, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  capGeo.scale(1, m.h / m.w, 1);
  const cap = shaded(capGeo, m.cap, 0.08);
  cap.position.y = 0.055;
  return hullProp(`mushroom-${i}`, m.name, wrap(stem, cap), {
    mass: 0.12,
    friction: 0.9,
    restitution: 0.2,
  });
}

export function ringPlanet(): Prop {
  const ball = part(paint(faceted(new IcosahedronGeometry(0.26, 1)), "plum", 0.08), toon("#ffffff", { vertexColors: true }));
  const ring = part(faceted(new TorusGeometry(0.42, 0.035, 3, 18)), toon("gold"), false);
  ring.rotation.x = Math.PI / 2.4;
  return { id: "planet-ring", label: "Ring planet", object: wrap(ball, ring), body: { shape: sphere(0.26), mass: 2.5, restitution: 0.55 } };
}

export function berryPlanet(): Prop {
  const ball = part(paint(faceted(new IcosahedronGeometry(0.2, 1)), "berry", 0.1), toon("#ffffff", { vertexColors: true }));
  return { id: "planet-berry", label: "Berry planet", object: wrap(ball), body: { shape: sphere(0.2), mass: 1.6, restitution: 0.6 } };
}

function paperTexture(word: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 176;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f3f2ee";
  g.fillRect(0, 0, 256, 176);
  g.fillStyle = "rgba(26,33,56,0.08)";
  for (let y = 22; y < 176; y += 26) g.fillRect(16, y, 224, 2);
  g.fillStyle = "#115e59";
  g.font = "600 44px Fredoka, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(word, 128, 88);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function page(i: number, word: string): Prop {
  const edge = part(new BoxGeometry(0.42, 0.29, 0.014), toon("moonlit"));
  const face = new Mesh(new PlaneGeometry(0.4, 0.27), new MeshToonMaterial({ map: paperTexture(word), side: DoubleSide }));
  face.position.z = 0.0075;
  const back = face.clone();
  back.position.z = -0.0075;
  back.rotation.y = Math.PI;
  return { id: `page-${i}`, label: `Page piece "${word}"`, object: wrap(edge, face, back), body: { shape: box(0.42, 0.29, 0.014), mass: 0.12, friction: 0.9, restitution: 0.1, angularDamping: 1.2, linearDamping: 0.5 } };
}

export function vaultDial(): Prop {
  const disc = shaded(new CylinderGeometry(0.3, 0.3, 0.1, 14), "#5d6680", 0.04);
  const rim = part(faceted(new TorusGeometry(0.3, 0.03, 4, 14)), toon("#c9a24a"), false);
  rim.rotation.x = Math.PI / 2;
  const knob = shaded(new CylinderGeometry(0.08, 0.09, 0.09, 8), "#c9a24a");
  knob.position.y = 0.08;
  const notch = part(new BoxGeometry(0.03, 0.02, 0.1), toon("gold"), false);
  notch.position.set(0, 0.055, -0.22);
  return hullProp("dial", "Vault dial", wrap(disc, rim, knob, notch), { mass: 7, friction: 0.6, restitution: 0.1 });
}

export function flag(): Prop {
  const pole = shaded(new CylinderGeometry(0.022, 0.022, 1.5, 6), "starlight");
  const cloth = new Mesh(new PlaneGeometry(0.5, 0.32, 1, 1), new MeshToonMaterial({ color: color("lagoon"), side: DoubleSide }));
  cloth.position.set(0.26, 0.56, 0);
  const star = new Mesh(new PlaneGeometry(0.11, 0.11), new MeshToonMaterial({ color: color("gold"), side: DoubleSide }));
  star.position.set(0.26, 0.56, 0.002);
  star.rotation.z = Math.PI / 4;
  return { id: "flag", label: "Moon flag", object: wrap(pole, cloth, star), body: { shape: capsule(0.03, 1.5), mass: 1.1, friction: 0.7, restitution: 0.1 } };
}

const CRATES = ["turquoise", "plum", "dusk", "lagoon-deep", "plum-deep", "turquoise"];

export function crate(i: number): Prop {
  const body = shaded(new BoxGeometry(0.5, 0.5, 0.5), CRATES[i % CRATES.length], 0.04);
  const band = part(new BoxGeometry(0.52, 0.07, 0.52), toon("gold"), false);
  return { id: `crate-${i}`, label: "Crate", object: wrap(body, band), body: { shape: box(0.5, 0.5, 0.5), mass: 1.4, friction: 0.6, restitution: 0.1 } };
}

export function feather(): Prop {
  const vane = new Mesh(new PlaneGeometry(0.07, 0.2, 1, 2), new MeshToonMaterial({ color: "#fffdf6", side: DoubleSide }));
  const v = vane.geometry.getAttribute("position");
  for (let i = 0; i < v.count; i++) v.setX(i, v.getX(i) * (1 - Math.abs(v.getY(i)) * 3.2));
  vane.geometry.computeVertexNormals();
  vane.rotation.x = -Math.PI / 2;
  const tip = new Mesh(new PlaneGeometry(0.05, 0.05), new MeshToonMaterial({ color: "#2fc6b3", side: DoubleSide }));
  tip.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
  tip.position.z = -0.1;
  tip.position.y = 0.002;
  const quill = new Mesh(new CylinderGeometry(0.004, 0.004, 0.25, 4), toon("#e8dcc4"));
  quill.rotation.x = Math.PI / 2;
  return {
    id: "feather",
    label: "Feather",
    item: "feather",
    object: wrap(vane, tip, quill),
    body: { shape: box(0.07, 0.012, 0.25), mass: 0.01, friction: 0.9, restitution: 0, linearDamping: 7, angularDamping: 3 },
  };
}

export function steelBall(): Prop {
  const mesh = part(paint(faceted(new IcosahedronGeometry(0.09, 1)), "#9aa6bf", 0.06), toon("#ffffff", { vertexColors: true }));
  return { id: "steel-ball", label: "Steel ball", object: wrap(mesh), body: { shape: sphere(0.09), mass: 6, friction: 0.5, restitution: 0.15 } };
}
