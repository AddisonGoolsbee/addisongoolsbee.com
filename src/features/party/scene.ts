import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  EdgesGeometry,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  OctahedronGeometry,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TetrahedronGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from "three";
import { Body, World, aimPlane, box, sphere, zone } from "../../engine/physics3d";
import { faceted, paint, rock, toon } from "../../engine/style";
import { createWorldAudio } from "../../engine/audio";
import { heard } from "../jukebox/songs";
import { createSynth } from "../../engine/rig/synth";
import { palette, type PaletteName } from "../../palette";
import { band, beatAt, ding, knock, playNote, VOLUME } from "./band";
import { createRally, fireHideout, matchCombos, type ClickedBall, type HideoutEvent, type HideoutId } from "./hideouts";
import { SHAPES, compose, onPartyFeatures, partyFeatures, pickShape, type BallView, type Composed, type PartyFeature, type PartyTime, type ShapeKind } from "./slots";
import { LEAVE_SECONDS, beatPulse, bpm, stageIndex, stageStart, timeAt } from "./timeline";
import { twistsFor } from "./twists";
import type { LookParams } from "./fromLook";
import { createBanner, createFlakes, createGuests, createLogo, createSatellite, type PropContext } from "./props";

export interface PartyOptions {
  gpu: PartyGpu;
  plane: () => HTMLElement | null;
  reduced: boolean;
}

const FOV = 35;
const HALF_H = 5;
const DIST = HALF_H / Math.tan((FOV * Math.PI) / 360);
const BACK = -6;
const DPR = 1.5;
const G = 9.8;
const ODD_TINT: PaletteName = "moon";

interface Ball {
  body: Body;
  index: number;
  shape: ShapeKind;
  tint: PaletteName;
  odd: boolean;
  r: number;
  home: Vector3;
  spin: Vector3;
  flash: number;
  juggle: number;
  kicked: number;
  rally: ReturnType<typeof createRally>;
}

const OUTLINE_VERT = `
#include <common>
#include <clipping_planes_pars_vertex>
uniform float uWidth;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  vec4 world = m * vec4(position, 1.0);
  vec3 n = normalize(mat3(m) * position);
  vec4 view = viewMatrix * world;
  world.xyz += n * uWidth * max(1.0, -view.z * 0.14);
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`;

const OUTLINE_FRAG = `
#include <clipping_planes_pars_fragment>
uniform vec3 uColor;
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(uColor, 1.0);
  #include <colorspace_fragment>
}`;

function star() {
  const base = new IcosahedronGeometry(0.72, 0);
  const pos = base.getAttribute("position");
  const out: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const tip = new Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    tip.copy(a).add(b).add(c).normalize().multiplyScalar(1.12);
    out.push(...a.toArray(), ...b.toArray(), ...tip.toArray(), ...b.toArray(), ...c.toArray(), ...tip.toArray(), ...c.toArray(), ...a.toArray(), ...tip.toArray());
  }
  base.dispose();
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(out), 3));
  g.computeVertexNormals();
  return g;
}

const GEOMETRY: Record<ShapeKind, () => BufferGeometry> = {
  icosahedron: () => faceted(new IcosahedronGeometry(1, 0)),
  octahedron: () => faceted(new OctahedronGeometry(1.05, 0)),
  dodecahedron: () => faceted(new DodecahedronGeometry(1, 0)),
  tetrahedron: () => faceted(new TetrahedronGeometry(1.15, 0)),
  cube: () => faceted(new BoxGeometry(1.3, 1.3, 1.3)),
  geode: () => rock(1, 7, 1, 0.3, 0.9),
  star,
  egg: () => {
    const g = new IcosahedronGeometry(0.92, 1);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = 1 - 0.18 * y;
      p.setXYZ(i, p.getX(i) * k, y * 1.22, p.getZ(i) * k);
    }
    return faceted(g);
  },
  token: () => faceted(new TorusGeometry(0.66, 0.34, 4, 9).rotateX(Math.PI / 2)),
};

const hash = (n: number) => (((Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1) + 1) % 1;
const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export function createPartyGpu(back: HTMLCanvasElement, front: HTMLCanvasElement) {
  const renderers = [back, front].map((canvas, i) => {
    const r = new WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
    r.outputColorSpace = SRGBColorSpace;
    r.setClearColor(0x000000, 0);
    r.clippingPlanes = [new Plane(new Vector3(0, 0, i === 0 ? -1 : 1), 0)];
    return r;
  });
  const ink = new ShaderMaterial({
    uniforms: { uWidth: { value: 0.018 }, uColor: { value: new Color(palette.ink) } },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: 1,
    clipping: true,
  });
  const pinned = new Set<object>();
  return {
    renderers,
    // A ShaderMaterial's program key holds ids of its shader sources, which change once the last material using them is disposed.
    ink,
    // Programs outlive the materials of one party, so the next party and the mid-party props link nothing.
    pin() {
      for (const r of renderers)
        for (const p of r.info.programs!)
          if (!pinned.has(p)) {
            pinned.add(p);
            p.usedTimes++;
          }
    },
    park() {
      for (const r of renderers) {
        r.clear();
        r.renderLists.dispose();
        r.domElement.style.opacity = "";
      }
    },
    dispose() {
      ink.dispose();
      for (const r of renderers) {
        r.dispose();
        r.forceContextLoss();
      }
    },
  };
}

export type PartyGpu = ReturnType<typeof createPartyGpu>;

export function startParty(o: PartyOptions) {
  const reduced = o.reduced;
  const mobile = window.innerWidth < 640;
  const renderers = o.gpu.renderers;
  const canvases = renderers.map((r) => r.domElement);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
  const world = new World({ substeps: 1, iterations: 6 });
  const pull = new Vector3(0, -G, 0);
  const gravity = zone.plane(pull);
  world.zones = [gravity];
  const setPull = (v: Vector3) => aimPlane(gravity, pull.copy(v));

  const audio = createWorldAudio({ activation: true });
  const synth = createSynth(audio, VOLUME);

  let W = 1;
  let H = 1;
  let s = 1;
  let halfW = 1;
  let front = 2.6;
  let walls: Body[] = [];
  let glass: Body | null = null;

  const hemi = new HemisphereLight(new Color(0.75, 0.8, 1), new Color(palette.night), 1.6);
  const sun = new DirectionalLight(new Color(1, 0.95, 0.86), 1.8);
  sun.position.set(-6, 8, 10);
  const spots = ["berry", "crystal", "gold"].map((c) => {
    const l = new PointLight(new Color(palette[c as PaletteName]), 0, 30, 1.2);
    scene.add(l);
    return l;
  });
  const extras = Array.from({ length: 4 }, () => {
    const l = new PointLight(0xffffff, 0, 30, 1.2);
    scene.add(l);
    return l;
  });
  scene.add(hemi, sun);
  const skyColor = new Color(0.75, 0.8, 1);

  const inkMaterial = o.gpu.ink;

  const cap = reduced ? 48 : mobile ? 96 : 190;
  const groups = new Map<ShapeKind, { mesh: InstancedMesh; ink: InstancedMesh; geometry: BufferGeometry }>();
  for (const kind of SHAPES) {
    const geometry = GEOMETRY[kind]();
    const mesh = new InstancedMesh(geometry, toon("#ffffff"), cap);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    const ink = new InstancedMesh(geometry, inkMaterial, cap);
    ink.count = 0;
    ink.frustumCulled = false;
    scene.add(mesh, ink);
    groups.set(kind, { mesh, ink, geometry });
  }

  const tiles = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }), 400);
  tiles.instanceColor = new InstancedBufferAttribute(new Float32Array(400 * 3), 3);
  tiles.frustumCulled = false;
  tiles.renderOrder = -1;
  scene.add(tiles);
  let tileGrid = { cols: 0, rows: 0, size: 1 };

  const beamGeometry = new ConeGeometry(0.9, 14, 10, 1, true);
  beamGeometry.translate(0, -7, 0);
  const makeDisco = (tint: PaletteName, side: number) => {
    const group = new Group();
    const geometry = paint(faceted(new IcosahedronGeometry(1, 1)), tint, 0.4);
    const material = toon("#ffffff", { vertexColors: true });
    group.add(new Mesh(geometry, material), new Mesh(geometry, inkMaterial));
    const beams = (["berry", "crystal", "gold", "go", "portal", "seafoam"] as PaletteName[]).map((c, i) => {
      const m = new Mesh(beamGeometry, new MeshBasicMaterial({ color: palette[c], transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
      m.rotation.set(Math.PI * (0.55 + 0.25 * hash(i + side)), 0, 0);
      const pivot = new Group();
      pivot.rotation.y = (i / 6) * Math.PI * 2;
      pivot.add(m);
      group.add(pivot);
      return m;
    });
    group.visible = false;
    scene.add(group);
    return { group, geometry, material, beams, side, body: null as Body | null, r: 1 };
  };
  const discos = [makeDisco("moonlit", -1), makeDisco("moon", 1)];
  const discoX = (d: (typeof discos)[number]) => (mobile ? (twoMoons ? d.side * halfW * 0.45 : 0) : d.side * halfW * 0.42);

  const room = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ color: palette.starlight, transparent: true, opacity: 0 }));
  scene.add(room);

  let twoMoons = false;
  let lookFeatures: PartyFeature[] = [];
  let params: LookParams | null = null;
  let tempo = 1;
  let mirror = false;

  const portrait: Body[] = [];
  let portraitKey = "";
  let strips: { top: number; bottom: number; left: number; right: number }[] = [];
  let portraitRect: DOMRect | null = null;

  const balls: Ball[] = [];
  const byBody = new Map<Body, Ball>();
  let features: PartyFeature[] = [];
  let composed: Composed = compose([band]);
  let tints = new Map<PaletteName, Color>();
  let level = -1;
  let clock = 0;
  let shellAt = 0;
  let juggledAt = 0;
  let shell = true;
  let flipIndex = -1;
  let timeScale = 1;
  let lastStep = -1;
  let flash = 0;
  let shake = 0;
  let frames = 0;
  let lastImpact = 0;
  let nextIndex = 0;
  const fired: HideoutEvent[] = [];
  const once = new Set<string>();
  const history: ClickedBall[] = [];
  let juggled: Ball | null = null;
  let time: PartyTime = timeAt(0, reduced);
  let planeMatrix = "";
  let planeEl: HTMLElement | null = null;
  let leftAt = -1;
  const out = () => (leftAt < 0 ? 0 : Math.min(1, (performance.now() - leftAt) / (LEAVE_SECONDS * 1000)));

  const propCtx: PropContext = {
    scene,
    world,
    reduced,
    mobile,
    ink: inkMaterial,
    dims: () => ({ halfW, halfH: HALF_H, front, back: BACK }),
    time: () => time,
    pulse: () => beatPulse(time),
    tint: (i) => tints.get(composed.material.tints[i % composed.material.tints.length])!,
  };
  const banner = createBanner(propCtx);
  const guests = createGuests(propCtx);
  const flakes = createFlakes(propCtx);
  const satellite = createSatellite(propCtx);
  const logo = createLogo(propCtx);

  const setLook = (next: { features: PartyFeature[]; params: LookParams }) => {
    lookFeatures = next.features;
    params = next.params;
    tempo = params.tempo;
    const extras = new Set(params.extras);
    twoMoons = extras.has("two-moons");
    banner.set(params.banner.text, params.banner.styles, extras.has("disco-name"));
    guests.set(params.guests);
    flakes.set(params.floor);
    satellite.set(extras.has("satellite"));
    logo.set(extras.has("loose-logo"));
    if (mirror !== params.mirror) {
      mirror = params.mirror;
      portraitKey = "";
    }
    if (discos[1].body && !twoMoons) discoOn(false);
    recompose();
    reconcile();
  };

  const baseCount = () => (reduced ? (mobile ? 22 : 34) : mobile ? 44 : 90);
  const targetCount = () => {
    const grow = time.stage === "swarm" ? 1 + 0.8 * time.progress : stageIndex(time.stage) > 4 ? 1.8 : 1;
    const k = Math.min(1 + 0.15 * Math.max(0, time.level), 1.6);
    return Math.max(12, Math.min(cap, Math.round(baseCount() * grow * k * (1 + composed.spawn.count))));
  };
  const radius = (i: number) => (mobile ? 0.26 + 0.12 * hash(i * 3) : 0.34 + 0.18 * hash(i * 3)) * composed.spawn.size;

  const recompose = () => {
    features = [band, ...twistsFor(reduced ? 0 : level), ...lookFeatures, ...partyFeatures()];
    composed = compose(features, { reduced });
    tints = new Map();
    for (const name of [...composed.material.tints, ODD_TINT]) tints.set(name, new Color(palette[name]).offsetHSL(composed.light.hue / 360, 0, 0));
    for (const { mesh } of groups.values()) {
      (mesh.material as Material).dispose();
      const m = composed.material;
      const mat = m.gloss > 0 ? new MeshPhongMaterial({ color: 0xffffff, flatShading: true, shininess: 20 + 100 * m.gloss, specular: new Color(m.gloss * 0.6, m.gloss * 0.6, m.gloss * 0.6) }) : toon("#ffffff");
      mat.wireframe = m.wire;
      mat.transparent = m.opacity < 1;
      mat.opacity = m.opacity;
      mat.depthWrite = m.opacity >= 1;
      mesh.material = mat;
    }
    for (const b of balls) {
      b.body.restitution = (reduced ? 0.6 : 0.5) + composed.bounce;
      b.body.linearDamping = (reduced ? 0.6 : 0.05) + composed.drag;
      if (!composed.material.tints.includes(b.tint) && !b.odd) b.tint = composed.material.tints[b.index % composed.material.tints.length];
    }
    setPull(gravityFor(time));
    const washes = composed.light.washes;
    skyColor.set(0.75, 0.8, 1);
    if (washes.length) {
      skyColor.set(0, 0, 0);
      for (const w of washes) skyColor.add(new Color(palette[w]));
      skyColor.multiplyScalar(1 / washes.length).lerp(new Color(1, 1, 1), 0.25);
    }
  };

  const shellPoint = (i: number, n: number) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  };

  const addBall = (at?: Vector3, velocity?: Vector3) => {
    const index = nextIndex++;
    const odd = index === 7;
    const shape = odd ? "dodecahedron" : pickShape(composed.shapes, index);
    const tintList = composed.material.tints;
    const tint = odd ? ODD_TINT : tintList[index % tintList.length];
    const r = radius(index);
    const body = world.add({
      shape: sphere(r),
      position: at ?? new Vector3(0, 0, 0),
      velocity,
      restitution: (reduced ? 0.6 : 0.5) + composed.bounce,
      friction: 0.3,
      linearDamping: (reduced ? 0.6 : 0.05) + composed.drag,
      angularDamping: 0.02,
      mask: shell ? 0 : 0xffff,
      gravityScale: shell ? 0 : 1,
      name: "party-ball",
    });
    const spin = new Vector3(hash(index) - 0.5, 1, hash(index + 9) - 0.5).normalize().multiplyScalar((odd ? -1 : 1) * (2 + 2 * hash(index + 4)));
    body.angular.copy(spin);
    const ball: Ball = { body, index, shape, tint, odd, r, home: new Vector3(), spin, flash: 0, juggle: 0, kicked: -Infinity, rally: createRally() };
    balls.push(ball);
    byBody.set(body, ball);
    return ball;
  };

  const removeBall = (b: Ball) => {
    world.remove(b.body);
    byBody.delete(b.body);
    balls.splice(balls.indexOf(b), 1);
    if (juggled === b) juggled = null;
  };

  const layoutShell = () => {
    const n = balls.length;
    balls.forEach((b, i) => b.home.copy(shellPoint(i, n)));
  };

  const shellRadius = () => Math.min(halfW * 0.9, HALF_H * 0.92);

  const measure = () => {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    s = H / (2 * HALF_H);
    halfW = W / (2 * s);
    front = mobile ? 1.8 : 2.6;
    for (const r of renderers) {
      r.setPixelRatio(Math.min(DPR, window.devicePixelRatio));
      r.setSize(W, H, false);
    }
    for (const w of walls) world.remove(w);
    const t = 4;
    const depth = front - BACK;
    const midZ = (front + BACK) / 2;
    const wall = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
      world.add({ shape: box(sx, sy, sz), kind: "static", position: new Vector3(x, y, z), restitution: 0.6, friction: 0.2 });
    walls = [
      wall(0, -HALF_H - t / 2, midZ, halfW * 2 + 2 * t, t, depth + 2 * t),
      wall(0, HALF_H + t / 2, midZ, halfW * 2 + 2 * t, t, depth + 2 * t),
      wall(-halfW - t / 2, 0, midZ, t, HALF_H * 2 + 2 * t, depth + 2 * t),
      wall(halfW + t / 2, 0, midZ, t, HALF_H * 2 + 2 * t, depth + 2 * t),
      wall(0, 0, BACK - t / 2, halfW * 2 + 2 * t, HALF_H * 2 + 2 * t, t),
    ];
    glass = wall(0, 0, front + t / 2, halfW * 2 + 2 * t, HALF_H * 2 + 2 * t, t);
    walls.push(glass);
    room.scale.set(halfW * 2, HALF_H * 2, depth);
    room.position.set(0, 0, midZ);
    const size = mobile ? 0.9 : 1.25;
    const cols = Math.min(40, Math.ceil((halfW * 2) / size));
    const rows = Math.min(10, Math.ceil(depth / size));
    tileGrid = { cols, rows, size };
    tiles.count = cols * rows;
    const m = new Matrix4();
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++)
        tiles.setMatrixAt(c * rows + r, m.compose(new Vector3(-halfW + (c + 0.5) * (halfW * 2) / cols, -HALF_H + 0.02, BACK + (r + 0.5) * size), q, new Vector3(((halfW * 2) / cols) * 0.9, size * 0.9, 1)));
    tiles.instanceMatrix.needsUpdate = true;
    for (const b of balls) {
      const p = b.body.position;
      if (Math.abs(p.x) > halfW - b.r) b.body.teleport(new Vector3(Math.sign(p.x) * (halfW - b.r - 0.05), p.y, p.z));
    }
    portraitRect = null;
  };

  const sampleImage = (img: HTMLImageElement) => {
    const cw = 24;
    const ch = 32;
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, cw, ch);
    const data = g.getImageData(0, 0, cw, ch).data;
    const bands = 8;
    const out: typeof strips = [];
    for (let k = 0; k < bands; k++) {
      let left = cw;
      let right = -1;
      const y0 = Math.floor((k * ch) / bands);
      const y1 = Math.floor(((k + 1) * ch) / bands);
      for (let y = y0; y < y1; y++)
        for (let x = 0; x < cw; x++)
          if (data[(y * cw + x) * 4 + 3] > 140) {
            left = Math.min(left, x);
            right = Math.max(right, x);
          }
      if (right >= left) out.push(mirror ? { top: y0 / ch, bottom: y1 / ch, left: 1 - (right + 1) / cw, right: 1 - left / cw } : { top: y0 / ch, bottom: y1 / ch, left: left / cw, right: (right + 1) / cw });
    }
    return out;
  };

  const portraitPose = (strip: (typeof strips)[number], rect: DOMRect) => {
    const x0 = rect.left + strip.left * rect.width;
    const x1 = rect.left + strip.right * rect.width;
    const y0 = rect.top + strip.top * rect.height;
    const y1 = rect.top + strip.bottom * rect.height;
    return { x: ((x0 + x1) / 2 - W / 2) / s, y: (H / 2 - (y0 + y1) / 2) / s, w: Math.max(0.05, (x1 - x0) / s), h: Math.max(0.05, (y1 - y0) / s) };
  };

  const updatePortrait = () => {
    const el = o.plane();
    const img = el?.querySelector("img");
    if (!el || !img || !img.complete || !img.naturalWidth) return;
    const key = img.currentSrc;
    if (key !== portraitKey) {
      portraitKey = key;
      strips = sampleImage(img);
      for (const b of portrait) world.remove(b);
      portrait.length = 0;
      portraitRect = null;
    }
    const saved = el.style.transform;
    if (saved) el.style.transform = "none";
    const rect = img.getBoundingClientRect();
    if (saved) el.style.transform = saved;
    if (!portrait.length && strips.length) {
      for (const strip of strips) {
        const p = portraitPose(strip, rect);
        portrait.push(world.add({ shape: box(p.w, p.h, 1.2), kind: "kinematic", position: new Vector3(p.x, p.y, 0), restitution: 0.5, friction: 0.3 }));
      }
    }
    portraitRect = rect;
  };

  const drivePortrait = (h: number) => {
    if (!portraitRect) return;
    strips.forEach((strip, i) => {
      const b = portrait[i];
      if (!b) return;
      const p = portraitPose(strip, portraitRect!);
      b.drive(new Vector3(p.x, p.y, 0), b.quaternion, h);
    });
  };

  const event = (id: HideoutId, detail?: string, repeat = false) => {
    const key = detail ? `${id}:${detail}` : id;
    if (!repeat && once.has(key)) return;
    once.add(key);
    const e: HideoutEvent = { id, at: clock, stage: time.stage, level: time.level, detail };
    fired.push(e);
    fireHideout(e);
  };

  const setShell = (on: boolean) => {
    if (on === shell) return;
    shell = on;
    if (on) shellAt = clock;
    for (const b of balls) {
      b.body.mask = on ? 0 : 0xffff;
      b.body.gravityScale = on ? 0 : 1;
      b.body.wake();
    }
    if (on) layoutShell();
  };

  const release = () => {
    const w = (Math.PI * 2) / 5;
    for (const b of balls) {
      const p = b.body.position;
      b.body.velocity.set(-p.z * w, 2 + 3 * hash(b.index + 2), p.x * w).multiplyScalar(reduced ? 0.15 : 1.2);
    }
    setShell(false);
  };

  const discoOn = (on: boolean) => {
    discos.forEach((d, i) => {
      const want = on && (i === 0 || twoMoons);
      if (want && !d.body) {
        d.r = (mobile ? 0.75 : 1.15) * (i ? 0.8 : 1);
        d.body = world.add({ shape: sphere(d.r), kind: "kinematic", position: new Vector3(discoX(d), HALF_H + d.r + 2, -1.5), restitution: 0.7 });
        d.group.scale.setScalar(d.r);
        d.group.visible = true;
      }
      if (!want && d.body) {
        world.remove(d.body);
        d.body = null;
        d.group.visible = false;
      }
    });
  };

  const gravityFor = (t: PartyTime) => {
    const g = G * composed.gravity;
    if (t.reduced) return new Vector3(0, 0, 0);
    if (t.stage === "vortex" || t.stage === "nova") return new Vector3(0, 0, 0);
    if (t.stage !== "flip") return new Vector3(0, -g, 0);
    const k = Math.floor((t.beat - timeAt(stageStart("flip", t.level), false).beat) / 8);
    const dirs = [
      [0, -1, 0],
      [0, 1, 0],
      [-1, 0, 0],
      [1, 0, 0],
      [0, 0, -1],
      [0, 0, 1],
      [0, -1, 0],
    ];
    const d = dirs[(Math.abs(k) + t.level) % dirs.length];
    return new Vector3(d[0], d[1], d[2]).multiplyScalar(g);
  };

  world.onStep((h) => {
    drivePortrait(h);
    const t = time;
    for (const d of discos) {
      if (!d.body) continue;
      const p = d.body.position;
      const y = leftAt >= 0 ? HALF_H + d.r + 2 : HALF_H - d.r - (mobile ? 0.6 : 0.45);
      const x = discoX(d) + Math.sin(t.t * 0.5 + d.side) * 0.6;
      const target = new Vector3(x, p.y + (y - p.y) * Math.min(1, h * 1.5), -1.5);
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t.t * 0.9 * -d.side);
      d.body.drive(target, q, h);
    }
    flakes.step(h);
    satellite.step(h);
    if (leftAt >= 0) return;
    if (shell) {
      const w = reduced ? 0.25 : (Math.PI * 2) / 5;
      const R = shellRadius() * (reduced ? 0.75 : 1);
      const rot = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t.t * w);
      const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), reduced ? 0.2 : 0.25 * Math.sin(t.t * 0.7));
      const ease = Math.min(1 / h, 2 + 40 * smooth((clock - shellAt) / 1.6));
      for (const b of balls) {
        const target = b.home.clone().multiplyScalar(R).applyQuaternion(rot).applyQuaternion(tilt);
        b.body.velocity.subVectors(target, b.body.position).multiplyScalar(ease);
        b.body.angular.copy(b.spin);
      }
      return;
    }
    const g = gravityFor(t);
    if (!g.equals(pull)) {
      setPull(g);
      for (const b of balls) b.body.wake();
      if (!reduced) shake = 1;
    }
    const vortex = t.stage === "vortex" && !reduced;
    const view = composed.hasForce ? { index: 0, shape: "icosahedron" as ShapeKind, tint: "berry" as PaletteName, radius: 0, odd: false, position: [0, 0, 0] as [number, number, number], velocity: [0, 0, 0] as [number, number, number] } : null;
    for (const b of balls) {
      const body = b.body;
      const p = body.position;
      if (vortex) {
        const swirl = 9 + 6 * t.progress;
        const d = Math.max(0.6, Math.hypot(p.x, p.y));
        body.velocity.x += h * (-p.y / d * swirl - p.x * 1.6);
        body.velocity.y += h * (p.x / d * swirl - p.y * 1.6);
        body.velocity.z += h * (-p.z * 2.5);
        body.wake();
      }
      if (t.stage === "breakout" && !reduced) body.velocity.z += h * 2.2 * smooth(t.progress * 3);
      if (reduced) {
        body.velocity.x += h * Math.sin(t.t * 0.3 + b.index) * 0.08;
        body.velocity.y += h * Math.cos(t.t * 0.27 + b.index * 1.3) * 0.08;
        body.wake();
      }
      if (view && !body.sleeping) {
        view.index = b.index;
        view.shape = b.shape;
        view.tint = b.tint;
        view.radius = b.r;
        view.odd = b.odd;
        view.position[0] = p.x;
        view.position[1] = p.y;
        view.position[2] = p.z;
        view.velocity[0] = body.velocity.x;
        view.velocity[1] = body.velocity.y;
        view.velocity[2] = body.velocity.z;
        const f = composed.force(view as BallView, t);
        body.velocity.x += f[0] * h;
        body.velocity.y += f[1] * h;
        body.velocity.z += f[2] * h;
      }
    }
    if (juggled && world.steps - juggledAt > 8) {
      for (const m of world.contacts(juggled.body)) {
        const other = m.a === juggled.body ? m.b : m.a;
        if (!byBody.has(other)) {
          juggled.juggle = 0;
          juggled = null;
          break;
        }
      }
    }
  });

  world.onImpact((e) => {
    const hit = byBody.get(e.a) ?? byBody.get(e.b);
    if (hit) {
      const other = hit.body === e.a ? e.b : e.a;
      if (discos.some((d) => d.body === other) && clock - hit.kicked < 2) event("mirror");
      const strip = portrait.indexOf(other);
      if ((strip >= 0 || other.kind === "static") && hit.rally.touch(strip >= 0 && strip < 2)) event("header", undefined, true);
    }
    const now = clock;
    if (now - lastImpact < 0.07 || e.speed < 2.5) return;
    lastImpact = now;
    const b = byBody.get(e.a) ?? byBody.get(e.b);
    if (!b) return;
    b.flash = Math.min(1, b.flash + e.speed / 10);
    knock(synth, 320 / Math.max(0.2, b.r) + 40 * hash(b.index), e.speed);
  });

  const beatOn = (stepIndex: number) => {
    if (leftAt >= 0) return;
    const ahead = ((stepIndex / 4 - time.beat) * 60) / bpm(time.level);
    const t = timeAt(time.t + ahead, reduced);
    const beat = beatAt(stepIndex, t);
    const ctx = audio.ctx;
    if (ctx && ctx.state === "running") {
      heard("party");
      for (const layer of composed.layers) for (const n of layer.play(beat) ?? []) playNote(synth, n, layer.gain, ahead / tempo, tempo);
    }
    if (beat.step % 4 || reduced) return;
    const idx = stageIndex(t.stage);
    if (idx >= 2 && t.stage !== "flip" && t.stage !== "vortex" && t.stage !== "nova" && !shell) {
      for (const b of balls) {
        const p = b.body.position;
        if (p.y < -HALF_H + b.r * 2.4 && pull.y < 0) {
          b.body.wake();
          b.body.velocity.y += 2.5 + 3 * hash(b.index + stepIndex);
          b.flash = 1;
        }
      }
    }
    if ((idx >= 2 || composed.light.strobe > 0) && beat.step === 0 && beat.bar % 2 === 1) flash = 0.5 + 0.5 * composed.light.strobe;
  };

  const reconcile = () => {
    if (leftAt >= 0) return;
    const idx = stageIndex(time.stage);
    if (time.level !== level) {
      level = time.level;
      recompose();
      if (level >= 3) event("encore");
    }
    const wantShell = reduced ? clock < 6 : time.stage === "globe" || (time.stage === "nova" && time.progress > 0.35);
    if (wantShell && !shell) setShell(true);
    else if (!wantShell && shell) release();
    discoOn(!reduced && idx >= 2 && idx <= 6);
    if (glass) {
      const open = time.stage === "breakout";
      glass.mask = open ? 0 : 0xffff;
      glass.group = open ? 0 : 1;
    }
    if (time.stage === "nova" && !once.has(`nova:${level}`)) {
      once.add(`nova:${level}`);
      for (const b of balls) {
        const p = b.body.position.clone();
        if (p.lengthSq() < 0.01) p.set(0, 1, 0);
        b.body.velocity.copy(p.normalize().multiplyScalar(14 + 6 * hash(b.index)));
        b.flash = 1;
        b.body.wake();
      }
      flash = 1;
    }
    const want = targetCount();
    if (balls.length < want && frames % 3 === 0) {
      const add = Math.min(want - balls.length, shell ? want : 2);
      for (let i = 0; i < add; i++) {
        if (shell) addBall(new Vector3((hash(nextIndex) - 0.5) * 0.4, (hash(nextIndex + 1) - 0.5) * 0.4, 0));
        else {
          const r = radius(nextIndex);
          addBall(new Vector3((hash(nextIndex) * 2 - 1) * (halfW - r), HALF_H - r - 0.05, BACK * hash(nextIndex + 5) * 0.8), new Vector3(0, -2, 0));
        }
      }
      if (shell) layoutShell();
    } else if (balls.length > want + 4 && shell) {
      while (balls.length > want) removeBall(balls.findLast((b) => !b.odd)!);
      layoutShell();
    }
    for (const b of balls) {
      const p = b.body.position;
      if (p.y < -HALF_H - 6 || p.z > DIST - 2 || Math.abs(p.x) > halfW + 8 || p.y > HALF_H + 8 || p.z < BACK - 4) {
        b.body.teleport(new Vector3((hash(b.index + frames) * 2 - 1) * (halfW - b.r), HALF_H - b.r - 0.1, BACK * 0.5 * hash(b.index + 3)));
      }
    }
    const step = Math.floor(time.beat * 4);
    if (!reduced && time.stage === "swarm" && step !== lastStep && step % 16 === 0) {
      for (const b of balls) if (!b.odd && hash(b.index + step) < 0.25) b.shape = pickShape(composed.shapes, b.index + step);
    }
    timeScale = !reduced && time.stage === "swarm" && Math.floor(time.bar) % 4 === 3 ? 0.3 : 1;
  };

  const rest = new Vector3(0, 0, DIST);
  const cameraFor = (t: PartyTime) => {
    let yaw = 0;
    let pitch = 0;
    let dolly = 0;
    let roll = 0;
    if (!reduced && t.stage === "breakout") {
      const e = Math.sin(Math.PI * t.progress);
      yaw = 0.5 * Math.sin(Math.PI * 2 * t.progress) * e + 0.15 * e;
      pitch = 0.28 * e;
      dolly = 0.55 * e;
      roll = 0.08 * Math.sin(t.t * 1.3) * e;
    }
    if (!reduced && t.stage === "vortex") roll = 0.12 * Math.sin(Math.PI * t.progress);
    const c = composed.camera(t);
    const k = 1 - smooth(out());
    const offset = new Vector3(...c.offset).multiplyScalar(k);
    const dist = DIST * (1 + dolly * k);
    const pos = new Vector3(0, 0, dist).applyAxisAngle(new Vector3(1, 0, 0), -pitch * k).applyAxisAngle(new Vector3(0, 1, 0), yaw * k);
    pos.add(offset);
    if (shake * k > 0.01) {
      pos.x += (hash(frames) - 0.5) * 0.25 * shake * k;
      pos.y += (hash(frames + 1) - 0.5) * 0.25 * shake * k;
    }
    camera.position.copy(pos);
    camera.up.set(0, 1, 0).applyAxisAngle(new Vector3(0, 0, 1), (roll + c.roll) * k);
    camera.lookAt(offset.x * 0.5, offset.y * 0.5, 0);
    camera.fov = FOV / (1 + (c.zoom - 1) * k);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };

  const updatePlane = () => {
    const atRest = camera.position.distanceTo(rest) < 1e-4 && Math.abs(camera.fov - FOV) < 1e-4 && camera.up.distanceTo(new Vector3(0, 1, 0)) < 1e-6;
    const sway = 1 - smooth(out());
    const dance = !reduced && !shell && sway > 0;
    const el = o.plane();
    if (planeEl && planeEl !== el) clearPlane();
    if (!el) return;
    if (atRest && !dance) {
      if (planeMatrix) clearPlane();
      return;
    }
    const C = new Matrix4();
    if (!atRest) {
      const T = new Matrix4().set(1 / s, 0, 0, -W / (2 * s), 0, -1 / s, 0, H / (2 * s), 0, 0, 1, 0, 0, 0, 0, 1);
      const S = new Matrix4().set(W / 2, 0, 0, W / 2, 0, -H / 2, 0, H / 2, 0, 0, 0, 0, 0, 0, 0, 1);
      C.multiplyMatrices(S, new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).multiply(T);
      const e = C.elements;
      e[2] = e[6] = e[14] = 0;
      e[8] = e[9] = e[11] = 0;
      e[10] = 1;
    }
    if (dance) {
      const b = time.beat;
      const cx = portraitRect ? portraitRect.left + portraitRect.width / 2 : W / 2;
      const cy = portraitRect ? portraitRect.bottom : H;
      const hop = Math.abs(Math.sin(b * Math.PI)) * H * 0.008 * sway;
      C.multiply(new Matrix4().makeTranslation(cx, cy - hop, 0))
        .multiply(new Matrix4().makeRotationZ(Math.sin(b * (Math.PI / 2)) * 0.03 * sway))
        .multiply(new Matrix4().makeTranslation(-cx, -cy, 0));
    }
    const e = C.elements;
    planeMatrix = `matrix3d(${Array.from(e, (v) => +v.toFixed(6)).join(",")})`;
    el.style.transformOrigin = "0 0";
    el.style.transform = planeMatrix;
    planeEl = el;
  };
  const clearPlane = () => {
    if (planeEl) {
      planeEl.style.transform = "";
      planeEl.style.transformOrigin = "";
    }
    planeEl = null;
    planeMatrix = "";
  };

  const m4 = new Matrix4();
  const pos = new Vector3();
  const quat = new Quaternion();
  const scl = new Vector3();
  const col = new Color();

  const draw = (dt: number) => {
    const t = time;
    const idx = stageIndex(t.stage);
    const pulse = beatPulse(t);
    const dancing = !reduced && idx >= 2;
    const fill = (side: number) => {
      for (const g of groups.values()) g.mesh.count = g.ink.count = 0;
      for (const b of balls) {
        b.body.interpolate(world.alpha, pos, quat);
        if (side * pos.z + b.r * 1.3 <= 0) continue;
        const g = groups.get(b.shape)!;
        const i = g.mesh.count++;
        scl.setScalar(b.r * 1.05);
        m4.compose(pos, quat, scl);
        g.mesh.setMatrixAt(i, m4);
        if (!composed.material.wire) g.ink.setMatrixAt(g.ink.count++, m4);
        const bright = 1 + composed.material.glow * 0.8 + b.flash * 1.1 + 0.3 * pulse * (b.index % 3 === Math.floor(t.beat) % 3 ? 1 : 0.2) + composed.light.pulse * 0.4 * pulse;
        col.copy(tints.get(b.tint)!).multiplyScalar(bright);
        g.mesh.setColorAt(i, col);
      }
      for (const g of groups.values()) {
        g.mesh.instanceMatrix.needsUpdate = true;
        if (g.mesh.instanceColor) g.mesh.instanceColor.needsUpdate = true;
        g.ink.instanceMatrix.needsUpdate = true;
      }
    };
    const floor = dancing ? smooth((idx === 2 ? t.progress : 1) * 4) : 0;
    (tiles.material as MeshBasicMaterial).opacity = 0.5 * floor;
    tiles.visible = floor > 0.01;
    if (tiles.visible) {
      const { cols, rows } = tileGrid;
      const beat = Math.floor(t.beat);
      const names = composed.material.tints;
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++) {
          const ring = Math.floor(Math.hypot(c - cols / 2, r * 2) / 2);
          const on = (ring + beat) % 3 === 0;
          col.copy(tints.get(names[(ring + beat) % names.length])!).multiplyScalar(on ? 1 + pulse : 0.18);
          tiles.setColorAt(c * rows + r, col);
        }
      tiles.instanceColor!.needsUpdate = true;
    }
    for (const d of discos) {
      if (!d.body) continue;
      d.body.interpolate(world.alpha, d.group.position, d.group.quaternion);
      const on = smooth((idx === 2 ? t.progress : 1) * 3);
      d.beams.forEach((b, i) => ((b.material as MeshBasicMaterial).opacity = on * (0.04 + 0.09 * pulse * (Math.floor(t.beat) % 6 === i ? 1 : 0.3))));
    }
    const show = !shell || reduced;
    banner.update(show);
    guests.update();
    flakes.update(world.alpha);
    satellite.update(world.alpha);
    logo.update(world.alpha);
    (room.material as LineBasicMaterial).opacity = !reduced && t.stage === "breakout" ? 0.35 * Math.sin(Math.PI * t.progress) : 0;
    room.visible = (room.material as LineBasicMaterial).opacity > 0.01;
    const strobe = flash;
    const lv = composed.light.level;
    hemi.intensity = ((reduced ? 1.5 : 1.3) + 0.5 * pulse) * lv + 3 * strobe;
    sun.intensity = 1.6 * lv + strobe;
    hemi.color.copy(skyColor);
    flash *= 0.82 ** (dt * 60);
    shake *= 0.9 ** (dt * 60);
    spots.forEach((l, i) => {
      const a = t.t * (reduced ? 0.1 : 0.6) + (i * Math.PI * 2) / 3;
      l.position.set(Math.cos(a) * halfW * 0.7, Math.sin(a * 1.3) * HALF_H * 0.6, 3);
      l.intensity = (reduced ? 6 : 10) * (0.4 + (dancing ? pulse : 0.3)) * (idx >= 1 || reduced ? 1 : 0.5);
    });
    extras.forEach((l, i) => {
      const name = composed.light.colors[i];
      l.visible = !!name;
      if (!name) return;
      l.color.set(palette[name]);
      const a = -t.t * 0.5 + (i * Math.PI) / 2;
      l.position.set(Math.cos(a) * halfW * 0.6, Math.sin(a) * HALF_H * 0.5, 2);
      l.intensity = 12 * (0.5 + 0.5 * pulse);
    });
    renderers.forEach((r, i) => {
      fill(i === 0 ? -1 : 1);
      r.render(scene, camera);
      // After a render, so compile() sees the clipping plane; links the props that show up mid-party now.
      if (frames === 0) r.compile(scene, camera);
    });
    o.gpu.pin();
    for (const b of balls) b.flash *= 0.9;
  };

  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const interactive = "a,button,input,textarea,select,label,[role=button],[contenteditable=true]";
  let swallow = false;
  const onPointer = (e: PointerEvent) => {
    if (leftAt >= 0) return;
    const target = e.target as Element | null;
    if (target?.closest?.(interactive)) return;
    ndc.set((e.clientX / W) * 2 - 1, -(e.clientY / H) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const { origin, direction } = raycaster.ray;
    if (time.stage === "vortex") {
      const k = -origin.z / direction.z;
      const hitPlane = origin.clone().addScaledVector(direction, k);
      if (Math.hypot(hitPlane.x, hitPlane.y) < 0.9) event("eye");
    }
    const hit = world.raycast(origin, direction, 200, (b) => byBody.has(b) || b === logo.body);
    if (!hit?.body) return;
    if (hit.body === logo.body) {
      hit.body.applyImpulse(direction.clone().multiplyScalar(2).add(new Vector3(0, 3, 0)), hit.point);
      return;
    }
    const ball = byBody.get(hit.body)!;
    const inFront = hit.point.z >= 0;
    if (!inFront && target && o.plane()?.contains(target) && behindPortrait(e.clientX, e.clientY)) return;
    if (inFront) {
      e.stopPropagation();
      swallow = true;
    }
    kick(ball, direction);
  };
  const onMove = (e: PointerEvent) => {
    if (!satellite.body) return;
    ndc.set((e.clientX / W) * 2 - 1, -(e.clientY / H) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const { origin, direction } = raycaster.ray;
    const k = (satellite.z - origin.z) / direction.z;
    satellite.aim(origin.x + direction.x * k, origin.y + direction.y * k);
  };
  const onClick = (e: MouseEvent) => {
    if (!swallow) return;
    swallow = false;
    e.stopPropagation();
    e.preventDefault();
  };

  const behindPortrait = (x: number, y: number) => {
    const r = portraitRect;
    if (!r) return true;
    return strips.some((k) => x >= r.left + k.left * r.width && x <= r.left + k.right * r.width && y >= r.top + k.top * r.height && y <= r.top + k.bottom * r.height);
  };

  const kick = (ball: Ball, direction: Vector3) => {
    const body = ball.body;
    if (!shell) {
      body.wake();
      body.velocity.addScaledVector(direction, reduced ? 1 : 3).add(new Vector3(0, reduced ? 1 : 6.5, 0));
      body.angular.add(new Vector3(hash(frames) - 0.5, 1, hash(frames + 2) - 0.5).multiplyScalar(6));
    }
    ball.flash = 1;
    ball.kicked = clock;
    if (!shell) ball.rally.kick();
    ding(synth, ball.index);
    if (ball.odd) event("odd-ball");
    if (!shell && juggled === ball) ball.juggle++;
    else if (!shell) {
      if (juggled) juggled.juggle = 0;
      juggled = ball;
      ball.juggle = 1;
    }
    juggledAt = world.steps;
    if (ball.juggle >= 4) {
      event("juggle", undefined, true);
      ball.juggle = 0;
      juggled = null;
    }
    if (time.stage === "breakout" && ball.body.position.z > front) event("catch");
    history.push({ shape: ball.shape, tint: ball.tint, odd: ball.odd, at: clock });
    if (history.length > 16) history.shift();
    for (const id of matchCombos(history)) {
      event("combo", id, true);
      history.length = 0;
    }
  };

  let raf = 0;
  let last = 0;
  let measureTick = 0;
  const loop = (now: number) => {
    raf = 0;
    if (document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    clock += dt * tempo;
    time = timeAt(clock, reduced);
    if (measureTick-- <= 0) {
      updatePortrait();
      measureTick = 12;
    }
    reconcile();
    const stepNow = Math.floor(time.beat * 4);
    if (lastStep < 0) lastStep = stepNow - 1;
    const ahead = Math.floor((time.beat + (0.1 * tempo * bpm(time.level)) / 60) * 4);
    for (let k = lastStep + 1; k <= ahead; k++) beatOn(k);
    lastStep = Math.max(lastStep, ahead);
    world.step(dt * (leftAt >= 0 ? 1 : timeScale * tempo));
    cameraFor(time);
    updatePlane();
    if (leftAt >= 0) for (const c of canvases) c.style.opacity = String(1 - smooth((out() - 0.3) / 0.7));
    draw(dt);
    frames++;
    raf = requestAnimationFrame(loop);
  };
  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  };

  const onResize = () => measure();
  measure();
  recompose();
  level = 0;
  for (let i = 0; i < baseCount(); i++) addBall();
  layoutShell();
  window.addEventListener("resize", onResize);
  window.addEventListener("pointerdown", onPointer, { capture: true });
  window.addEventListener("click", onClick, { capture: true });
  window.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  const offFeatures = onPartyFeatures(recompose);
  raf = requestAnimationFrame(loop);

  const seek = (t: number) => {
    clock = Math.max(0, t);
    time = timeAt(clock, reduced);
    lastStep = Math.floor(time.beat * 4);
    reconcile();
  };

  const leave = () => {
    if (leftAt >= 0) return;
    leftAt = performance.now();
    synth.setMuted(true);
    timeScale = 1;
    setPull(new Vector3(0, -G * 2.2, 0));
    shell = false;
    for (const b of balls) {
      const body = b.body;
      body.mask = 0;
      body.gravityScale = 1;
      body.linearDamping = 0.05;
      body.velocity.set((hash(b.index + 1) - 0.5) * 3, 2 + 4 * hash(b.index + 6), (hash(b.index + 2) - 0.5) * 2);
      body.wake();
    }
  };

  const probe = {
    stage: () => time.stage,
    time: () => ({ ...time }),
    seek,
    seekStage: (stage: Parameters<typeof stageStart>[0], lvl = 0, into = 0.2) => seek(stageStart(stage, lvl) + into),
    frames: () => frames,
    balls: () => balls.length,
    shell: () => shell,
    gravity: () => pull.toArray(),
    features: () => composed.ids,
    composed: () => ({ shapes: composed.shapes, material: composed.material, gravity: composed.gravity, light: composed.light, layers: composed.layers.map((l) => l.id), spawn: composed.spawn }),
    plane: () => planeMatrix,
    camera: () => camera.position.toArray(),
    dpr: () => renderers.map((r) => r.getPixelRatio()),
    audio: () => audio.ctx?.state ?? null,
    portrait: () => portrait.length,
    fired: () => fired.slice(),
    ball: (i: number) => {
      const b = balls[i];
      return b && { shape: b.shape, tint: b.tint, odd: b.odd, r: b.r, position: b.body.position.toArray(), sleeping: b.body.sleeping };
    },
    find: (q: { odd?: boolean; tint?: PaletteName; shape?: ShapeKind; front?: boolean }) =>
      balls.findIndex((b) => (q.odd === undefined || b.odd === q.odd) && (q.tint === undefined || b.tint === q.tint) && (q.shape === undefined || b.shape === q.shape) && (q.front === undefined || b.body.position.z >= 0 === q.front)),
    screen: (i: number) => {
      const b = balls[i];
      if (!b) return null;
      const p = b.body.position.clone().project(camera);
      return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H, z: b.body.position.z };
    },
    hold: (i: number, x: number, y: number, z: number) => {
      const b = balls[i];
      b?.body.teleport(new Vector3(x, y, z));
      if (b) b.body.gravityScale = 0;
    },
    unhold: (i: number) => {
      const b = balls[i];
      if (b) b.body.gravityScale = shell ? 0 : 1;
    },
    toWorld: (x: number, y: number) => [(x - W / 2) / s, (H / 2 - y) / s],
    params: () => params,
    tempo: () => tempo,
    discos: () => discos.filter((d) => d.body).length,
    disco: () => discos[0].body && { position: discos[0].body.position.toArray(), r: discos[0].r },
    props: () => ({ banner: params?.banner.text ?? "", flakes: flakes.bodies.length, satellite: !!satellite.body, logo: !!logo.body }),
    leaving: () => out(),
  };

  return {
    probe,
    setLook,
    leave,
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerdown", onPointer, { capture: true });
      window.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
      offFeatures();
      clearPlane();
      world.clear();
      synth.dispose();
      audio.dispose();
      for (const { mesh, ink, geometry } of groups.values()) {
        (mesh.material as Material).dispose();
        geometry.dispose();
        mesh.dispose();
        ink.dispose();
      }
      tiles.geometry.dispose();
      (tiles.material as Material).dispose();
      tiles.dispose();
      for (const d of discos) {
        d.geometry.dispose();
        d.material.dispose();
        for (const b of d.beams) (b.material as Material).dispose();
      }
      beamGeometry.dispose();
      for (const p of [banner, guests, flakes, satellite, logo]) p.dispose();
      room.geometry.dispose();
      (room.material as Material).dispose();
      o.gpu.park();
    },
  };
}

export type PartyHandle = ReturnType<typeof startParty>;
export type PartyProbe = PartyHandle["probe"];
