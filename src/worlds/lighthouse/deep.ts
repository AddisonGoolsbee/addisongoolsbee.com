import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import { box, type Body, type World } from "../../engine/physics3d";
import { faceted, hash, rock, toon, withOutline } from "../../engine/style";
import { drawGlyph, LOOP_CODE } from "../../pocket/farGlyphs";
import type { Beam } from "./beam";
import { at, DEG } from "./build";

export const BRIDGE = { bearing: 150 * DEG, from: 11.4, to: 32.6, count: 9, top: -0.25, bottom: -3.8 };
export const LAST_ROCK = at(BRIDGE.bearing, 36.2, -4.4);
export const ANSWER = at(118 * DEG, 420, 14);

export function buildBridge(world: World, beam: Beam) {
  const group = new Group();
  const reveal = beam.reveal("#cfd6ff", { vertexColors: true });
  const stones: { mesh: Mesh; body: Body | null; center: Vector3; size: [number, number, number]; yaw: number }[] = [];
  for (let i = 0; i < BRIDGE.count; i++) {
    const t = i / (BRIDGE.count - 1);
    const r = BRIDGE.from + (BRIDGE.to - BRIDGE.from) * t;
    const bend = Math.sin(t * Math.PI * 1.3) * 1.1;
    const center = at(BRIDGE.bearing + bend / r, r, BRIDGE.top + (BRIDGE.bottom - BRIDGE.top) * t);
    const size: [number, number, number] = [1.35 + hash(i, 1, 9) * 0.4, 0.34, 1.2 + hash(i, 2, 9) * 0.4];
    const yaw = hash(i, 3, 9) * Math.PI;
    const g = faceted(new BoxGeometry(...size, 1, 1, 1));
    paintStone(g, i);
    const mesh = new Mesh(g, reveal.material);
    mesh.position.copy(center);
    mesh.rotation.y = yaw;
    mesh.visible = false;
    group.add(mesh);
    stones.push({ mesh, body: null, center, size, yaw });
  }

  const solid = new Set<number>();
  return {
    group,
    reveal,
    solidCount: () => solid.size,
    update(on: boolean) {
      reveal.on.value = on ? 1 : 0;
      stones.forEach((s, i) => {
        const lit = on && beam.lit(s.center);
        s.mesh.visible = on && beam.lit(s.center, 1.8 * DEG);
        if (lit && !s.body) {
          s.body = world.add({ shape: box(...s.size), kind: "static", position: s.center.clone(), quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), s.yaw), friction: 0.9 });
          solid.add(i);
        } else if (!lit && s.body) {
          world.remove(s.body);
          s.body = null;
          solid.delete(i);
        }
      });
    },
    centers: stones.map((s) => s.center),
  };
}

function paintStone(g: BufferGeometry, seed: number) {
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const top = new Color("#e8edff");
  const side = new Color("#8a93c8");
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const c = y > 0.1 ? top : side;
    const j = 0.92 + hash(i, seed, 2) * 0.16;
    for (let k = 0; k < 3; k++) colors.set([c.r * j, c.g * j, c.b * j], (i + k) * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
}

export function buildLastRock(world: World) {
  const group = new Group();
  const g = rock(3.2, 11, 1, 0.3, 0.7);
  const body = withOutline(new Mesh(g, toon("dusk")));
  body.position.copy(LAST_ROCK).add(new Vector3(0, -2.75, 0));
  group.add(body);
  const cap = withOutline(new Mesh(faceted(new IcosahedronGeometry(2.4, 1)).scale(1, 0.18, 1), toon("muted")));
  cap.position.copy(LAST_ROCK).add(new Vector3(0, -0.43, 0));
  group.add(cap);
  world.add({ shape: box(4.2, 0.5, 4.2), kind: "static", position: LAST_ROCK.clone().add(new Vector3(0, -0.25, 0)), friction: 0.9 });
  world.add({ shape: box(3.6, 3, 3.6), kind: "static", position: LAST_ROCK.clone().add(new Vector3(0, -2, 0)) });
  const pebble = new Group();
  const black = new Mesh(faceted(new OctahedronGeometry(0.16, 0)).scale(1, 0.35, 1.2), toon("ink"));
  const shine = new Mesh(new PlaneGeometry(0.2, 0.32), new MeshBasicMaterial({ color: "#05070f" }));
  shine.rotation.x = -Math.PI / 2;
  shine.position.y = 0.06;
  pebble.add(withOutline(black), shine);
  pebble.position.copy(LAST_ROCK).add(new Vector3(0.6, 0.07, -0.4));
  const glint = new Mesh(new OctahedronGeometry(0.05, 0), new MeshBasicMaterial({ color: "#e8edff", transparent: true, blending: AdditiveBlending, depthWrite: false }));
  glint.position.copy(pebble.position).add(new Vector3(0, 0.25, 0));
  group.add(pebble, glint);
  return { group, pebble, glint };
}

const FISH = 46;

function fishGeometry() {
  const body = faceted(new OctahedronGeometry(0.5, 0)).scale(0.32, 0.5, 1);
  const tail = new BufferGeometry();
  tail.setAttribute("position", new Float32BufferAttribute([0, 0, -0.45, 0, 0.3, -0.85, 0, -0.3, -0.85, 0, 0, -0.45, 0, -0.3, -0.85, 0, 0.3, -0.85], 3));
  tail.computeVertexNormals();
  const merged = new BufferGeometry();
  const a = body.getAttribute("position").array as Float32Array;
  const b = tail.getAttribute("position").array as Float32Array;
  merged.setAttribute("position", new Float32BufferAttribute([...a, ...b], 3));
  merged.computeVertexNormals();
  return merged;
}

export function buildSea(beam: Beam) {
  const group = new Group();
  const fishReveal = beam.reveal("#a8f0dd");
  const fish = new InstancedMesh(fishGeometry(), fishReveal.material, FISH);
  fish.frustumCulled = false;
  group.add(fish);
  const school = Array.from({ length: FISH }, (_, i) => ({
    r: 13 + hash(i, 1, 1) * 18,
    y: -8 + hash(i, 2, 1) * 15,
    phase: hash(i, 3, 1) * Math.PI * 2,
    speed: (0.16 + hash(i, 4, 1) * 0.14) * (i % 5 === 0 ? -1 : 1),
    size: 0.7 + hash(i, 5, 1) * 0.9,
  }));

  const beast = beam.reveal("#2a6f88", { vertexColors: false });
  const belly = beam.reveal("#a8f0dd");
  const eyeReveal = beam.reveal("#ffcf3f");
  const leviathan = new Group();
  const segments: Mesh[] = [];
  const SEG = 9;
  for (let i = 0; i < SEG; i++) {
    const r = i === 0 ? 3.6 : 4.4 * Math.sin(((i + 1.2) / (SEG + 1)) * Math.PI) + 0.6;
    const g = faceted(new IcosahedronGeometry(1, 1)).scale(r * 1.05, r * 0.8, 3.6);
    const m = new Mesh(g, i % 2 ? belly.material : beast.material);
    if (i > 0 && i < SEG - 2) {
      const fin = new Mesh(faceted(new OctahedronGeometry(1, 0)).scale(r * 2.6, 0.18, 1.6), beast.material);
      fin.position.y = -r * 0.2;
      m.add(fin);
    }
    segments.push(m);
    leviathan.add(m);
  }
  const fluke = new Mesh(faceted(new OctahedronGeometry(1, 0)).scale(6, 0.25, 2.2), beast.material);
  segments[SEG - 1].add(fluke);
  fluke.position.z = -2.4;
  const eyeL = new Mesh(faceted(new IcosahedronGeometry(0.55, 0)), eyeReveal.material);
  const eyeR = eyeL.clone();
  eyeL.position.set(2.7, 0.9, 1.6);
  eyeR.position.set(-2.7, 0.9, 1.6);
  segments[0].add(eyeL, eyeR);
  group.add(leviathan);

  const m4 = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const look = new Vector3();
  const Y = new Vector3(0, 1, 0);
  const eyeWorld = new Vector3();
  let blink = 0;
  let open = 1;
  const PATH_R = 44;
  const pathAt = (a: number, out: Vector3, t: number) => out.set(Math.sin(a) * PATH_R, -9 + Math.sin(a * 3 + t * 0.2) * 2.5, Math.cos(a) * PATH_R);
  let angle = 2.2;

  return {
    group,
    eye: eyeWorld,
    update(on: boolean, t: number, dt: number, calm: boolean) {
      fishReveal.on.value = beast.on.value = belly.on.value = eyeReveal.on.value = on ? 1 : 0;
      group.visible = on;
      if (!on) return;
      for (let i = 0; i < FISH; i++) {
        const f = school[i];
        const a = f.phase + t * f.speed;
        p.set(Math.sin(a) * f.r, f.y + Math.sin(t * 0.7 + f.phase) * 0.8, Math.cos(a) * f.r);
        look.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(Math.sign(f.speed));
        q.setFromUnitVectors(new Vector3(0, 0, 1), look);
        q.multiply(new Quaternion().setFromAxisAngle(Y, calm ? 0 : Math.sin(t * 9 + f.phase) * 0.25));
        s.setScalar(f.size);
        fish.setMatrixAt(i, m4.compose(p, q, s));
      }
      fish.instanceMatrix.needsUpdate = true;
      angle += dt * 0.032;
      for (let i = 0; i < SEG; i++) {
        const a = angle - i * 0.105;
        pathAt(a, segments[i].position, t + i * 0.6);
        pathAt(a + 0.02, look, t + i * 0.6 - 0.06);
        segments[i].lookAt(look);
        segments[i].rotateZ(calm ? 0 : Math.sin(t * 0.8 - i * 0.5) * 0.08);
      }
      blink = Math.max(0, blink - dt);
      open += ((blink > 0 ? 0.08 : 1) - open) * Math.min(1, dt * 14);
      eyeL.scale.set(1, open, 1);
      eyeR.scale.set(1, open, 1);
      eyeL.getWorldPosition(eyeWorld);
    },
    blink() {
      blink = 0.35;
    },
  };
}

export function buildAnswer() {
  const group = new Group();
  const core = new Mesh(new IcosahedronGeometry(1.6, 0), new MeshBasicMaterial({ color: "#ffd98a", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
  core.position.copy(ANSWER);
  const halo = new Mesh(new IcosahedronGeometry(5, 1), new MeshBasicMaterial({ color: "#ffcf3f", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
  halo.position.copy(ANSWER);
  group.add(core, halo);
  return {
    group,
    set(level: number) {
      (core.material as MeshBasicMaterial).opacity = Math.min(1, level * 1.4);
      (halo.material as MeshBasicMaterial).opacity = level * 0.35;
      halo.scale.setScalar(0.6 + level * 0.8);
    },
  };
}

export function buildFilm() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const g = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  const screen = new Mesh(new PlaneGeometry(30, 18.75), material);
  screen.visible = false;
  const LOOP = 15;
  let lastFrame = -1;
  const draw = (t: number) => {
    const s = t % LOOP;
    g.fillStyle = "#1b1a16";
    g.fillRect(0, 0, 256, 160);
    const ink = "#fff5dc";
    g.fillStyle = ink;
    g.strokeStyle = ink;
    g.font = "bold 22px Fredoka, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (s < 3) {
      const n = 3 - Math.floor(s);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(128, 80, 52, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(128, 80);
      g.arc(128, 80, 52, -Math.PI / 2, -Math.PI / 2 + (s % 1) * Math.PI * 2);
      g.closePath();
      g.globalAlpha = 0.35;
      g.fill();
      g.globalAlpha = 1;
      g.font = "bold 56px Fredoka, sans-serif";
      g.fillText(String(n), 128, 84);
    } else if (s < 5.5) {
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(128, 86, 92, 30, 0, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(128, 80, 24, 0, Math.PI * 2);
      g.fill();
      const a = (s - 3) * 1.6;
      g.fillRect(128 + Math.cos(a) * 92 - 9, 86 + Math.sin(a) * 30 - 6, 18, 10);
    } else if (s < 12) {
      const k = Math.min(2, Math.floor((s - 5.5) / 2.1));
      drawGlyph(g, LOOP_CODE[k], 128, 72, 92, ink);
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(108 + i * 20, 138, i === k ? 6 : 3.5, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      g.font = "bold 34px Fredoka, sans-serif";
      g.fillText("THE END", 128, 80);
    }
    g.globalAlpha = 0.12;
    for (let i = 0; i < 5; i++) {
      const x = hash(Math.floor(t * 12), i, 3) * 256;
      g.fillRect(x, 0, 1, 160);
    }
    g.globalAlpha = 1;
    texture.needsUpdate = true;
  };
  return {
    screen,
    update(on: boolean, t: number, lens: Vector3, dir: Vector3) {
      screen.visible = on;
      material.opacity += ((on ? 0.85 + Math.sin(t * 37) * 0.06 : 0) - material.opacity) * 0.2;
      if (!on) return;
      screen.position.copy(lens).addScaledVector(dir, 72);
      screen.lookAt(lens);
      const frame = Math.floor(t * 12);
      if (frame !== lastFrame) {
        lastFrame = frame;
        draw(t);
      }
    },
  };
}
