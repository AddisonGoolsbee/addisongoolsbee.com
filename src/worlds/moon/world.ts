import * as THREE from "three";
import { CARD_DIR, CARD_DISTANCE, DUST, FAR_SEAM, HATCH, HENGE, PAD, POD_SITE, RADIUS, ROPE_FOOT, SLING, SPAWN, SPAWN_HEADING, DIP, surfaceRadius } from "./terrain";
import { addScaled, angleBetween, anyPerpendicular, headingTowards, mulberry32, normalize, rotateAround, scale, surfacePoint, type V3 } from "./vec";
import { buildGround } from "./scene/ground";
import { buildSky } from "./scene/sky";
import type { CardShape } from "./scene/card";
import { buildPod, buildPodCrater, buildStation } from "./scene/pod";
import { buildBeam, buildFlag, buildHatch, buildMoonlet, buildPad, frame, plant, plaqueTexture, rockGeometry, withHull } from "./scene/props";
import { createDust, createPrints } from "./scene/effects";
import { faceted, jitter, mix, radialTexture, shade, toon } from "./scene/look";

export const SLAB = { width: 0.9, height: 0.3, lift: 0.18 };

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
  angleBetween(dir, HATCH) * RADIUS > 4.5 + margin && angleBetween(dir, PAD) * RADIUS > 2.6 + margin && angleBetween(dir, HENGE) * RADIUS > 7 + margin && angleBetween(dir, DUST) * RADIUS > 3.5 + margin && angleBetween(dir, SLING) * RADIUS > 3 + margin && angleBetween(dir, POD_SITE) * RADIUS > 4 + margin && angleBetween(dir, ROPE_FOOT) * RADIUS > 3 + margin && angleBetween(dir, FAR_SEAM) * RADIUS > 3 + margin;

export function buildWorld(reducedMotion: boolean, shape: CardShape) {
  const scene = new THREE.Scene();
  const random = mulberry32(0xa11);

  const ground = buildGround();
  scene.add(ground);
  const sky = buildSky(reducedMotion, shape);
  scene.add(sky.far, sky.card);

  const hatch = buildHatch();
  scene.add(hatch.group);
  const pod = buildPod();
  const podCrater = buildPodCrater();
  plant(podCrater, POD_SITE);
  scene.add(pod.group, podCrater);
  const station = buildStation();
  station.group.position.set(...scale(normalize(POD_SITE), RADIUS + 150));
  station.group.quaternion.copy(frame(normalize(POD_SITE), headingTowards(POD_SITE, SPAWN)));
  scene.add(station.group);

  const padAt = new THREE.Vector3(...scale(normalize(PAD), surfaceRadius(normalize(PAD))));
  const pad = buildPad(new THREE.Vector3(...scale(CARD_DIR, CARD_DISTANCE)).sub(padAt).multiplyScalar(0.92));
  plant(pad.group, PAD, headingTowards(PAD, SPAWN));
  pad.point(pad.group.quaternion);
  scene.add(pad.group);

  const flag = buildFlag();
  scene.add(flag.planted.group);

  const moonlet = buildMoonlet();
  scene.add(moonlet);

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

  const boulders: Boulder[] = [];
  const boulderSpots: [V3, number][] = [
    [surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, -0.75), 11 / RADIUS), 1.6],
    [surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, 0.9), 13 / RADIUS), 2.1],
    [surfacePoint(DIP, anyPerpendicular(DIP), 3.2 / RADIUS), 1.3],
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

  const slabGeometry = faceted(new THREE.BoxGeometry(SLAB.width, SLAB.height, SLAB.width).toNonIndexed(), (c, f) => shade(mix("crystal", "starlight", 0.55), jitter(f)));
  const towers: Tower[] = [];
  const heights = [1, 2, 3, 2, 1, 3, 2];
  const hengeUp = normalize(HENGE);
  const hengeFwd = anyPerpendicular(hengeUp);
  heights.forEach((count, i) => {
    const a = (i / heights.length) * Math.PI * 2;
    const dir = surfacePoint(HENGE, rotateAround(hengeFwd, hengeUp, a), 4.4 / RADIUS);
    const glow = toon({ vertexColors: true, glow: 0.25, opacity: 0.82 }) as Tower["glow"];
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
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6), toon({ color: "dusk" }));
  post.position.y = 0.45;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), toon({ map: plaque.texture, glow: 0.35 }));
  board.position.y = 1.05;
  board.rotation.x = -0.35;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), toon({ color: "dusk" }));
  back.position.y = 1.05;
  back.rotation.set(-0.35, Math.PI, 0);
  sign.add(post, board, back);
  scene.add(sign);
  const signBase = scale(hengeUp, surfaceRadius(hengeUp));

  const beacon = buildBeam(70, "#7fe6dc");
  beacon.scale.set(0.8, 1, 0.8);
  const beaconGroup = new THREE.Group();
  plant(beaconGroup, HENGE);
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

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 16),
    new THREE.MeshBasicMaterial({
      map: radialTexture([
        [0, "rgba(5,7,15,0.55)"],
        [0.6, "rgba(5,7,15,0.3)"],
        [1, "rgba(5,7,15,0)"],
      ]),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  const shadowGroup = new THREE.Group();
  shadowGroup.add(shadow);
  scene.add(shadowGroup);

  const dust = createDust(reducedMotion ? 160 : 420);
  scene.add(dust.points);
  const prints = createPrints(700, 0.8);
  const trail = createPrints(90, 0.86);
  scene.add(prints.mesh, trail.mesh);
  layTrail(trail.add);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 2400);
  scene.add(camera);
  camera.add(flag.held.group);

  return { scene, camera, sky, hatch, pod, podCrater, station, pad, flag, moonlet, rocks, boulders, towers, dust, mound, moundBase, sparkles, prints, plaque, ground, signBase, beacon: beacon.material as THREE.ShaderMaterial, shadow: shadowGroup };
}

function layTrail(add: (pos: V3, fwd: V3) => void) {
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
