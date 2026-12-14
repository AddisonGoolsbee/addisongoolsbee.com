import * as THREE from "three";
import { TriMesh } from "../../engine/physics3d";
import { CARD_DIR, CARD_DISTANCE, DUST, FAR_SEAM, HATCH, HENGE, PAD, POD_SITE, RADIUS, ROPE_FEET, SPAWN, SPAWN_HEADING, DIP, ropeFoot, surfaceRadius } from "./terrain";
import { addScaled, angleBetween, anyPerpendicular, headingTowards, mulberry32, normalize, rotateAround, scale, surfacePoint, type V3 } from "./vec";
import { growGround } from "./scene/ground";
import { buildSky } from "./scene/sky";
import type { CardShape } from "./scene/card";
import { buildPod, buildPodCrater } from "./scene/pod";
import { buildShoal } from "./scene/shoal";
import { buildLoft, buildRope, buildRopeFoot } from "./scene/loft";
import { buildStage } from "./finds/stage";
import { buildBeam, buildFlag, buildHatch, buildMoonlet, buildPad, plant, plaqueTexture, rockGeometry, withHull } from "./scene/props";
import { createDust, createPrints } from "./scene/effects";
import { faceted, jitter, mix, radialTexture, shade, toon } from "./scene/look";
import { MOONLET, MOONLET_SIDE } from "./moonlet";

export const SLAB = { width: 0.9, height: 0.3, lift: 0.18 };
export const HOME = { radius: 1.1, wait: 1.4 };

export interface Boulder {
  mesh: THREE.Mesh;
}

export interface Tower {
  base: THREE.Vector3;
  up: THREE.Vector3;
  quaternion: THREE.Quaternion;
  count: number;
  note: number;
  slab: THREE.Mesh;
  glow: THREE.ShaderMaterial & { uniforms: { uGlow: { value: number } } };
}

export interface Rock {
  mesh: THREE.Mesh;
  radius: number;
}

const rockTone = mix("moon", "paper-dim", 0.45);

function scatter(random: () => number, around: V3, minArc: number, maxArc: number) {
  const heading = rotateAround(anyPerpendicular(around), normalize(around), random() * Math.PI * 2);
  return surfacePoint(around, heading, (minArc + random() * (maxArc - minArc)) / RADIUS);
}

const clearOfSites = (dir: V3, margin: number) =>
  angleBetween(dir, HATCH) * RADIUS > 4.5 + margin && angleBetween(dir, PAD) * RADIUS > 2.6 + margin && angleBetween(dir, HENGE) * RADIUS > 7 + margin && angleBetween(dir, DUST) * RADIUS > 3.5 + margin && angleBetween(dir, POD_SITE) * RADIUS > 4 + margin && ROPE_FEET.every((f) => angleBetween(dir, f) * RADIUS > 3 + margin) && angleBetween(dir, FAR_SEAM) * RADIUS > 3 + margin;

export function* buildWorld(reducedMotion: boolean, shape: CardShape) {
  const scene = new THREE.Scene();
  const random = mulberry32(0xa11);

  const ground = yield* growGround();
  scene.add(ground);
  yield;
  const surface = TriMesh.fromGeometry(ground.geometry, undefined, { cell: 2.5, friction: 0.9, restitution: 0.15 });
  yield;
  const sky = buildSky(reducedMotion, shape);
  scene.add(sky.far, sky.card);
  yield;

  const hatch = buildHatch();
  scene.add(hatch.group);
  yield;
  const pod = buildPod();
  const podCrater = buildPodCrater();
  plant(podCrater, POD_SITE);
  scene.add(pod.group, podCrater);
  yield;
  const shoal = buildShoal();
  scene.add(shoal.group);
  yield;

  const loft = buildLoft(shape);
  sky.card.add(loft.group);
  const stage = buildStage(loft.at, shape);
  loft.group.add(stage.group);
  loft.solids.push(...stage.solids);
  const footDir = ropeFoot(shape);
  const foot = buildRopeFoot();
  plant(foot.group, footDir, headingTowards(footDir, SPAWN));
  const rope = buildRope();
  scene.add(foot.group, rope.rope);

  const padAt = new THREE.Vector3(...scale(normalize(PAD), surfaceRadius(normalize(PAD))));
  const pad = buildPad(new THREE.Vector3(...scale(CARD_DIR, CARD_DISTANCE)).sub(padAt).multiplyScalar(0.92));
  plant(pad.group, PAD, headingTowards(PAD, SPAWN));
  pad.point(pad.group.quaternion);
  scene.add(pad.group);

  const flag = buildFlag();
  scene.add(flag.planted.group);

  const moonlet = buildMoonlet();
  scene.add(moonlet);
  yield;

  const rocks: Rock[] = [];
  const rockSpots: V3[] = [
    surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, -0.35), 4 / RADIUS),
    surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, 0.5), 5.5 / RADIUS),
    surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, 0.05), 8 / RADIUS),
    surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, 1.6), 3.5 / RADIUS),
    surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, -2.4), 6 / RADIUS),
  ];
  while (rockSpots.length < 22) {
    const dir = rockSpots.length < 12 ? scatter(random, SPAWN, 6, 26) : scatter(random, [random() - 0.5, random() - 0.5, random() - 0.5], 0, 1);
    if (clearOfSites(dir, 0.5)) rockSpots.push(dir);
  }
  rockSpots.forEach((dir, i) => {
    const radius = 0.22 + random() * 0.26;
    const geometry = rockGeometry(1000 + i, radius, i % 3 === 0 ? 1 : 0, rockTone, 0.4);
    const mesh = withHull(new THREE.Mesh(geometry, toon({ vertexColors: true })), 0.12);
    mesh.position.set(...scale(normalize(dir), surfaceRadius(normalize(dir)) + radius * 0.8));
    mesh.quaternion.set(random() - 0.5, random() - 0.5, random() - 0.5, 1).normalize();
    rocks.push({ mesh, radius });
    scene.add(mesh);
  });
  yield;

  const boulders: Boulder[] = [];
  const boulderSpots: [V3, number][] = [
    [surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, -0.75), 11 / RADIUS), 1.6],
    [surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, 0.9), 13 / RADIUS), 2.1],
    [surfacePoint(DIP, MOONLET_SIDE, MOONLET.step / RADIUS), 1.3],
  ];
  while (boulderSpots.length < 13) {
    const dir = scatter(random, [random() - 0.5, random() - 0.5, random() - 0.5], 0, 1);
    if (clearOfSites(dir, 2) && angleBetween(dir, SPAWN) * RADIUS > 7) boulderSpots.push([dir, 1 + random() * 1.3]);
  }
  boulderSpots.forEach(([d, radius], i) => {
    const dir = normalize(d);
    const center = scale(dir, surfaceRadius(dir) + radius * 0.3);
    const mesh = withHull(new THREE.Mesh(rockGeometry(2000 + i, radius, 1, shade(rockTone, 1.02), 0.22), toon({ vertexColors: true })), 0.05);
    mesh.position.set(...center);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir));
    mesh.rotateY(random() * 6);
    scene.add(mesh);
    boulders.push({ mesh });
  });
  yield;

  const slabGeometry = faceted(new THREE.BoxGeometry(SLAB.width, SLAB.height, SLAB.width).toNonIndexed(), (c, f) => shade(mix("crystal", "starlight", 0.55), jitter(f)));
  const towers: Tower[] = [];
  const heights = [1, 2, 3, 2, 1, 3, 2];
  const hengeUp = normalize(HENGE);
  const hengeFwd = anyPerpendicular(hengeUp);
  heights.forEach((count, i) => {
    const a = (i / heights.length) * Math.PI * 2;
    const dir = surfacePoint(HENGE, rotateAround(hengeFwd, hengeUp, a), 4.4 / RADIUS);
    const glow = toon({ vertexColors: true, glow: 0.25 }) as Tower["glow"];
    const slab = new THREE.Mesh(slabGeometry, glow);
    plant(slab, dir, headingTowards(dir, HENGE), SLAB.lift - SLAB.height / 2);
    scene.add(slab);
    const up = new THREE.Vector3(...normalize(dir));
    const base = slab.position.clone().addScaledVector(up, SLAB.height / 2);
    towers.push({ base, up, quaternion: slab.quaternion.clone(), count, note: i, slab, glow });
  });

  const plaque = plaqueTexture();
  const sign = new THREE.Group();
  plant(sign, HENGE, scale(SPAWN_HEADING, -1));
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.22, 6), toon({ color: "dusk" }));
  post.position.y = 0.61;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), toon({ map: plaque.texture, glow: 0.35 }));
  board.position.set(0, 1.02, 0.09);
  board.rotation.x = -0.15;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), toon({ color: "dusk" }));
  back.position.set(0, 1.02, 0.085);
  back.rotation.set(-0.15, Math.PI, 0);
  sign.add(post, board, back);
  scene.add(sign);
  const signBase = scale(hengeUp, surfaceRadius(hengeUp));

  const beacon = buildBeam(70, "#7fe6dc");
  beacon.scale.set(0.8, 1, 0.8);
  const beaconGroup = new THREE.Group();
  plant(beaconGroup, HENGE, undefined, 1.45);
  beaconGroup.add(beacon);
  scene.add(beaconGroup);

  const moundUp = normalize(DUST);
  const mound = withHull(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.35, 0).scale(1, 0.35, 1),
      toon({ color: shade(mix("moon", "moonlit", 0.1), 1.15) }),
    ),
    0.08,
  );
  const moundGroup = new THREE.Group();
  plant(moundGroup, DUST, headingTowards(DUST, SPAWN), -0.05);
  moundGroup.add(mound);
  const sparkleMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color("#c9ccd4") });
  const sparkleShape = new THREE.OctahedronGeometry(0.03, 0);
  const sparkles = Array.from({ length: 6 }, (_, i) => {
    const s = new THREE.Mesh(sparkleShape, sparkleMaterial);
    const a = (i / 6) * Math.PI * 2 + random();
    const r = 0.08 + random() * 0.22;
    s.position.set(Math.cos(a) * r, 0.13 * (1 - r / 0.35) + 0.02, Math.sin(a) * r);
    moundGroup.add(s);
    return s;
  });
  scene.add(moundGroup);
  const moundBase = scale(moundUp, surfaceRadius(moundUp));


  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture([[0, "rgba(255,255,255,1)"], [0.2, "rgba(255,244,214,0.7)"], [1, "rgba(255,244,214,0)"]]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glint.scale.setScalar(0.5);
  scene.add(glint);

  const homeRing = toon({ color: "starlight", glow: 0.3 }) as Tower["glow"];
  const home = new THREE.Group();
  plant(home, SPAWN, SPAWN_HEADING, 0.04);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(HOME.radius, 0.06, 4, 28), homeRing);
  hoop.rotation.x = Math.PI / 2;
  const homeBeam = buildBeam(18, "#fff0d4");
  homeBeam.scale.set(HOME.radius * 0.85, 1, HOME.radius * 0.85);
  home.add(hoop, homeBeam);
  scene.add(home);

  const dust = createDust(reducedMotion ? 160 : 420);
  scene.add(dust.points);
  const tones = ground.geometry.getAttribute("color") as THREE.BufferAttribute;
  const prints = createPrints(700, 1, surface, tones);
  const trail = createPrints(90, 0.7, surface, tones);
  scene.add(prints.mesh, trail.mesh);
  layTrail(trail.add);

  return { scene, surface, trail, glint, home: { group: home, ring: homeRing, beam: homeBeam.material as THREE.ShaderMaterial }, sky, hatch, pod, podCrater, shoal, loft, stage, foot, footDir, rope, pad, flag, moonlet, rocks, boulders, towers, dust, mound, moundBase, sparkles, prints, plaque, ground, signBase, beacon: beacon.material as THREE.ShaderMaterial };
}

function layTrail(add: (pos: V3, fwd: V3) => boolean) {
  const start = surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, 0.3), 3 / RADIUS);
  const end = surfacePoint(HATCH, headingTowards(HATCH, SPAWN), 2.4 / RADIUS);
  const total = angleBetween(start, end) * RADIUS;
  const steps = Math.floor(total / 0.85);
  let prev = start;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const base = normalize(addScaled(scale(start, 1 - t), end, t));
    const heading = headingTowards(base, end);
    const side = rotateAround(heading, base, Math.PI / 2);
    const sway = Math.sin(t * Math.PI * 3) * 1.4 * Math.sin(t * Math.PI);
    const foot = i % 2 === 0 ? 0.16 : -0.16;
    const at = surfacePoint(base, side, (sway + foot) / RADIUS);
    const fwd = i === 0 ? heading : headingTowards(prev, at);
    add(scale(at, RADIUS), fwd);
    prev = at;
  }
}

export type MoonView = ReturnType<typeof buildWorld> extends Generator<unknown, infer V> ? V : never;

export function disposeScene(scene: THREE.Scene) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geometries.add(m.geometry);
    const mat = m.material;
    if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => materials.add(x));
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
  const textures = new Set<THREE.Texture>();
  materials.forEach((mat) => {
    for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value);
    const uniforms = (mat as THREE.ShaderMaterial).uniforms;
    if (uniforms) for (const u of Object.values(uniforms)) if (u.value instanceof THREE.Texture) textures.add(u.value);
    mat.dispose();
  });
  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
}
