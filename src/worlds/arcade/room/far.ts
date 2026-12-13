import * as THREE from "three";
import { box, convex, sphere, type World } from "../../../engine/physics3d";
import { palette } from "../../../palette";
import { PLAZA, SITES, TRAIL, onPlanet, planetFrame } from "./layout";
import { lowPoly } from "./props";
import { signTexture } from "./textures";

type V3 = [number, number, number];

export function buildFarSide(physics: World, glow: THREE.Texture) {
  const group = new THREE.Group();
  const rock = new THREE.MeshLambertMaterial({ color: new THREE.Color(palette.berry).multiplyScalar(0.55), flatShading: true });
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
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(...at);
    g.add(mesh);
    if (solid) physics.add({ shape: box(...size), kind: "static", position: g.localToWorld(new THREE.Vector3(...at)), quaternion: g.quaternion.clone(), friction: 0.8 });
    return mesh;
  };
  const boulder = (g: THREE.Group, size: number, at: V3, seed: number) => {
    const mesh = new THREE.Mesh(lowPoly(new THREE.IcosahedronGeometry(size, 0), size * 0.3, seed), rock);
    mesh.position.set(...at);
    g.add(mesh);
    physics.add({ shape: sphere(size * 0.85), kind: "static", position: g.localToWorld(new THREE.Vector3(...at)), friction: 0.8 });
  };
  const lamp = (g: THREE.Group, at: V3, height = 2.2) => {
    block(g, [0.08, height, 0.08], [at[0], height / 2, at[2]], dark);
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
  lamp(arch, [1.9, 0, 1.4], 1.6);

  const burrow = site(SITES.burrow.theta, SITES.burrow.phi, 0, 0.2);
  const W = 3.2;
  const H = 2.7;
  block(burrow, [W, H, 0.3], [0, H / 2, -1.6], rock);
  for (const x of [-1, 1]) block(burrow, [0.3, H, W], [(x * W) / 2, H / 2, 0], rock);
  for (const x of [-1, 1]) block(burrow, [(W - 1.2) / 2, H, 0.3], [x * ((W - 1.2) / 4 + 0.6), H / 2, 1.6], rock);
  block(burrow, [1.2, H - 2.1, 0.3], [0, 2.1 + (H - 2.1) / 2, 1.6], rock);
  block(burrow, [W + 0.4, 0.3, W + 0.4], [0, H + 0.15, 0], rock);
  boulder(burrow, 0.9, [1.4, H + 0.2, -0.6], 51);
  boulder(burrow, 0.7, [-1.2, H + 0.1, 0.9], 52);

  const pillar = site(SITES.pillar.theta, SITES.pillar.phi, 0, -0.6);
  const h = SITES.pillar.height;
  block(pillar, [1.6, h, 1.6], [0, h / 2, 0], stone);
  block(pillar, [1.7, 0.08, 1.7], [0, h - 0.02, 0], trim, false);
  [0.8, 1.6, 2.4].forEach((top, k) => {
    const a = 2.2 + k * 1.25;
    block(pillar, [0.9, top, 0.9], [Math.sin(a) * 1.5, top / 2, Math.cos(a) * 1.5], rock);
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

  for (const [theta, phi] of [[62, 250], [94, 318], [122, 22], [152, 222], [84, 196], [38, 292]]) {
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
