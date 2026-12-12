import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  BufferGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { color, faceted, paint, rock, stars, toon, withOutline } from "../../engine/style";
import { BUBBLE, CAP, COIN, DROP_AT, R_NECK, R_WALL, R_WATER, SIDES, Z_BASE, Z_CAP, Z_WET, radial, standing } from "./layout";
import { PROFILE } from "./physics";

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function label() {
  const tex = canvasTexture(2048, 512, (g) => {
    g.clearRect(0, 0, 2048, 512);
    g.fillStyle = "rgba(17, 94, 89, 0.9)";
    g.fillRect(0, 40, 2048, 432);
    g.fillStyle = "#fff5dc";
    g.fillRect(0, 60, 2048, 6);
    g.fillRect(0, 446, 2048, 6);
    g.textAlign = "center";
    g.font = "700 190px Fredoka, sans-serif";
    g.fillText("PERIGEE", 620, 260);
    g.font = "600 70px Fredoka, sans-serif";
    g.fillText("SPRING  WATER", 620, 350);
    g.font = "500 44px Nunito, sans-serif";
    g.fillText("5 GAL  ·  18.9 L  ·  BOTTLED IN LOW ORBIT", 620, 420);
    g.textAlign = "left";
    g.font = "600 40px Nunito, sans-serif";
    const small = [
      "Keep out of direct starlight.",
      "Do not spin.",
      "Contents may be larger than they appear.",
      "If lost, return to the end of the universe.",
    ];
    small.forEach((line, i) => g.fillText(line, 1300, 150 + i * 70));
    g.fillStyle = "#ffcf3f";
    g.beginPath();
    g.arc(1200, 256, 34, 0, Math.PI * 2);
    g.fill();
  });
  const m = new MeshBasicMaterial({ map: tex, transparent: true, side: DoubleSide, depthWrite: false, opacity: 0.85 });
  const g = new CylinderGeometry(R_WALL + 0.08, R_WALL + 0.08, 9, 64, 1, true, Math.PI * 0.55, Math.PI * 1.6);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, -2);
  return new Mesh(g, m);
}

function baseMark() {
  const tex = canvasTexture(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    g.translate(512, 0);
    g.scale(-1, 1);
    g.strokeStyle = "rgba(255,253,246,0.7)";
    g.fillStyle = "rgba(255,253,246,0.7)";
    g.lineWidth = 26;
    g.lineJoin = "round";
    const pts = [0, 1, 2].map((i) => [256 + Math.sin((i / 3) * Math.PI * 2) * 170, 270 - Math.cos((i / 3) * Math.PI * 2) * 170]);
    for (let i = 0; i < 3; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % 3];
      g.beginPath();
      g.moveTo(ax + (bx - ax) * 0.18, ay + (by - ay) * 0.18);
      g.lineTo(ax + (bx - ax) * 0.72, ay + (by - ay) * 0.72);
      g.stroke();
      const hx = ax + (bx - ax) * 0.82;
      const hy = ay + (by - ay) * 0.82;
      const nx = -(by - ay) * 0.12;
      const ny = (bx - ax) * 0.12;
      g.beginPath();
      g.moveTo(hx + (bx - ax) * 0.1, hy + (by - ay) * 0.1);
      g.lineTo(hx - (bx - ax) * 0.08 + nx, hy - (by - ay) * 0.08 + ny);
      g.lineTo(hx - (bx - ax) * 0.08 - nx, hy - (by - ay) * 0.08 - ny);
      g.fill();
    }
    g.font = "700 120px Fredoka, sans-serif";
    g.textAlign = "center";
    g.fillText("7", 256, 320);
    g.font = "700 64px Fredoka, sans-serif";
    g.fillText("PC", 256, 480);
  });
  const mark = new Mesh(new CylinderGeometry(6, 6, 0.02, 32), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  mark.rotation.x = Math.PI / 2;
  mark.position.z = Z_BASE - 0.02;
  return mark;
}

function shell() {
  const group = new Group();
  const lathe = new LatheGeometry(
    PROFILE.map(([r, z]) => new Vector2(r + 0.06, z)),
    48,
  );
  lathe.rotateX(Math.PI / 2);
  const flat = faceted(lathe);
  const near = color("#9fd6ee");
  const far = color("#e6f7fb");
  paint(flat, near, 0.05, (c) => near.clone().lerp(far, Math.min(1, Math.max(0, (c.z - Z_BASE) / (Z_CAP - Z_BASE)))));
  const skin = new Mesh(flat, toon("#ffffff", { transparent: true, emissive: "#14506a", vertexColors: true }));
  const sm = skin.material as Material & { opacity: number; side: number };
  sm.opacity = 0.66;
  sm.side = DoubleSide;
  sm.depthWrite = false;
  skin.renderOrder = 3;
  group.add(skin);
  const ribMat = toon("#d9f4fb", { transparent: true });
  ribMat.opacity = 0.5;
  ribMat.depthWrite = false;
  for (const z of [-17, -9.5, 5.5, 9.5]) {
    const rib = new Mesh(new TorusGeometry(R_WALL + 0.1, 0.35, 5, 48), ribMat);
    rib.position.z = z;
    group.add(rib);
  }
  const ring = new Mesh(new TorusGeometry(R_NECK + 0.55, 0.3, 5, 24), toon("#7fbfd6"));
  ring.position.z = Z_CAP - 1.4;
  group.add(ring);
  group.add(label(), baseMark());
  return group;
}

export function water() {
  const rv = R_WATER / Math.cos(Math.PI / SIDES);
  const length = Z_WET - Z_BASE;
  const g = new CylinderGeometry(rv, rv, length, SIDES, 14, true, -Math.PI / SIDES, Math.PI * 2).toNonIndexed();
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, (Z_BASE + Z_WET) / 2);
  const deepC = color("#1b7f99");
  const lightC = color("#5fd4d6");
  const crest = color("#bff3ea");
  paint(g, deepC, 0.05, (c) => {
    const phi = Math.atan2(c.x, -c.y);
    const w = Math.min(1, Math.max(0, 0.5 + 0.32 * Math.sin(phi * 3 + c.z * 0.21) + 0.22 * Math.sin(phi * 7 - c.z * 0.53 + 1.3) + 0.14 * Math.sin(c.z * 0.9 + phi * 11.3)));
    const out = deepC.clone().lerp(lightC, w);
    return w > 0.86 ? out.lerp(crest, 0.6) : out;
  });
  g.computeVertexNormals();
  const base = Float32Array.from(g.getAttribute("position").array as Float32Array);
  const m = toon("#ffffff", { vertexColors: true, transparent: true });
  m.opacity = 0.8;
  m.side = DoubleSide;
  const mesh = new Mesh(g, m);
  mesh.renderOrder = 2;
  const deepGeo = new CylinderGeometry(R_WALL - 0.05, R_WALL - 0.05, length, SIDES, 1, true).toNonIndexed();
  deepGeo.rotateX(Math.PI / 2);
  deepGeo.translate(0, 0, (Z_BASE + Z_WET) / 2);
  const deep = new Mesh(deepGeo, new MeshBasicMaterial({ color: color("#0c4f66"), transparent: true, opacity: 0.35, side: DoubleSide, depthWrite: false }));
  deep.renderOrder = 1;
  const p = new Vector3();
  const dimples: { at: Vector3; depth: number }[] = [];
  const update = (t: number, calm: boolean) => {
    const pos = g.getAttribute("position") as BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      p.set(base[i], base[i + 1], base[i + 2]);
      const phi = Math.atan2(p.x, -p.y);
      let d = calm ? 0 : Math.sin(phi * 5 + t * 1.3 + p.z * 0.35) * 0.09 + Math.sin(p.z * 0.8 - t * 1.9) * 0.06;
      for (const dim of dimples) {
        const dist = dim.at.distanceTo(p);
        if (dist < 3.2) d += dim.depth * (1 - dist / 3.2) ** 2;
      }
      const k = 1 + d / R_WATER;
      arr[i] = base[i] * k;
      arr[i + 1] = base[i + 1] * k;
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
  return { mesh, deep, update, dimples };
}

function bubbleMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        vec3 film = 0.5 + 0.5 * cos(6.2831 * (f * 1.4 + uTime * 0.07 + vec3(0.0, 0.33, 0.67)));
        gl_FragColor = vec4(film * (0.25 + 0.9 * f), 0.25 + 0.6 * f);
      }`,
  });
}

export function bubbleMesh(material: ShaderMaterial) {
  return new Mesh(new IcosahedronGeometry(BUBBLE.radius, 2), material);
}

function fizz() {
  const n = 160;
  const pos = new Float32Array(n * 3);
  const seeds = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) seeds.set([Math.random() * Math.PI * 2, Z_BASE + 2 + Math.random() * (Z_WET - Z_BASE - 4), Math.random()], i * 3);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  const points = new Points(g, new PointsMaterial({ color: color("seafoam"), size: 0.14, transparent: true, opacity: 0.7, depthWrite: false }));
  points.frustumCulled = false;
  const update = (t: number) => {
    for (let i = 0; i < n; i++) {
      const phi = seeds[i * 3];
      const z = seeds[i * 3 + 1];
      const life = (t * 0.12 + seeds[i * 3 + 2]) % 1;
      const r = R_WALL - 0.3 - life * (R_WALL - R_WATER - 0.1);
      pos.set([Math.sin(phi) * r, -Math.cos(phi) * r, z + Math.sin(life * 9 + phi) * 0.2], i * 3);
    }
    g.getAttribute("position").needsUpdate = true;
  };
  return { points, update };
}

function capModel() {
  const group = new Group();
  const disc = withOutline(new Mesh(faceted(new CylinderGeometry(CAP.radius, CAP.radius, CAP.thick, 24)), toon("#2f6fb3")));
  disc.rotation.x = Math.PI / 2;
  group.add(disc);
  const ribMat = toon("#3f82c9");
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rib = withOutline(new Mesh(faceted(new CylinderGeometry(0.16, 0.16, 2.4, 6)), ribMat));
    rib.rotation.z = a;
    rib.position.set(Math.cos(a + Math.PI / 2) * 1.6, Math.sin(a + Math.PI / 2) * 1.6, -CAP.thick / 2 - 0.1);
    group.add(rib);
  }
  const hub = withOutline(new Mesh(faceted(new CylinderGeometry(0.55, 0.55, 0.5, 10)), ribMat));
  hub.rotation.x = Math.PI / 2;
  hub.position.z = -CAP.thick / 2 - 0.1;
  group.add(hub);
  const decal = canvasTexture(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    g.translate(512, 0);
    g.scale(-1, 1);
    g.strokeStyle = "rgba(255,245,220,0.85)";
    g.fillStyle = "rgba(255,245,220,0.85)";
    g.lineWidth = 22;
    g.lineCap = "round";
    g.beginPath();
    g.arc(256, 256, 190, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    const end = Math.PI * 1.15;
    const ex = 256 + Math.cos(end) * 190;
    const ey = 256 + Math.sin(end) * 190;
    g.beginPath();
    g.moveTo(ex - 40, ey - 10);
    g.lineTo(ex + 18, ey + 46);
    g.lineTo(ex + 34, ey - 34);
    g.closePath();
    g.fill();
    g.font = "700 96px Fredoka, sans-serif";
    g.textAlign = "center";
    g.fillText("OPEN", 256, 150);
  });
  const face = new Mesh(new CylinderGeometry(CAP.radius * 0.96, CAP.radius * 0.96, 0.02, 32), new MeshBasicMaterial({ map: decal, transparent: true, depthWrite: false }));
  face.rotation.x = -Math.PI / 2;
  face.position.z = -CAP.thick / 2 - 0.02;
  group.add(face);
  return { group, disc };
}

function outside() {
  const group = new Group();
  group.add(stars(1400, 180, 7));
  const moon = withOutline(new Mesh(paint(rock(22, 3, 2, 0.12, 1), "moon", 0.08), toon("#ffffff", { vertexColors: true })));
  moon.position.set(0, 120, 30);
  group.add(moon);
  const far = withOutline(new Mesh(paint(rock(6, 9, 1, 0.2, 1), "dusk", 0.12), toon("#ffffff", { vertexColors: true })));
  far.position.set(-90, -60, -40);
  group.add(far);
  return group;
}

export function dropModel() {
  const group = new Group();
  const core = new Mesh(new IcosahedronGeometry(0.28, 2), toon("crystal", { emissive: "#1d9a8f" }));
  group.add(core);
  const glint = new Mesh(new IcosahedronGeometry(0.42, 1), new MeshBasicMaterial({ color: color("cream"), transparent: true, opacity: 0.18, depthWrite: false, blending: AdditiveBlending }));
  group.add(glint);
  group.position.copy(DROP_AT);
  return group;
}

export function coinModel() {
  const coin = withOutline(new Mesh(faceted(new CylinderGeometry(0.9, 0.9, 0.16, 16)), toon("#d9a35b")));
  const at = radial(COIN.phi, R_WALL - 0.1, COIN.z);
  coin.position.copy(at);
  coin.quaternion.copy(standing(COIN.phi));
  coin.rotateZ(0.12);
  return coin;
}

export function grain(seed: number) {
  return withOutline(new Mesh(paint(rock(0.45 + (seed % 3) * 0.12, seed, 0, 0.3, 0.9), "#e8d6a8", 0.1), toon("#ffffff", { vertexColors: true })));
}

export function flake() {
  const g = faceted(new CylinderGeometry(1.2, 1.2, 0.08, 7, 1, false, 0, Math.PI * 1.3));
  return withOutline(new Mesh(paint(g, "#cfe8f2", 0.05), toon("#ffffff", { vertexColors: true })));
}

export function buildScene() {
  const root = new Group();
  const space = outside();
  const jug = shell();
  const sea = water();
  const foam = fizz();
  const cap = capModel();
  const bubble = bubbleMaterial();
  const glow = new Mesh(new CylinderGeometry(R_NECK + 0.4, R_NECK + 0.4, 0.02, 24), new MeshBasicMaterial({ color: color("#ffd98a"), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  glow.rotation.x = Math.PI / 2;
  glow.position.z = Z_CAP - 0.1;
  root.add(jug, sea.mesh, sea.deep, foam.points, cap.group, glow);
  return { root, space, sea, foam, cap, bubble, glow };
}
