import {
  type BufferGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { color, disposeTree, moonlight } from "../engine/style";
import { assemble, part, rgb } from "../engine/style/shapes";
import { showSecretMessage } from "../utils/handlers";
import { fanfare, LANDS } from "./fanfare";
import { sparkleGeometry } from "./models";
import type { Trophy } from "./registry";

export const MOMENT = { in: LANDS, hold: 2.4, out: 0.7, calm: 2.6, fade: 0.35 };
export const ADDED = "Added to trophy room";

const SPARKS = 48;
const SIZE = 1.45;
const LIFT = 0.12;
const SPARK_TINTS = ["gold", "gold-hi", "cream", "starlight", "moon"];

const backOut = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
const cubicIn = (k: number) => k * k * k;
const clamp = (k: number) => Math.min(1, Math.max(0, k));

function overlay(trophy: Trophy) {
  const root = document.createElement("div");
  root.dataset.testid = "trophy-moment";
  root.dataset.trophy = trophy.id;
  root.dataset.phase = "in";
  root.setAttribute("aria-hidden", "true");
  root.className = "fixed inset-0 z-[2400] pointer-events-none select-none";
  const dim = document.createElement("div");
  dim.className = "absolute inset-0 bg-space";
  dim.style.opacity = "0";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 w-full h-full block";
  const label = document.createElement("div");
  label.className = "absolute inset-x-0 bottom-[16%] sm:bottom-[11%] flex flex-col items-center text-center px-6";
  label.style.opacity = "0";
  const name = document.createElement("p");
  name.dataset.testid = "trophy-moment-name";
  name.className = "font-display font-semibold text-starlight text-[1.7rem] sm:text-[2.2rem] leading-tight";
  name.textContent = trophy.name;
  const blurb = document.createElement("p");
  blurb.className = "mt-1 text-starlight/75 text-sm sm:text-base";
  blurb.textContent = trophy.blurb;
  label.append(name, blurb);
  root.append(dim, canvas, label);
  document.body.appendChild(root);
  return { root, dim, canvas, label };
}

function sparkles(shape: BufferGeometry) {
  const mesh = new InstancedMesh(assemble([part(shape, [1, 1, 1], { jitter: 0 })]), new MeshBasicMaterial({ vertexColors: true }), SPARKS);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const tint = new Color();
  const state = Array.from({ length: SPARKS }, (_, i) => {
    const [r, g, b] = rgb(SPARK_TINTS[i % SPARK_TINTS.length]);
    mesh.setColorAt(i, tint.setRGB(r, g, b));
    return { p: new Vector3(), v: new Vector3(), spin: 0, size: 0, life: 0, age: 1 };
  });
  mesh.count = SPARKS;
  const dummy = new Object3D();
  const burst = (from: Vector3, count: number, speed: number) => {
    let made = 0;
    for (const s of state) {
      if (made >= count) break;
      if (s.age < s.life) continue;
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      s.p.copy(from);
      s.v.set(Math.cos(a) * r, u * 0.8 + 0.25, Math.sin(a) * r * 0.5).multiplyScalar(speed * (0.45 + Math.random() * 0.75));
      s.spin = (Math.random() - 0.5) * 9;
      s.size = 0.012 + Math.random() * 0.022;
      s.life = 0.7 + Math.random() * 0.8;
      s.age = 0;
      made++;
    }
  };
  const update = (dt: number) => {
    state.forEach((s, i) => {
      s.age += dt;
      const k = s.age / s.life;
      if (k >= 1) {
        dummy.scale.setScalar(0);
      } else {
        s.v.multiplyScalar(Math.exp(-2.6 * dt));
        s.v.y -= 0.9 * dt;
        s.p.addScaledVector(s.v, dt);
        dummy.position.copy(s.p);
        dummy.rotation.set(0, 0, s.spin * s.age);
        dummy.scale.setScalar(s.size * Math.sin(Math.PI * Math.min(1, k * 1.15)));
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh, burst, update };
}

export async function celebrate(trophy: Trophy) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const model = await trophy.model();
  const { root, dim, canvas, label } = overlay(trophy);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.05, 60);
  camera.position.set(0, 0.12, 3.1);
  camera.lookAt(0, 0.08, 0);
  moonlight(scene, { sun: 1.6, sky: 1.1 });
  const sweep = new DirectionalLight(color("cream"), 0);
  scene.add(sweep);
  const holder = new Group();
  const inner = new Group();
  inner.add(model.root);
  model.root.position.y = -0.3;
  holder.add(inner);
  scene.add(holder);
  const sparks = sparkles(model.spark?.() ?? sparkleGeometry());
  scene.add(sparks.mesh);

  const resize = () => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 46 : 32;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener("resize", resize);
  if (!calm) fanfare();

  const total = calm ? MOMENT.calm : MOMENT.in + MOMENT.hold + MOMENT.out;
  const leaveAt = calm ? MOMENT.calm - MOMENT.fade : MOMENT.in + MOMENT.hold;
  let t = 0;
  let last = 0;
  let burst = false;
  let told = false;
  let raf = 0;
  const pose = (t: number) => {
    if (calm) {
      const k = Math.min(clamp(t / MOMENT.fade), clamp((MOMENT.calm - t) / MOMENT.fade));
      canvas.style.opacity = label.style.opacity = String(k);
      dim.style.opacity = String(k * 0.5);
      holder.position.set(0, LIFT, 0);
      holder.scale.setScalar(SIZE);
      inner.rotation.set(0, 0.5, 0);
      sweep.intensity = 0;
      model.tick(99);
      return;
    }
    const k = clamp(t / MOMENT.in);
    const out = clamp((t - leaveAt) / MOMENT.out);
    const e = backOut(k);
    const o = cubicIn(out);
    holder.position.set(-1.6 * (1 - e) + 2.4 * o, LIFT - 1.1 * (1 - e) + 1.6 * o, -9 * (1 - e) - 1.5 * o);
    holder.scale.setScalar(SIZE * (0.2 + 0.8 * e) * (1 - 0.85 * o));
    const settle = t - MOMENT.in;
    const wobble = settle > 0 ? Math.exp(-settle * 3.2) * Math.sin(settle * 13) * 0.12 : 0;
    inner.rotation.set(0.25 * (1 - e) + wobble * 0.4, -Math.PI * 4 * (1 - e) + (settle > 0 ? 0.45 * Math.sin(settle * 1.4) : 0) + o * 5, wobble);
    const squash = settle > 0 ? 1 + Math.exp(-settle * 6) * Math.sin(settle * 18) * 0.09 : 1;
    inner.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    const s = clamp(settle / MOMENT.hold);
    const a = -1.2 + s * 2.6;
    sweep.position.set(Math.sin(a) * 3, 1.4, Math.cos(a) * 3);
    sweep.intensity = settle > 0 ? 2.4 * Math.sin(Math.PI * s) : 0;
    dim.style.opacity = String(0.5 * Math.min(clamp(t / 0.35), 1 - out));
    label.style.opacity = String(Math.min(clamp((settle - 0.1) / 0.3), 1 - clamp(out * 3)));
    label.style.transform = `scale(${0.6 + 0.4 * backOut(clamp((settle - 0.1) / 0.45))})`;
    model.tick(t);
  };

  await new Promise<void>((done) => {
    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      t += dt;
      if (!calm && !burst && t >= MOMENT.in * 0.92) {
        burst = true;
        sparks.burst(new Vector3(0, LIFT, 0.2), SPARKS, 2.6);
      }
      if (!calm && t > MOMENT.in + 0.4 && t < leaveAt && Math.random() < dt * 5) sparks.burst(new Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.4) * 0.8, 0.3), 1, 0.3);
      if (!told && t >= leaveAt) {
        told = true;
        root.dataset.phase = "out";
        showSecretMessage(ADDED, 3000);
      } else if (!told && t >= MOMENT.in) root.dataset.phase = "hold";
      pose(t);
      sparks.update(calm ? 0 : dt);
      renderer.render(scene, camera);
      if (t >= total) return done();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
  cancelAnimationFrame(raf);
  removeEventListener("resize", resize);
  disposeTree(scene);
  renderer.dispose();
  renderer.forceContextLoss();
  root.remove();
}
