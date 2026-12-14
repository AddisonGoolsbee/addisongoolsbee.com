import * as THREE from "three";
import { box, convex, sphere, type World } from "../../../engine/physics3d";
import { palette } from "../../../palette";
import { assemble, chamferBox, lathe, part, rod, strut, type RGB } from "../../../engine/style/shapes";
import { LONE, PLAZA, SITES, TRAIL, onPlanet, planetFrame } from "./layout";
import { lowPoly } from "./props";
import { signTexture } from "./textures";

type V3 = [number, number, number];

export function buildFarSide(physics: World, glow: THREE.Texture) {
  const group = new THREE.Group();
  const rock = new THREE.MeshLambertMaterial({ color: palette["plum-deep"], flatShading: true });
  const stone = new THREE.MeshLambertMaterial({ color: "#4a5596", flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: "#232a5c", flatShading: true });
  const gold = new THREE.MeshBasicMaterial({ color: palette.gold });
  const trim = new THREE.MeshBasicMaterial({ color: "#2dd4bf" });
  const halo = new THREE.SpriteMaterial({ map: glow, color: palette.gold, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });

  const site = (theta: number, phi: number, lift = 0, yaw = 0) => {
    const { at, up } = onPlanet(theta, phi, lift);
    const g = new THREE.Group();
    g.position.set(...at);
    g.quaternion.copy(planetFrame(up, yaw));
    group.add(g);
    g.updateMatrixWorld(true);
    return g;
  };
  const block = (g: THREE.Group, size: V3, at: V3, mat: THREE.Material, solid = true) => {
    const mesh = new THREE.Mesh(chamferBox(...size, Math.min(0.04, Math.min(...size) * 0.2)), mat);
    mesh.position.set(...at);
    g.add(mesh);
    if (solid) physics.add({ shape: box(...size), kind: "static", position: g.localToWorld(new THREE.Vector3(...at)), quaternion: g.quaternion.clone(), friction: 0.8 });
    return mesh;
  };
  const hewn = (g: THREE.Group, size: V3, at: V3, mat: THREE.Material, seed: number) => {
    const [w, h, d] = size;
    const n = (v: number) => Math.max(1, Math.round(v / 0.55));
    const geo = lowPoly(new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)), Math.min(0.09, Math.min(...size) * 0.3), seed, (v) => Math.abs(v.y) > h / 2 - 1e-3);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...at);
    g.add(mesh);
    physics.add({ shape: box(...size), kind: "static", position: g.localToWorld(new THREE.Vector3(...at)), quaternion: g.quaternion.clone(), friction: 0.8 });
    return mesh;
  };
  const boulder = (g: THREE.Group, size: number, at: V3, seed: number) => {
    const mesh = new THREE.Mesh(lowPoly(new THREE.IcosahedronGeometry(size, 0), size * 0.3, seed), rock);
    mesh.position.set(...at);
    g.add(mesh);
    physics.add({ shape: sphere(size * 0.85), kind: "static", position: g.localToWorld(new THREE.Vector3(...at)), friction: 0.8 });
  };
  const posts = new Map<number, THREE.BufferGeometry>();
  const post = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const lamp = (g: THREE.Group, at: V3, height = 2.2) => {
    physics.add({ shape: box(0.08, height, 0.08), kind: "static", position: g.localToWorld(new THREE.Vector3(at[0], height / 2, at[2])), quaternion: g.quaternion.clone(), friction: 0.8 });
    if (!posts.has(height)) posts.set(height, lampPost(height));
    const mesh = new THREE.Mesh(posts.get(height), post);
    mesh.position.set(at[0], 0, at[2]);
    g.add(mesh);
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), gold);
    bulb.position.set(at[0], height + 0.08, at[2]);
    const light = new THREE.Sprite(halo);
    light.position.copy(bulb.position);
    light.scale.setScalar(1.3);
    g.add(bulb, light);
  };

  for (let theta = TRAIL.from, k = 0; theta <= TRAIL.to; theta += 11, k++) {
    const g = site(theta, TRAIL.phi + (k % 2 ? 4 : -4));
    lamp(g, [0, 0, 0]);
  }

  const crater = site(SITES.crater.theta, SITES.crater.phi);
  for (let k = 1; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    boulder(crater, 0.55 + (k % 3) * 0.15, [Math.sin(a) * 2.7, 0.1, Math.cos(a) * 2.7], 30 + k);
  }

  const arch = site(SITES.arch.theta, SITES.arch.phi, 0, Math.PI / 2);
  for (const x of [-1.15, 1.15]) block(arch, [0.5, 3, 0.6], [x, 1.5, 0.1], stone);
  block(arch, [2.8, 0.45, 0.7], [0, 3.2, 0.1], stone);
  block(arch, [2.4, 0.06, 0.06], [0, 2.95, 0.46], trim, false);
  for (const x of [-1.15, 1.15]) {
    block(arch, [0.64, 0.2, 0.74], [x, 0.1, 0.1], dark, false);
    block(arch, [0.62, 0.2, 0.72], [x, 2.9, 0.1], dark, false);
  }
  block(arch, [0.4, 0.5, 0.16], [0, 3.25, 0.46], dark, false);
  lamp(arch, [1.9, 0, 1.4], 1.6);

  const burrow = site(SITES.burrow.theta, SITES.burrow.phi, 0, 0.2);
  const W = 3.2;
  const H = 2.7;
  hewn(burrow, [W, H, 0.3], [0, H / 2, -1.6], rock, 61);
  for (const x of [-1, 1]) hewn(burrow, [0.3, H, W], [(x * W) / 2, H / 2, 0], rock, 62 + x);
  for (const x of [-1, 1]) hewn(burrow, [(W - 1.2) / 2, H, 0.3], [x * ((W - 1.2) / 4 + 0.6), H / 2, 1.6], rock, 66 + x);
  hewn(burrow, [1.2, H - 2.1, 0.3], [0, 2.1 + (H - 2.1) / 2, 1.6], rock, 68);
  hewn(burrow, [W + 0.4, 0.3, W + 0.4], [0, H + 0.15, 0], rock, 69);
  boulder(burrow, 0.9, [1.4, H + 0.2, -0.6], 51);
  boulder(burrow, 0.7, [-1.2, H + 0.1, 0.9], 52);

  const pillar = site(SITES.pillar.theta, SITES.pillar.phi, 0, -0.6);
  const h = SITES.pillar.height;
  hewn(pillar, [1.6, h, 1.6], [0, h / 2, 0], stone, 71);
  block(pillar, [1.7, 0.08, 1.7], [0, h - 0.02, 0], trim, false);
  [0.8, 1.6, 2.4].forEach((top, k) => {
    const a = 2.2 + k * 1.25;
    hewn(pillar, [0.9, top, 0.9], [Math.sin(a) * 1.5, top / 2, Math.cos(a) * 1.5], rock, 72 + k);
  });

  const plaza = site(PLAZA.theta, 0);
  const ring = (r: number, y: number) => Array.from({ length: 18 }, (_, k) => new THREE.Vector3(Math.cos((k / 18) * Math.PI * 2) * r, y, Math.sin((k / 18) * Math.PI * 2) * r));
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(PLAZA.radius + 1.6, PLAZA.radius + 1.9, 0.3, 18), dark);
  disc.position.y = 0;
  const edge = new THREE.Mesh(new THREE.TorusGeometry(PLAZA.radius + 1.6, 0.04, 4, 36), trim);
  edge.rotation.x = Math.PI / 2;
  edge.position.y = 0.15;
  plaza.add(disc, edge);
  const hull = convex([...ring(PLAZA.radius + 1.6, 0.15), ...ring(PLAZA.radius + 1.9, -0.6)]);
  physics.add({ shape: hull.shape, kind: "static", position: plaza.localToWorld(hull.center.clone()), quaternion: plaza.quaternion.clone(), friction: 0.8 });
  lamp(plaza, [0, 0.15, 0], 3.2);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.55),
    new THREE.MeshBasicMaterial({ map: signTexture("B-SIDE", palette.gold, "#fff3c2", 512, 160), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  );
  sign.position.set(0, 2.7, 0);
  plaza.add(sign);
  const bulbs: number[] = [];
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    const sag = Math.abs(Math.sin(a * PLAZA.count * 0.5));
    bulbs.push(Math.cos(a) * (PLAZA.radius + 0.4), 2.6 - 0.35 * (1 - sag), Math.sin(a) * (PLAZA.radius + 0.4));
  }
  const string = new THREE.BufferGeometry();
  string.setAttribute("position", new THREE.Float32BufferAttribute(bulbs, 3));
  plaza.add(new THREE.Points(string, new THREE.PointsMaterial({ map: glow, color: palette.gold, size: 0.35, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));

  for (const [theta, phi] of LONE) {
    const g = site(theta, phi);
    lamp(g, [1.3, 0, 0.9], 1.8);
    boulder(g, 0.5, [-1.2, 0.1, -0.4], theta + phi);
  }

  const relic = site(112, 276, -0.4, 0.5);
  block(relic, [0.86, 2.27, 0.97], [0, 0.5, 0], dark, false);
  relic.children.at(-1)!.rotation.set(1.2, 0, 0.3);
  const jug = site(70, 205, -0.6);
  const body = new THREE.Mesh(lowPoly(new THREE.SphereGeometry(1.3, 9, 7), 0.12, 77), new THREE.MeshLambertMaterial({ color: "#6fe9ff", transparent: true, opacity: 0.55, flatShading: true }));
  body.position.y = 1;
  jug.add(body);
  physics.add({ shape: sphere(1.25), kind: "static", position: jug.localToWorld(new THREE.Vector3(0, 1, 0)), friction: 0.6 });

  return group;
}

const tint = (hex: string, k = 1): RGB => {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
};

function lampPost(height: number) {
  const navy = tint("#232a5c");
  const brass = tint(palette["gold-deep"]);
  const top = height + 0.08;
  return assemble([
    part(lathe([[0, 0], [0.17, 0], [0.12, 0.09], [0.07, 0.16], [0, 0.16]], 6), navy),
    part(rod(0.045, height - 0.12, 6, 0, 0.032), navy, { at: [0, 0.1 + (height - 0.12) / 2, 0] }),
    part(rod(0.055, 0.05, 6, 0), brass, { at: [0, height * 0.42, 0] }),
    part(lathe([[0, height - 0.06], [0.09, height - 0.06], [0.11, height - 0.02], [0.03, height], [0, height]], 6), navy),
    ...[0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2;
      return part(strut(new THREE.Vector3(Math.cos(a) * 0.11, height - 0.03, Math.sin(a) * 0.11), new THREE.Vector3(Math.cos(a) * 0.1, top + 0.15, Math.sin(a) * 0.1), 0.012, 3), navy);
    }),
    part(lathe([[0, top + 0.14], [0.16, top + 0.14], [0.04, top + 0.25], [0.02, top + 0.3], [0, top + 0.3]], 6), navy),
  ]);
}
