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
import { buildBeam, buildFlag, buildHatch, buildMoonlet, buildPad, buildPlaque, plant, plaqueTexture, plinth, rockGeometry, withHull } from "./scene/props";
import { createDust, createFurrow, createPrints, createShade } from "./scene/effects";
import { mix, shade, sparkTexture, toon } from "./scene/look";
import { MOONLET, MOONLET_SIDE, orbitCenter } from "./moonlet";
import { BEACON } from "../lighthouse/routes";
import { buildGuide } from "./guide";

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

  const moonlet = buildMoonlet(MOONLET.radius);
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

  const slabGeometry = plinth(SLAB.width, SLAB.height);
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
  const sign = buildPlaque(plaque.texture).group;
  plant(sign, HENGE, scale(SPAWN_HEADING, -1));
  scene.add(sign);
  const signBase = scale(hengeUp, surfaceRadius(hengeUp));

  const beacon = buildBeam(70, "#7fe6dc", { near: [0.4, 2.5] });
  const wide = (BEACON.radius / 0.25) * 0.85;
  beacon.scale.set(wide, 1, wide);
  const beaconGroup = new THREE.Group();
  plant(beaconGroup, HENGE, undefined, 0.04);
  const beaconHoop = new THREE.Mesh(new THREE.TorusGeometry(BEACON.radius, 0.05, 4, 24), toon({ color: "seafoam", glow: 0.5 }));
  beaconHoop.rotation.x = Math.PI / 2;
  const sweep = buildBeam(BEACON.sweep.length, "#7fe6dc", { fall: 0.35 });
  sweep.scale.set(BEACON.sweep.wide, 1, BEACON.sweep.wide);
  const beaconSweep = new THREE.Group();
  for (const turn of [0, Math.PI]) {
    const tilt = new THREE.Group();
    tilt.rotation.set(BEACON.sweep.tilt, 0, 0);
    const spin = new THREE.Group();
    spin.rotation.y = turn;
    tilt.add(turn ? sweep.clone() : sweep);
    spin.add(tilt);
    beaconSweep.add(spin);
  }
  beaconGroup.add(beacon, beaconHoop, beaconSweep);
  scene.add(beaconGroup);
  beaconGroup.updateMatrixWorld();
  const toSpawn = new THREE.Vector3(...SPAWN).applyQuaternion(beaconGroup.quaternion.clone().invert());
  const sweepHome = Math.atan2(toSpawn.x, toSpawn.z);
  const guide = buildGuide(scene);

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

  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), color: "#ffb21f", transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
  glint.renderOrder = 5;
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
  const moonletShade = createShade(surface);
  const track = Array.from({ length: 93 }, (_, i) => orbitCenter(((i - 46) / 46) * MOONLET.width * 1.25));
  const furrow = createFurrow(surface, track, 1.3, [0.02, 0.027, 0.06]);
  furrow.material.opacity = 0.32;
  scene.add(moonletShade.mesh, furrow);

  return { scene, surface, trail, glint, moonletShade, furrow, home: { group: home, ring: homeRing, beam: homeBeam.material as THREE.ShaderMaterial }, sky, hatch, pod, podCrater, shoal, loft, stage, foot, footDir, rope, pad, flag, moonlet, rocks, boulders, towers, dust, mound, moundBase, sparkles, prints, plaque, ground, signBase, beacon: beacon.material as THREE.ShaderMaterial, beaconGroup, beaconSweep, sweep: sweep.material as THREE.ShaderMaterial, sweepHome, guide };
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
