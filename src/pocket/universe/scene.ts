import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  Sphere,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import type { ModelSpec } from "../types";
import { buildModel, disposeModel, sack, type Model } from "../ui/models";

export interface Body {
  id: string;
  model: Model;
  radius: number;
  speed: number;
  phase: number;
  tilt: number;
  node: Group;
  pos: Vector3;
  vel: Vector3;
  held: boolean;
  free: number;
  hop: number;
}

export interface UniverseEvents {
  ready(): void;
  pick(id: string, x: number, y: number): void;
  dive(level: number): void;
}

const STAR_COLORS = ["#ffcf3f", "#6fe9ff", "#ff9bd0", "#a8f0dd", "#ffb36b"];

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,230,150,0.55)");
  grad.addColorStop(1, "rgba(255,200,80,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

function starfield(count: number) {
  const pos: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(60 + Math.random() * 40);
    pos.push(v.x, v.y, v.z);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  return new Points(geo, new PointsMaterial({ color: 0xe8edff, size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.8 }));
}

function ring(radius: number) {
  const pts: number[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    pts.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pts, 3));
  return new LineLoop(geo, new LineBasicMaterial({ color: 0xa8f0dd, transparent: true, opacity: 0.16 }));
}

export function createUniverse(canvas: HTMLCanvasElement, finds: { id: string; model: string | ModelSpec }[], reduced: boolean, events: UniverseEvents) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.05, 400);
  scene.add(new HemisphereLight(0xe8edff, 0x121838, 0.7));
  const sun = new PointLight(0xfff1c9, 60, 0, 1.6);
  scene.add(sun);
  const fill = new DirectionalLight(0xa26bff, 0.6);
  const starKey = new DirectionalLight(0xffffff, 1.8);
  starKey.position.set(-3, 5, 6);
  scene.add(starKey);
  fill.position.set(-5, 6, 8);
  scene.add(fill);
  scene.add(starfield(reduced ? 300 : 900));

  const glow = glowTexture();
  const world = new Group();
  scene.add(world);
  const starMat = new MeshStandardMaterial({ color: 0xffe9a8, emissive: new Color("#ffcf3f"), emissiveIntensity: 0.75, flatShading: true, roughness: 1 });
  const star = new Mesh(new IcosahedronGeometry(1.1, 1), starMat);
  const halo = new Sprite(new SpriteMaterial({ map: glow, blending: AdditiveBlending, transparent: true, depthWrite: false, color: 0xffd36b }));
  world.add(star, halo);

  let bodies: Body[] = [];
  let rings: LineLoop[] = [];
  let level = 0;
  let born = 0;
  let pouch: Body | undefined;

  function populate() {
    bodies.forEach((b) => {
      world.remove(b.node);
      disposeModel(b.model);
    });
    rings.forEach((r) => {
      world.remove(r);
      r.geometry.dispose();
      (r.material as LineBasicMaterial).dispose();
    });
    const tint = new Color(STAR_COLORS[level % STAR_COLORS.length]);
    starMat.emissive.copy(tint);
    halo.material.color.copy(tint).lerp(new Color(0xffffff), 0.3);
    const list = [...finds, { id: "__pouch", model: "" }];
    bodies = list.map(({ id, model: spec }, i) => {
      const model = id === "__pouch" ? { root: sack() } : buildModel(spec);
      const node = new Group();
      node.add(model.root);
      node.scale.setScalar(id === "__pouch" ? 1.05 : 0.85);
      world.add(node);
      const radius = 2.7 + i * (7 / Math.max(list.length, 6));
      return {
        id,
        model,
        radius,
        speed: (reduced ? 0.25 : 0.9) / Math.pow(radius, 1.1),
        phase: i * 2.399 + level,
        tilt: Math.sin(i * 1.7 + level) * 0.18,
        node,
        pos: new Vector3(),
        vel: new Vector3(),
        held: false,
        free: 0,
        hop: 0,
      };
    });
    pouch = bodies[bodies.length - 1];
    rings = bodies.map((b) => {
      const r = ring(b.radius);
      r.rotation.x = b.tilt;
      world.add(r);
      return r;
    });
    born = performance.now();
  }

  const orbitPos = (b: Body, t: number, out = new Vector3()) => {
    const a = b.phase + t * b.speed;
    out.set(Math.cos(a) * b.radius, 0, Math.sin(a) * b.radius);
    out.applyAxisAngle(new Vector3(1, 0, 0), b.tilt);
    return out;
  };

  const view = { yaw: 0.5, pitch: 0.42, dist: reduced ? 15 : 46, vyaw: reduced ? 0 : 0.05, vpitch: 0 };
  const goal = { dist: 15 };
  let diving: { from: number; start: number; target: Vector3 } | undefined;
  let size = new Vector2();
  let frame = 0;
  let last = performance.now();
  let elapsed = 0;
  const ray = new Raycaster();
  const ndc = new Vector2();
  const tmp = new Vector3();
  const plane = { normal: new Vector3(), point: new Vector3() };

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === size.x && h === size.y) return;
    size = new Vector2(w, h);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 68 : 50;
    camera.updateProjectionMatrix();
  }

  function placeCamera(focus: Vector3) {
    const cp = Math.cos(view.pitch);
    camera.position.set(Math.sin(view.yaw) * cp * view.dist, Math.sin(view.pitch) * view.dist, Math.cos(view.yaw) * cp * view.dist).add(focus);
    camera.lookAt(focus);
  }

  function step(dt: number) {
    elapsed += dt;
    const age = (performance.now() - born) / 1000;
    const ignite = reduced ? 1 : Math.min(age / 1.4, 1);
    const pop = ignite < 1 ? 1 + Math.sin(ignite * Math.PI) * 0.35 - (1 - ignite) * 0.9 : 1;
    star.scale.setScalar(Math.max(pop, 0.01) * (1 + Math.sin(elapsed * 2.2) * 0.03));
    halo.scale.setScalar(Math.max(pop, 0.01) * (7 + Math.sin(elapsed * 1.3) * 0.4 + (ignite < 1 ? (1 - ignite) * 22 : 0)));
    star.rotation.y += dt * 0.2;
    for (const b of bodies) {
      const target = orbitPos(b, elapsed, tmp);
      if (!b.held && b.free > 0) {
        b.free = Math.max(b.free - dt, 0);
        b.vel.addScaledVector(target.clone().sub(b.pos).multiplyScalar(4), dt).multiplyScalar(Math.exp(-dt * 1.2));
        b.pos.addScaledVector(b.vel, dt);
      } else if (!b.held) b.pos.lerp(target, 1 - Math.exp(-dt * 8));
      const appear = reduced ? 1 : Math.min(Math.max((age - 0.6 - bodies.indexOf(b) * 0.08) / 0.5, 0), 1);
      b.hop = Math.max(b.hop - dt * 2.2, 0);
      const s = appear * (1 + Math.sin(b.hop * Math.PI * 3) * b.hop * 0.5);
      b.node.position.copy(b.pos);
      b.model.root.scale.setScalar(Math.max(s, 0.001));
      if (b.model.sway) {
        b.node.quaternion.copy(camera.quaternion);
        b.model.root.rotation.y = Math.sin(elapsed * 0.9 + b.phase) * 0.6;
      } else b.model.root.rotation.y += dt * 0.8;
      b.model.tick?.(elapsed);
    }
    if (diving) {
      const k = Math.min((performance.now() - diving.start) / 1300, 1);
      const e = k * k * (3 - 2 * k);
      view.dist = diving.from + (0.4 - diving.from) * e;
      placeCamera(tmp.copy(diving.target).multiplyScalar(e));
      if (k >= 1) {
        diving = undefined;
        level++;
        populate();
        view.dist = 40;
        events.dive(level);
      }
      return;
    }
    view.yaw += view.vyaw * dt;
    view.vyaw *= Math.exp(-dt * 0.6);
    if (!dragging && !reduced) view.vyaw += (0.05 - view.vyaw) * dt * 0.5;
    view.pitch = Math.max(-1.3, Math.min(1.3, view.pitch + view.vpitch * dt));
    view.vpitch *= Math.exp(-dt * 3);
    view.dist += (goal.dist - view.dist) * (1 - Math.exp(-dt * (age < 2.5 ? 1.6 : 6)));
    placeCamera(new Vector3());
  }

  let readySent = false;
  function loop(t: number) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    resize();
    step(dt);
    renderer.render(scene, camera);
    if (!readySent) {
      readySent = true;
      events.ready();
    }
  }

  function hit(x: number, y: number) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best: Body | undefined;
    let bestD = Infinity;
    for (const b of bodies) {
      const sphere = new Sphere(b.pos.clone(), b.id === "__pouch" ? 0.9 : 0.75);
      const p = ray.ray.intersectSphere(sphere, tmp);
      if (p) {
        const d = p.distanceTo(camera.position);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
    }
    return best;
  }

  let dragging = false;
  let grabbed: Body | undefined;
  let lastPointer = { x: 0, y: 0, t: 0 };
  let downAt = { x: 0, y: 0, t: 0 };
  let moved = false;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;

  function pointOnPlane(x: number, y: number) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const denom = plane.normal.dot(ray.ray.direction);
    const d = plane.point.clone().sub(ray.ray.origin).dot(plane.normal) / denom;
    return ray.ray.origin.clone().addScaledVector(ray.ray.direction, d);
  }

  function down(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
      dragging = false;
      return;
    }
    downAt = lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() };
    moved = false;
    if (diving) return;
    grabbed = hit(e.clientX, e.clientY);
    if (grabbed) {
      camera.getWorldDirection(plane.normal);
      plane.point.copy(grabbed.pos);
      grabbed.held = true;
      grabbed.vel.set(0, 0, 0);
    } else dragging = true;
  }

  function move(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) {
      canvas.style.cursor = hit(e.clientX, e.clientY) ? "grab" : "";
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) goal.dist = Math.max(5, Math.min(30, goal.dist * (pinch / d)));
      pinch = d;
      return;
    }
    const now = performance.now();
    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;
    const dt = Math.max((now - lastPointer.t) / 1000, 0.008);
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) moved = true;
    if (grabbed && moved) {
      const p = pointOnPlane(e.clientX, e.clientY);
      grabbed.vel.copy(p).sub(grabbed.pos).divideScalar(dt);
      grabbed.pos.copy(p);
      canvas.style.cursor = "grabbing";
    } else if (dragging) {
      view.vyaw = (-dx / size.x) * 3.2 / dt * 0.25;
      view.vpitch = (dy / size.y) * 2.4 / dt * 0.25;
      view.yaw -= (dx / size.x) * 3.2;
      view.pitch = Math.max(-1.3, Math.min(1.3, view.pitch + (dy / size.y) * 2.4));
    }
    lastPointer = { x: e.clientX, y: e.clientY, t: now };
  }

  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size) return;
    pinch = 0;
    dragging = false;
    if (!grabbed) return;
    const b = grabbed;
    grabbed = undefined;
    b.held = false;
    canvas.style.cursor = "";
    if (!moved) {
      b.hop = 1;
      if (b.id === "__pouch") {
        diving = { from: view.dist, start: performance.now(), target: b.pos.clone() };
        b.vel.set(0, 0, 0);
      } else events.pick(b.id, e.clientX, e.clientY);
      return;
    }
    if (b.vel.length() > 40) b.vel.setLength(40);
    b.free = 6;
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    goal.dist = Math.max(5, Math.min(30, goal.dist * Math.exp(e.deltaY * 0.0012)));
  }

  function project(id: string) {
    const b = bodies.find((x) => x.id === id);
    if (!b) return undefined;
    const p = b.pos.clone().project(camera);
    return { x: ((p.x + 1) / 2) * size.x, y: ((1 - p.y) / 2) * size.y };
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  populate();
  frame = requestAnimationFrame(loop);

  return {
    project,
    level: () => level,
    count: () => bodies.length,
    dive() {
      if (pouch && !diving) diving = { from: view.dist, start: performance.now(), target: pouch.pos.clone() };
    },
    dispose() {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      bodies.forEach((b) => disposeModel(b.model));
      scene.traverse((o: Object3D) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      glow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
