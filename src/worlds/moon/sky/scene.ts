import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import { color, faceted, hash, paint, rock, toon, withOutline } from "../../../engine/style";
import { CUBE, FINDS, GROVE, HOLE_AXIS, HOOP, INKWELL, LOCKET, ROUTES, SPRIG, STREAM, TREE, type Spot, type Where } from "./layout";
import { CROWN, GROVE_POSE, TREE_POSE, TRUNK, ringGeometry, ringMatrix, shellGeometry, shellMatrix } from "./shapes";

const Y = new Vector3(0, 1, 0);

const PAD_TINT: Record<Where, string> = { moon: "moon", space: "moon", sprig: "seafoam", locket: "portal", hoop: "berry", cube: "cream", inkwell: "dusk" };

const LAMP_VERT = `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  #ifdef USE_COLOR
  vColor = color;
  #else
  vColor = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const LAMP_FRAG = `
uniform vec3 uTint;
uniform vec3 uLamp;
uniform float uOn;
uniform float uBase;
uniform float uGlow;
uniform float uRim;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vec3 l = uLamp - vWorld;
  float d = length(l);
  float facing = max(dot(normalize(vNormal), l / max(d, 1e-3)), 0.0);
  float reach = 1.0 - smoothstep(1.2, 7.5, d);
  float light = uBase + uOn * reach * (0.3 + 0.7 * facing);
  light = floor(light * 5.0 + 0.5) / 5.0;
  float rim = pow(1.0 - abs(dot(normalize(vNormal), l / max(d, 1e-3))), 4.0) * uRim;
  gl_FragColor = vec4(uTint * vColor * light + uTint * uGlow + vec3(0.42, 0.3, 0.75) * rim, 1.0);
  #include <colorspace_fragment>
}`;

export type LampMaterial = ShaderMaterial & { uniforms: { uLamp: { value: Vector3 }; uOn: { value: number }; uBase: { value: number } } };

export function lampMaterial(tint: string, o: { vertexColors?: boolean; glow?: number; base?: number; rim?: number } = {}) {
  return new ShaderMaterial({
    uniforms: {
      uTint: { value: color(tint) },
      uLamp: { value: new Vector3() },
      uOn: { value: 0 },
      uBase: { value: o.base ?? 0.05 },
      uGlow: { value: o.glow ?? 0 },
      uRim: { value: o.rim ?? 0 },
    },
    vertexShader: LAMP_VERT,
    fragmentShader: LAMP_FRAG,
    vertexColors: !!o.vertexColors,
  }) as LampMaterial;
}

const lit = () => toon("#ffffff", { vertexColors: true });

const shaded = (geometry: BufferGeometry, tint: string, jitter = 0.06, outline = true) => {
  const mesh = new Mesh(paint(faceted(geometry), tint, jitter), lit());
  return outline ? withOutline(mesh) : mesh;
};

const place = (obj: Object3D, spot: Pick<Spot, "at" | "up">, lift = 0, spin = 0) => {
  obj.position.copy(spot.at).addScaledVector(spot.up, lift);
  obj.quaternion.setFromUnitVectors(Y, spot.up.clone().normalize()).multiply(new Quaternion().setFromAxisAngle(Y, spin));
  return obj;
};

function planetMesh(center: Vector3, radius: number, tint: string, floor: string, seed: number) {
  const g = rock(radius, seed, 2, 0.045, 1);
  paint(g, tint, 0.07, (c) => (Math.sin(c.x * 1.9 + seed) * Math.cos(c.z * 1.4 - seed) > 0.5 ? color(floor) : null));
  const mesh = withOutline(new Mesh(g, lit()));
  mesh.position.copy(center);
  return mesh;
}

export function tree(scale = 1) {
  const g = new Group();
  const trunk = shaded(new CylinderGeometry(0.1 * scale, 0.16 * scale, TRUNK * scale, 6).translate(0, (TRUNK * scale) / 2, 0), "#b07a45", 0.08);
  const crown = new Group();
  CROWN.forEach(([r, x, y, z], i) => {
    const m = shaded(new IcosahedronGeometry(r * scale, 0), i === 1 ? "go" : "lagoon", 0.1);
    m.position.set(x * scale, y * scale, z * scale);
    crown.add(m);
  });
  g.add(trunk, crown);
  return { group: g, crown };
}

function pear() {
  const g = new Group();
  const body = shaded(new IcosahedronGeometry(0.16, 1).scale(1, 1.25, 1), "#c9d96b", 0.08);
  body.position.y = 0.17;
  const stem = shaded(new CylinderGeometry(0.015, 0.02, 0.12, 4), "#7a5a2e", 0, false);
  stem.position.y = 0.42;
  g.add(body, stem);
  return g;
}

function bottle() {
  const g = new Group();
  const glass = new Mesh(faceted(new CylinderGeometry(0.13, 0.16, 0.34, 7)), toon("crystal", { transparent: true }));
  (glass.material as Material).opacity = 0.8;
  glass.position.y = 0.17;
  const neck = shaded(new CylinderGeometry(0.06, 0.08, 0.1, 7), "crystal", 0.02, false);
  neck.position.y = 0.39;
  const cork = shaded(new CylinderGeometry(0.065, 0.06, 0.07, 6), "#b07a45", 0.05, false);
  cork.position.y = 0.47;
  const glow = new Mesh(new IcosahedronGeometry(0.07, 0), new MeshBasicMaterial({ color: color("starlight") }));
  glow.position.y = 0.17;
  g.add(withOutline(glass), neck, cork, glow);
  return { group: g, glow };
}

function grit() {
  const g = new Group();
  for (let i = 0; i < 7; i++) {
    const m = shaded(new OctahedronGeometry(0.05 + hash(i, 2, 3) * 0.05, 0), i % 3 ? "paper-dim" : "gold", 0.1, false);
    const a = i * 2.4;
    const r = 0.06 + hash(i, 5, 1) * 0.16;
    m.position.set(Math.cos(a) * r, 0.04 + hash(i, 1, 7) * 0.05, Math.sin(a) * r);
    m.rotation.set(i, i * 0.7, 0);
    g.add(m);
  }
  return g;
}

function squareRoot() {
  const g = new Group();
  const bits: [number, number, number, number, number, number][] = [
    [0.12, 0.34, 0.12, 0, 0.17, 0],
    [0.3, 0.1, 0.1, 0.14, 0.32, 0],
    [0.09, 0.22, 0.09, 0.26, 0.45, 0],
    [0.08, 0.08, 0.24, 0, 0.05, 0.12],
  ];
  for (const [w, h, d, x, y, z] of bits) {
    const m = shaded(new BoxGeometry(w, h, d), "#b07a45", 0.12);
    m.position.set(x, y, z);
    g.add(m);
  }
  const leaf = shaded(new OctahedronGeometry(0.09, 0).scale(1.4, 0.4, 0.8), "go", 0.05, false);
  leaf.position.set(0.3, 0.6, 0);
  g.add(leaf);
  return g;
}

function nightShard() {
  const m = new Mesh(faceted(new ConeGeometry(0.16, 0.55, 4).translate(0, 0.27, 0)), lampMaterial("portal", { glow: 0.04, base: 0.02 }));
  m.rotation.z = 0.25;
  const g = new Group();
  g.add(m);
  return { group: g, material: m.material as LampMaterial };
}

function padMesh(spot: Spot, tint: string, size = 1) {
  const g = new Group();
  const base = withOutline(new Mesh(faceted(new CylinderGeometry(0.62 * size, 0.72 * size, 0.14, 8)), toon("night")));
  base.position.y = 0.02;
  const ring = new Mesh(new RingGeometry(0.36 * size, 0.54 * size, 8), new MeshBasicMaterial({ color: color(tint), transparent: true, opacity: 0.92, side: DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  const glow = new Mesh(new CircleGeometry(0.36 * size, 8), new MeshBasicMaterial({ color: color(tint), transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.095;
  g.add(base, ring, glow);
  place(g, spot, -0.04);
  return { group: g, ring };
}

function motes() {
  const n = 46;
  const pts = new Float32Array(n * 3);
  const seeds: [number, number, number][] = [];
  for (let i = 0; i < n; i++) seeds.push([(hash(i, 2, 5) * 2 - 1) * STREAM.half * 0.8, hash(5, i, 2), (hash(2, 5, i) * 2 - 1) * STREAM.half * 0.8]);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pts, 3));
  const points = new Points(g, new PointsMaterial({ color: color("starlight"), size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.7, depthWrite: false }));
  points.position.copy(SPRIG.center);
  points.frustumCulled = false;
  const span = STREAM.to - STREAM.from + 1;
  const update = (time: number) => {
    seeds.forEach(([x, k, z], i) => {
      const t = (k + time * 0.18) % 1;
      pts.set([x, STREAM.from - 0.5 + t * span, z], i * 3);
    });
    g.attributes.position.needsUpdate = true;
  };
  update(0);
  return { points, update };
}

export interface SkyScene {
  group: Group;
  pads: Map<string, { ring: Mesh; group: Group }>;
  sling: { spinner: Mesh; group: Group };
  finds: Map<string, Group>;
  echoGlow: Mesh;
  tree: Group;
  grove: { group: Group; crown: Group };
  lamps: LampMaterial[];
  lanterns: Group;
  inkRocks: Mesh[];
  motes: ReturnType<typeof motes>;
}

export function buildSkyScene(): SkyScene {
  const group = new Group();
  group.name = "sky";

  group.add(planetMesh(SPRIG.center, SPRIG.radius, "seafoam", "lagoon", 3.1));
  const t = tree(TREE_POSE.scale);
  group.add(place(t.group, TREE, TREE_POSE.lift, TREE_POSE.spin));
  const grove = tree(GROVE_POSE.scale);
  place(grove.group, GROVE, GROVE_POSE.lift, GROVE_POSE.spin);
  grove.group.visible = false;
  group.add(grove.group);

  const shell = withOutline(new Mesh(paint(faceted(shellGeometry()), "portal", 0.08, (c) => (c.length() < LOCKET.inner + 0.05 ? color("plum-deep") : c.y > LOCKET.radius * 0.6 ? color("plum") : null)), lit()));
  shell.applyMatrix4(shellMatrix());
  group.add(shell);
  const core = withOutline(new Mesh(paint(rock(LOCKET.core, 9.2, 1, 0.08, 1), "gold", 0.08), lit()));
  core.position.copy(LOCKET.center);
  group.add(core);
  const glints: number[] = [];
  for (let i = 0; i < 70; i++) {
    const u = hash(i, 4, 9) * 2 - 1;
    const a = hash(9, i, 4) * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
    if (d.angleTo(HOLE_AXIS) < LOCKET.hole + 0.1) continue;
    glints.push(...LOCKET.center.clone().addScaledVector(d, LOCKET.inner - 0.06).toArray());
  }
  const glintGeometry = new BufferGeometry();
  glintGeometry.setAttribute("position", new BufferAttribute(new Float32Array(glints), 3));
  group.add(new Points(glintGeometry, new PointsMaterial({ color: color("starlight"), size: 2.2, sizeAttenuation: false })));

  group.add(planetMesh(HOOP.center, HOOP.radius, "berry", "plum", 5.5));
  const ring = withOutline(
    new Mesh(
      paint(faceted(ringGeometry()), "paper-dim", 0.05, (c) => {
        const r = Math.hypot(c.x, c.z);
        return c.y > HOOP.thick ? color("gold") : Math.floor(r * 1.4) % 2 ? color("moon") : null;
      }),
      lit(),
    ),
  );
  ring.applyMatrix4(ringMatrix());
  group.add(ring);

  const cube = withOutline(new Mesh(paint(faceted(new BoxGeometry(CUBE.half * 2, CUBE.half * 2, CUBE.half * 2, 3, 3, 3)), "cream", 0.09), lit()));
  cube.position.copy(CUBE.center);
  group.add(cube);

  const lamps: LampMaterial[] = [];
  const inkRocks: Mesh[] = [];
  const inkGeometry = rock(INKWELL.radius, 7.7, 2, 0.04, 1);
  paint(inkGeometry, "dusk", 0.12, (c) => (Math.sin(c.x * 2.1) * Math.sin(c.z * 1.7 + 1) > 0.6 ? color("muted") : null));
  const ink = new Mesh(inkGeometry, lampMaterial("#ffffff", { vertexColors: true, rim: 0.55 }));
  ink.position.copy(INKWELL.center);
  lamps.push(ink.material as LampMaterial);
  group.add(ink);
  for (let i = 0; i < 9; i++) {
    const u = hash(i, 8, 1) * 2 - 1;
    const a = hash(1, i, 8) * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
    const m = new Mesh(rock(0.25 + hash(i, 3, 3) * 0.3, i + 2.2, 0, 0.3, 0.7), lampMaterial(i % 3 ? "muted" : "crystal", { glow: i % 3 ? 0 : 0.05 }));
    lamps.push(m.material as LampMaterial);
    group.add(place(m, { at: INKWELL.center.clone().addScaledVector(dir, INKWELL.radius), up: dir }, 0.25, i));
    inkRocks.push(m);
  }
  const lanterns = new Group();
  for (let i = 0; i < 8; i++) {
    const m = new Mesh(new OctahedronGeometry(0.16, 0), new MeshBasicMaterial({ color: color(i % 2 ? "gold" : "portal") }));
    const a = (i / 8) * Math.PI * 2;
    m.position.set(Math.cos(a) * (INKWELL.radius + 2.2), Math.sin(a * 2) * 0.8, Math.sin(a) * (INKWELL.radius + 2.2));
    lanterns.add(m);
  }
  lanterns.position.copy(INKWELL.center);
  lanterns.visible = false;
  group.add(lanterns);

  const finds = new Map<string, Group>();
  let echoGlow: Mesh | null = null;
  for (const f of FINDS) {
    let obj: Group;
    if (f.item === "sky-pear") obj = pear();
    else if (f.item === "sky-echo") {
      const b = bottle();
      echoGlow = b.glow;
      obj = b.group;
    } else if (f.item === "sky-grit") obj = grit();
    else if (f.item === "sky-root") obj = squareRoot();
    else {
      const n = nightShard();
      lamps.push(n.material);
      obj = n.group;
    }
    obj.name = f.item;
    group.add(place(obj, f.spot, 0.03, 0.8));
    finds.set(f.item, obj);
  }

  const pads = new Map<string, { ring: Mesh; group: Group }>();
  let sling: { spinner: Mesh; group: Group } | null = null;
  for (const r of ROUTES) {
    const tint = PAD_TINT[r.to];
    if (r.id === "sling") {
      const p = padMesh(r.pad, tint, 1.7);
      const spinner = withOutline(new Mesh(faceted(new TorusGeometry(0.75, 0.09, 4, 10)), toon("gold")));
      spinner.position.y = 1.2;
      spinner.rotation.x = Math.PI / 2;
      p.group.add(spinner);
      group.add(p.group);
      sling = { spinner, group: p.group };
      pads.set(r.id, p);
    } else {
      const p = padMesh(r.pad, tint);
      group.add(p.group);
      pads.set(r.id, p);
    }
  }

  const stream = motes();
  group.add(stream.points);

  return { group, pads, sling: sling!, finds, echoGlow: echoGlow!, tree: t.group, grove, lamps, lanterns, inkRocks, motes: stream };
}
