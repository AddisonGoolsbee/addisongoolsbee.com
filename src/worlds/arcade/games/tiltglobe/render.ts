import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  FrontSide,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Quaternion,
  Raycaster,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from "three";
import { palette, type PaletteName } from "../../../../palette";
import { SUN, color, toon } from "../../../../engine/style";
import { widenFov } from "../../../../engine/view";
import { plank, type Sim } from "./sim";
import { BALL, type Track } from "./track";
import { cross, madd, norm, sub, type V } from "./vec";

const SECTIONS: PaletteName[] = ["lagoon", "crystal", "go", "portal", "seafoam", "plum", "gold-lo"];
const TH = 0.08;
export const FONT = "Fredoka, Nunito, sans-serif";

const mix = (a: PaletteName | Color, b: PaletteName | Color, t: number) => (a instanceof Color ? a.clone() : color(a)).lerp(b instanceof Color ? b : color(b), t);
export const sectionColor = (sec: number) => color(SECTIONS[(Math.max(0, sec - 1) + SECTIONS.length) % SECTIONS.length]);

class Mesher {
  pos: number[] = [];
  col: number[] = [];
  tri(a: V, b: V, c: V, k: Color) {
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.col.push(k.r, k.g, k.b);
  }
  quad(a: V, b: V, c: V, d: V, k: Color) {
    this.tri(a, b, c, k);
    this.tri(a, c, d, k);
  }
  tube(pts: V[], r: number, k: Color | ((i: number) => Color), sides = 6) {
    if (pts.length < 2) return;
    let ref: V = [0, 1, 0];
    const rings: V[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const t = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
      if (Math.abs(t[0] * ref[0] + t[1] * ref[1] + t[2] * ref[2]) > 0.95) ref = [1, 0, 0];
      const a = norm(cross(t, ref));
      const b = cross(a, t);
      ref = b;
      const ring: V[] = [];
      for (let s = 0; s < sides; s++) {
        const th = (s / sides) * Math.PI * 2;
        ring.push(madd(madd(pts[i], a, Math.cos(th) * r), b, Math.sin(th) * r));
      }
      rings.push(ring);
    }
    for (let i = 0; i + 1 < rings.length; i++) {
      const c = typeof k === "function" ? k(i) : k;
      for (let s = 0; s < sides; s++) {
        const s1 = (s + 1) % sides;
        this.quad(rings[i][s], rings[i + 1][s], rings[i + 1][s1], rings[i][s1], c);
      }
    }
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.col), 3));
    const jitter = g.getAttribute("color") as BufferAttribute;
    for (let i = 0; i < jitter.count; i += 3) {
      const j = 0.95 + 0.1 * (((i * 2654435761) >>> 0) % 1000) / 1000;
      for (let k = 0; k < 3; k++) jitter.setXYZ(i + k, jitter.getX(i + k) * j, jitter.getY(i + k) * j, jitter.getZ(i + k) * j);
    }
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

function trackGeometry(track: Track) {
  const m = new Mesher();
  const cream = color("cream");
  for (const s of track.surfaces) {
    const top = sectionColor(s.sec);
    const under = mix(top, "ink", 0.45);
    const lo = (pts: V[], n: V) => pts.map((p) => madd(p, n, -TH));
    const ab = lo(s.a, s.na);
    const bb = lo(s.b, s.nb);
    for (let k = 0; k + 1 < s.a.length; k++) {
      m.quad(s.a[k], s.b[k], s.b[k + 1], s.a[k + 1], top);
      m.quad(ab[k], ab[k + 1], bb[k + 1], bb[k], under);
    }
    const last = s.a.length - 1;
    m.quad(s.a[0], ab[0], bb[0], s.b[0], under);
    m.quad(s.a[last], s.b[last], bb[last], ab[last], under);
    if (s.capA) for (let k = 0; k < last; k++) m.quad(s.a[k], s.a[k + 1], ab[k + 1], ab[k], under);
    if (s.capB) for (let k = 0; k < last; k++) m.quad(s.b[k], bb[k], bb[k + 1], s.b[k + 1], under);
  }
  for (const line of track.rodLines) {
    const rail = /rail|lip|edge/.test(line.slot);
    m.tube(line.pts, line.r, rail ? cream : (i) => mix(sectionColor(line.secs[i + 1] ?? line.secs[i]), "cream", 0.55), line.r < 0.04 ? 4 : 6);
  }
  const nodes = track.nodes;
  let since = 0;
  for (let i = 1; i < nodes.length; i++) {
    const nd = nodes[i];
    since += nd.s - nodes[i - 1].s;
    if (nd.prof.kind !== "cage" || since < 0.9) continue;
    since = 0;
    const pts: V[] = [];
    for (let s = 0; s <= 10; s++) {
      const th = (s / 10) * Math.PI * 2;
      pts.push(madd(madd(nd.p, nd.r, 0.39 * Math.sin(th)), nd.n, 0.32 - 0.39 * Math.cos(th)));
    }
    m.tube(pts, 0.03, mix(sectionColor(nd.sec), "cream", 0.3), 4);
  }
  const bowl = track.bowl.pts;
  const gold = color("gold");
  const goldLo = color("gold-deep");
  const f = track.finish;
  for (let ring = 0; ring + 1 < bowl.length; ring++)
    for (let k = 0; k < bowl[ring].length; k++) {
      const k1 = (k + 1) % bowl[ring].length;
      if (ring === bowl.length - 2 && !track.bowl.lip[k] && !track.bowl.lip[k1]) continue;
      const shade = ring === bowl.length - 2 ? color("cream") : ring % 2 ? gold : mix("gold", "gold-hi", 0.5);
      m.quad(bowl[ring][k], bowl[ring][k1], bowl[ring + 1][k1], bowl[ring + 1][k], shade);
      m.quad(madd(bowl[ring][k], f.u, -TH), madd(bowl[ring + 1][k], f.u, -TH), madd(bowl[ring + 1][k1], f.u, -TH), madd(bowl[ring][k1], f.u, -TH), goldLo);
    }
  const pole = madd(madd(f.rim, cross(f.h, f.u), -f.radius - 0.15), f.h, 0.2);
  const tip = madd(pole, f.u, 1.5);
  m.tube([pole, tip], 0.035, color("cream"), 5);
  const side = norm(cross(f.u, cross(f.h, f.u)));
  m.tri(tip, madd(tip, f.u, -0.42), madd(madd(tip, f.u, -0.21), side, 0.6), color("gold"));
  m.tri(tip, madd(madd(tip, f.u, -0.21), side, 0.6), madd(tip, f.u, -0.42), color("gold-lo"));
  return m.geometry();
}

function gateGeometry(track: Track) {
  const m = new Mesher();
  const spans: [number, number][] = [];
  for (const g of track.gates.slice(1)) {
    const start = m.pos.length / 3;
    const pts: V[] = [];
    const node = track.nodes[g.node];
    const w = Math.max(node.prof.width, 0.84) / 2 + 0.16;
    for (let s = 0; s <= 14; s++) {
      const th = (s / 14) * Math.PI;
      pts.push(madd(madd(g.floor, g.r, Math.cos(th) * w), g.n, Math.sin(th) * (w + 0.25) - 0.05));
    }
    m.tube(pts, 0.055, color("moonlit"), 5);
    spans.push([start, m.pos.length / 3]);
  }
  return { geometry: m.geometry(), spans };
}

function sawGeometry(track: Track, k: number) {
  const s = track.saws[k];
  const m = new Mesher();
  const hl = s.len / 2;
  const hw = s.width / 2;
  const P = (x: number, y: number, z: number): V => [x, y, z];
  const top = mix(sectionColor(track.nodes[s.node0].sec), "cream", 0.15);
  const under = mix(top, "ink", 0.45);
  const c = 0.03;
  m.quad(P(-hl, 0, -hw + c), P(-hl, 0, hw - c), P(hl, 0, hw - c), P(hl, 0, -hw + c), top);
  m.quad(P(-hl, -0.08, -hw), P(hl, -0.08, -hw), P(hl, -0.08, hw), P(-hl, -0.08, hw), under);
  for (const z of [-1, 1]) {
    m.quad(P(-hl, 0, z * (hw - c)), P(hl, 0, z * (hw - c)), P(hl, -c, z * hw), P(-hl, -c, z * hw), top);
    m.quad(P(-hl, -c, z * hw), P(hl, -c, z * hw), P(hl, -0.08, z * hw), P(-hl, -0.08, z * hw), under);
    m.tube([P(-hl, 0.3, z * hw), P(hl, 0.3, z * hw)], 0.05, color("cream"), 6);
    for (const x of [-hl + 0.1, 0, hl - 0.1]) m.tube([P(x, -0.02, z * hw), P(x, 0.3, z * hw)], 0.025, color("cream"), 4);
  }
  for (const x of [-1, 1]) m.quad(P(x * hl, 0, -hw), P(x * hl, -0.08, -hw), P(x * hl, -0.08, hw), P(x * hl, 0, hw), under);
  m.tube([P(0, -0.12, -hw - 0.12), P(0, -0.12, hw + 0.12)], 0.07, color("gold"), 6);
  for (const z of [-1, 1]) m.tube([P(0, -0.12, z * (hw + 0.1)), P(0, -0.9, z * (hw + 0.1))], 0.04, color("dusk"), 5);
  return m.geometry();
}

function numberTexture(n: number, state: "todo" | "next" | "done") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.beginPath();
  x.arc(64, 64, 54, 0, Math.PI * 2);
  x.fillStyle = state === "next" ? palette.gold : state === "done" ? palette.go : palette.moonlit;
  x.fill();
  x.lineWidth = 9;
  x.strokeStyle = palette.ink;
  x.stroke();
  x.fillStyle = palette.ink;
  x.font = `600 ${n > 9 ? 58 : 70}px ${FONT}`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(String(n), 64, 68);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function ringTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.beginPath();
  x.arc(64, 64, 50, 0, Math.PI * 2);
  x.lineWidth = 10;
  x.strokeStyle = palette.ink;
  x.stroke();
  x.beginPath();
  x.arc(64, 64, 50, 0, Math.PI * 2);
  x.lineWidth = 5;
  x.strokeStyle = palette.starlight;
  x.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function ballGeometry() {
  const g = new IcosahedronGeometry(BALL, 2);
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const berry = color("berry");
  const cream = color("cream");
  const deep = mix("berry", "ink", 0.25);
  for (let i = 0; i < pos.count; i += 3) {
    let y = 0;
    let x = 0;
    for (let k = 0; k < 3; k++) {
      y += pos.getY(i + k) / 3;
      x += pos.getX(i + k) / 3;
    }
    const k = Math.abs(y) < BALL * 0.22 ? cream : x > BALL * 0.7 ? cream : (i / 3) % 2 ? berry : deep;
    for (let j = 0; j < 3; j++) colors.set([k.r, k.g, k.b], (i + j) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

const glassVert = `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const glassFrag = `
uniform vec3 rim;
uniform vec3 shine;
uniform vec3 light;
varying vec3 vN;
varying vec3 vV;
void main() {
  float f = pow(1.0 - abs(dot(vN, vV)), 2.6);
  float s = pow(max(dot(reflect(-vV, vN), light), 0.0), 90.0);
  float band = smoothstep(0.86, 0.9, f) * 0.35;
  float a = 0.02 + 0.42 * f + band + 0.75 * s;
  gl_FragColor = vec4(mix(rim, shine, clamp(s * 1.5 + band, 0.0, 1.0)), clamp(a, 0.0, 0.9));
}`;

export interface View {
  setTrack(track: Track): void;
  relabel(): void;
  frame(sim: Sim, dt: number, opts: { demo: boolean }): void;
  burst(at: V, kind: "gate" | "finish" | "fall"): void;
  resize(w: number, h: number, dpr: number): void;
  stats(): { calls: number; triangles: number };
  dispose(): void;
}

export function createView(canvas: HTMLCanvasElement, reducedMotion: boolean): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(color("space"));
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 400);
  scene.add(new HemisphereLight(color("starlight"), color("ink"), 1.1));
  const sun = new DirectionalLight(color("cream"), 1.5);
  sun.position.set(SUN.x * 30, SUN.y * 30 + 10, SUN.z * 30);
  scene.add(sun);

  const starGeo = new BufferGeometry();
  const stars = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const r = 120 + Math.random() * 40;
    stars.set([Math.sqrt(1 - u * u) * Math.cos(a) * r, u * r, Math.sqrt(1 - u * u) * Math.sin(a) * r], i * 3);
  }
  starGeo.setAttribute("position", new BufferAttribute(stars, 3));
  const starMat = new PointsMaterial({ color: color("starlight"), size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0.75, depthWrite: false });
  const sky = new Points(starGeo, starMat);
  scene.add(sky);

  const globe = new Group();
  scene.add(globe);
  const near = { value: 5 };
  const hole = { value: new Vector3(0, 0, 0) };
  const cutaway = (m: Material) => {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.near = near;
      shader.uniforms.hole = hole;
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "uniform float near;\nuniform vec3 hole;\nvoid main() {")
        .replace(
          "#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\n  float depth = length(vViewPosition);\n  float keep = 0.25 + 0.75 * smoothstep(near * 0.7, near, depth);\n  if (depth < near / 0.55 - 0.45) keep = min(keep, 0.1 + 0.9 * smoothstep(hole.z * 0.7, hole.z, distance(gl_FragCoord.xy, hole.xy)));\n  ivec2 q = ivec2(gl_FragCoord.xy) & 3;\n  int e = q.x ^ q.y;\n  if ((float(((e & 1) << 3) | ((q.y & 1) << 2) | (e & 2) | ((q.y >> 1) & 1)) + 0.5) / 16.0 > keep) discard;",
        );
    };
    return m;
  };
  const trackMat = cutaway(toon("#ffffff", { vertexColors: true }));
  trackMat.side = DoubleSide;
  const solid = cutaway(toon("#ffffff", { vertexColors: true }));
  const ballMat = toon("#ffffff", { vertexColors: true });
  const ball = new Mesh(ballGeometry(), ballMat);
  const outline = new Mesh(new IcosahedronGeometry(BALL * 1.1, 2), new MeshBasicMaterial({ color: color("ink"), side: BackSide }));
  ball.add(outline);
  globe.add(ball);
  const ghostMat = new MeshBasicMaterial({ color: color("berry"), transparent: true, opacity: 0.5, depthTest: false, depthWrite: false });
  const ghost = new Mesh(new IcosahedronGeometry(BALL, 1), ghostMat);
  ghost.renderOrder = 10;
  globe.add(ghost);
  const ringMat = new SpriteMaterial({ map: ringTexture(), depthTest: false, depthWrite: false, transparent: true });
  const ring = new Sprite(ringMat);
  ring.renderOrder = 11;
  ring.scale.setScalar(BALL * 4.2);
  globe.add(ring);
  const shadowMat = new MeshBasicMaterial({ color: color("ink"), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shadow = new Mesh(new RingGeometry(0, BALL * 0.95, 16), shadowMat);
  globe.add(shadow);

  const glassMat = new ShaderMaterial({
    vertexShader: glassVert,
    fragmentShader: glassFrag,
    transparent: true,
    depthWrite: false,
    side: FrontSide,
    uniforms: { rim: { value: color("seafoam") }, shine: { value: color("cream") }, light: { value: new Vector3(-0.45, 0.6, 0.66).normalize() } },
  });
  const innerMat = new MeshBasicMaterial({ color: color("night"), transparent: true, opacity: 0.22, side: BackSide, depthWrite: false });
  const bandMat = new MeshBasicMaterial({ color: color("seafoam"), transparent: true, opacity: 0.3, depthWrite: false });
  let glass: Mesh | null = null;
  let inner: Mesh | null = null;
  let band: Mesh | null = null;

  const standMat = toon("dusk");
  let stand: Group | null = null;

  const confettiN = 160;
  const confettiGeo = new BufferGeometry();
  const cPos = new Float32Array(confettiN * 3);
  const cCol = new Float32Array(confettiN * 3);
  const cVel = new Float32Array(confettiN * 3);
  const cLife = new Float32Array(confettiN);
  confettiGeo.setAttribute("position", new BufferAttribute(cPos, 3));
  confettiGeo.setAttribute("color", new BufferAttribute(cCol, 3));
  const confettiMat = new PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const confetti = new Points(confettiGeo, confettiMat);
  confetti.frustumCulled = false;
  scene.add(confetti);
  let cNext = 0;

  let track: Track | null = null;
  let trackMesh: Mesh | null = null;
  let gateMesh: Mesh | null = null;
  let gateSpans: [number, number][] = [];
  let gateState: string[] = [];
  let sprites: Sprite[] = [];
  const numberMaps = new Map<string, CanvasTexture>();
  let saws: Mesh[] = [];
  const camTarget = new Vector3();
  const camPos = new Vector3();
  let camReady = false;
  let width = 1;
  let height = 1;
  const ray = new Raycaster();
  const spin = new Quaternion();
  const tmpQ = new Quaternion();
  const tmpV = new Vector3();
  const tmpV2 = new Vector2();

  const clearTrack = () => {
    for (const m of [trackMesh, gateMesh, glass, inner, band, ...saws]) {
      if (!m) continue;
      globe.remove(m);
      m.geometry.dispose();
    }
    for (const s of sprites) globe.remove(s);
    for (const s of sprites) (s.material as Material).dispose();
    if (stand) {
      scene.remove(stand);
      stand.traverse((o) => (o as Mesh).geometry?.dispose());
    }
    sprites = [];
    saws = [];
  };

  const mapFor = (n: number, state: "todo" | "next" | "done") => {
    const k = `${n}:${state}`;
    let t = numberMaps.get(k);
    if (!t) numberMaps.set(k, (t = numberTexture(n, state)));
    return t;
  };

  const setGate = (i: number, state: "todo" | "next" | "done") => {
    if (!gateMesh || gateState[i] === state) return;
    gateState[i] = state;
    const c = color(state === "next" ? "gold" : state === "done" ? "go" : "moonlit");
    const attr = gateMesh.geometry.getAttribute("color") as BufferAttribute;
    const [a, b] = gateSpans[i];
    for (let v = a; v < b; v++) attr.setXYZ(v, c.r, c.g, c.b);
    attr.needsUpdate = true;
    (sprites[i].material as SpriteMaterial).map = mapFor(i + 1, state);
    (sprites[i].material as SpriteMaterial).needsUpdate = true;
  };

  const view: View = {
    setTrack(t) {
      clearTrack();
      track = t;
      camReady = false;
      trackMesh = new Mesh(trackGeometry(t), trackMat);
      globe.add(trackMesh);
      const gates = gateGeometry(t);
      gateMesh = new Mesh(gates.geometry, solid);
      gateSpans = gates.spans;
      gateState = gates.spans.map(() => "");
      globe.add(gateMesh);
      sprites = t.gates.slice(1).map((g, i) => {
        const s = new Sprite(new SpriteMaterial({ map: mapFor(i + 1, "todo"), transparent: true }));
        const w = Math.max(t.nodes[g.node].prof.width, 0.84) / 2 + 0.16;
        s.position.set(...madd(g.floor, g.n, w + 0.62));
        s.scale.setScalar(0.62);
        globe.add(s);
        return s;
      });
      saws = t.saws.map((_, k) => {
        const m = new Mesh(sawGeometry(t, k), solid);
        globe.add(m);
        return m;
      });
      const R = t.radius;
      glass = new Mesh(new SphereGeometry(R, 64, 40), glassMat);
      glass.renderOrder = 5;
      inner = new Mesh(new SphereGeometry(R * 1.002, 48, 32), innerMat);
      inner.renderOrder = -1;
      band = new Mesh(new TorusGeometry(R, 0.05, 6, 96), bandMat);
      band.rotation.x = Math.PI / 2;
      band.renderOrder = 4;
      globe.add(inner, glass, band);
      stand = new Group();
      const cradle = new Mesh(new TorusGeometry(R * 0.58, 0.22, 8, 40), standMat);
      cradle.rotation.x = Math.PI / 2;
      cradle.position.y = -R * 0.83;
      const foot = new Mesh(new TorusGeometry(R * 0.42, 0.3, 8, 40), standMat);
      foot.rotation.x = Math.PI / 2;
      foot.position.y = -R * 1.3;
      stand.add(cradle, foot);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.5;
        const leg = new Mesh(new SphereGeometry(0.16, 6, 4), standMat);
        const from = new Vector3(Math.cos(a) * R * 0.58, -R * 0.83, Math.sin(a) * R * 0.58);
        const to = new Vector3(Math.cos(a) * R * 0.42, -R * 1.3, Math.sin(a) * R * 0.42);
        leg.position.copy(from).add(to).multiplyScalar(0.5);
        leg.scale.set(1, from.distanceTo(to) / 0.32, 1);
        leg.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
        stand.add(leg);
      }
      scene.add(stand);
    },
    relabel() {
      for (const t of numberMaps.values()) t.dispose();
      numberMaps.clear();
      gateState = gateState.map(() => "");
    },
    burst(at, kind) {
      const n = kind === "finish" ? 120 : kind === "gate" ? 40 : 18;
      const shades: PaletteName[] = kind === "fall" ? ["starlight", "seafoam"] : ["gold", "gold-hi", "seafoam", "crystal", "berry", "go"];
      for (let i = 0; i < n; i++) {
        const k = cNext;
        cNext = (cNext + 1) % confettiN;
        const u = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const sp = (kind === "finish" ? 3.2 : 2) * (0.5 + Math.random() * 0.5);
        cPos.set(at, k * 3);
        cVel.set([Math.sqrt(1 - u * u) * Math.cos(a) * sp, Math.abs(u) * sp + 1.5, Math.sqrt(1 - u * u) * Math.sin(a) * sp], k * 3);
        const c = color(shades[i % shades.length]);
        cCol.set([c.r, c.g, c.b], k * 3);
        cLife[k] = kind === "finish" ? 2.2 : 1.1;
      }
    },
    frame(sim, dt, { demo }) {
      if (!track) return;
      globe.quaternion.set(...sim.q);
      ball.position.set(...sim.p);
      const t = sim.touch;
      if (t && sim.touchAge < 0.05) {
        const v: V = sim.v;
        const w = cross(t, v);
        const sp = Math.hypot(...w);
        if (sp > 1e-5) {
          spin.setFromAxisAngle(tmpV.set(w[0] / sp, w[1] / sp, w[2] / sp), (sp / BALL) * dt);
          ball.quaternion.premultiply(spin);
        }
      }
      for (let k = 0; k < saws.length; k++) {
        const s = track.saws[k];
        const { f, n } = plank(track, k, sim.saws[k].th);
        const r = s.r;
        const m = saws[k];
        m.position.set(...s.pivot);
        const basis = [f, n, r];
        const mat = m.matrix;
        mat.makeBasis(new Vector3(...basis[0]), new Vector3(...basis[1]), new Vector3(...basis[2]));
        m.quaternion.setFromRotationMatrix(mat);
      }
      for (let i = 0; i < gateSpans.length; i++) setGate(i, i + 1 <= sim.cp ? "done" : i + 1 === sim.cp + 1 ? "next" : "todo");

      const R = track.radius;
      const world = new Vector3(...sim.p).applyQuaternion(globe.quaternion);
      const aim = world.clone().multiplyScalar(0.7);
      const portrait = width / height < 0.8;
      const dir = new Vector3(0, 0.85, 1).normalize();
      const along = aim.dot(dir);
      const outside = -along + Math.sqrt(Math.max(0, along * along - aim.lengthSq() + (R + 1.2) ** 2));
      const want = aim.clone().addScaledVector(dir, Math.max(11 + (portrait ? 3 : 0), outside));
      const k = camReady ? 1 - Math.exp(-dt / (reducedMotion ? 0.35 : 0.22)) : 1;
      camTarget.lerp(aim, k);
      camPos.lerp(want, k);
      camReady = true;
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
      near.value = camera.position.distanceTo(world) * 0.55;
      const buf = renderer.getDrawingBufferSize(tmpV2);
      const ndc = world.clone().project(camera);
      hole.value.set((ndc.x * 0.5 + 0.5) * buf.x, (ndc.y * 0.5 + 0.5) * buf.y, (1.6 * buf.y) / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(world)));

      globe.updateMatrixWorld(true);
      const toBall = world.clone().sub(camera.position);
      const d = toBall.length();
      ray.set(camera.position, toBall.normalize());
      ray.far = d - BALL * 0.9;
      const hidden = !!trackMesh && (ray.intersectObject(trackMesh, false).length > 0 || saws.some((m) => ray.intersectObject(m, false).length > 0));
      ghost.visible = hidden;
      ring.visible = hidden || demo;
      ghost.position.copy(ball.position);
      ring.position.copy(ball.position);
      ringMat.opacity = hidden ? 0.95 : 0.4;

      const down = new Vector3(0, -1, 0);
      ray.set(world, down);
      ray.far = 4;
      const hit = trackMesh ? ray.intersectObjects([trackMesh, ...saws], false)[0] : undefined;
      shadow.visible = !!hit && hit.distance > BALL * 0.5;
      if (hit && hit.face) {
        const local = globe.worldToLocal(hit.point.clone());
        const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        if (nrm.y < 0) nrm.negate();
        tmpQ.copy(globe.quaternion).invert();
        const ln = nrm.applyQuaternion(tmpQ);
        shadow.position.copy(local).addScaledVector(ln, 0.012);
        shadow.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), ln);
        const far = Math.min(1, (hit.distance - BALL) / 2.5);
        shadow.scale.setScalar(1 - far * 0.45);
        shadowMat.opacity = 0.42 * (1 - far * 0.6);
      }

      for (let i = 0; i < confettiN; i++) {
        if (cLife[i] <= 0) continue;
        cLife[i] -= dt;
        cVel[i * 3 + 1] -= 4 * dt;
        for (let a = 0; a < 3; a++) cPos[i * 3 + a] += cVel[i * 3 + a] * dt;
        if (cLife[i] <= 0) cPos.set([0, -999, 0], i * 3);
      }
      confettiGeo.getAttribute("position").needsUpdate = true;
      if (!reducedMotion) sky.rotation.y += dt * 0.004;

      const aspect = width / height;
      camera.aspect = aspect;
      camera.fov = widenFov(45, aspect);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    resize(w, h, dpr) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    },
    stats() {
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    dispose() {
      clearTrack();
      for (const t of numberMaps.values()) t.dispose();
      for (const m of [trackMat, solid, ballMat, ghostMat, ringMat, shadowMat, glassMat, innerMat, bandMat, standMat, starMat, confettiMat]) m.dispose();
      ringMat.map?.dispose();
      for (const g of [ball.geometry, outline.geometry, ghost.geometry, shadow.geometry, starGeo, confettiGeo]) g.dispose();
      (outline.material as Material).dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  return view;
}
