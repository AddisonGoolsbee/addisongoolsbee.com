import { DirectionalLight, HemisphereLight, MeshBasicMaterial, PerspectiveCamera, Scene, Vector2, WebGLRenderer } from "three";
import { pocket } from "..";
import { reducedMotion, setThumbs, thumbs } from "../live";
import type { ModelSpec } from "../types";
import { buildModel, disposeModel, type Model } from "./models";

export interface ViewOptions {
  spin?: number;
  pop?: number;
  clip?: () => HTMLElement | undefined;
  tilt?: number;
  ghost?: boolean;
}

interface View extends ViewOptions {
  el: HTMLElement;
  model: Model;
  angle: number;
}

let host: HTMLElement | undefined;
let canvas: HTMLCanvasElement | undefined;
let renderer: WebGLRenderer | undefined;
let scene: Scene | undefined;
let camera: PerspectiveCamera | undefined;
let ghost: MeshBasicMaterial | undefined;
let frame = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
let last = 0;
const views = new Set<View>();
const scratch = new Vector2();
const queue: string[] = [];

export const setStageHost = (el: HTMLElement) => (host = el);

function boot() {
  clearTimeout(idle);
  idle = undefined;
  if (renderer || !host) return;
  canvas = document.createElement("canvas");
  canvas.className = "pk-stage";
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.testid = "pocket-stage";
  host.append(canvas);
  renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setScissorTest(true);
  renderer.setClearColor(0x000000, 0);
  scene = new Scene();
  scene.add(new HemisphereLight(0xe8edff, 0x303f6f, 1.6));
  const key = new DirectionalLight(0xfff1c9, 2.4);
  key.position.set(-2, 3, 4);
  const rim = new DirectionalLight(0x2fc6b3, 1.4);
  rim.position.set(3, -1, -2);
  scene.add(key, rim);
  camera = new PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0, 3.9);
  ghost = new MeshBasicMaterial({ color: 0xe8edff, wireframe: true, transparent: true, opacity: 0.22, depthWrite: false });
  last = performance.now();
  frame = requestAnimationFrame(loop);
}

function shutdown() {
  idle = undefined;
  cancelAnimationFrame(frame);
  frame = 0;
  ghost?.dispose();
  ghost = undefined;
  renderer?.dispose();
  renderer?.forceContextLoss();
  canvas?.remove();
  renderer = undefined;
  canvas = undefined;
  scene = undefined;
  camera = undefined;
}

function settle() {
  if (views.size || queue.length) {
    clearTimeout(idle);
    idle = undefined;
  } else idle ??= setTimeout(shutdown, 1500);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const size = renderer!.getSize(scratch);
  if (size.x !== w || size.y !== h) renderer!.setSize(w, h, true);
}

function draw(model: Model, x: number, y: number, w: number, h: number, angle: number, tilt: number, pop: number) {
  const r = renderer!;
  const vh = window.innerHeight;
  r.setViewport(x, vh - y - h, w, h);
  camera!.aspect = w / h;
  camera!.updateProjectionMatrix();
  model.root.rotation.y = model.sway ? Math.sin(angle) * 0.6 : angle;
  model.root.rotation.x = tilt;
  model.root.scale.setScalar(pop);
  scene!.add(model.root);
  r.render(scene!, camera!);
  scene!.remove(model.root);
}

function loop(t: number) {
  frame = requestAnimationFrame(loop);
  const dt = Math.min((t - last) / 1000, 0.05);
  last = t;
  resize();
  const r = renderer!;
  const still = reducedMotion();
  r.setScissor(0, 0, window.innerWidth, window.innerHeight);
  r.clear();
  const vh = window.innerHeight;
  for (const v of views) {
    const box = v.el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    let x0 = box.left;
    let y0 = box.top;
    let x1 = box.right;
    let y1 = box.bottom;
    const clip = v.clip?.()?.getBoundingClientRect();
    if (clip) {
      x0 = Math.max(x0, clip.left);
      y0 = Math.max(y0, clip.top);
      x1 = Math.min(x1, clip.right);
      y1 = Math.min(y1, clip.bottom);
    }
    if (x1 - x0 < 1 || y1 - y0 < 1 || y1 < 0 || y0 > vh) continue;
    if (!still) v.angle += dt * (v.spin ?? 0.7);
    v.model.tick?.(still ? 0 : t / 1000);
    r.setScissor(x0, vh - y1, x1 - x0, y1 - y0);
    scene!.overrideMaterial = v.ghost ? ghost! : null;
    draw(v.model, box.left, box.top, box.width, box.height, v.angle, v.tilt ?? 0.18, v.pop ?? 1);
  }
  scene!.overrideMaterial = null;
  while (queue.length) snap(queue.shift()!);
  settle();
}

function snap(id: string) {
  const size = 96;
  const model = buildModel(pocket.item(id)!.model);
  const r = renderer!;
  r.setScissor(0, window.innerHeight - size, size, size);
  r.clear();
  draw(model, 0, 0, size, size, 0.6, 0.2, 1);
  const out = document.createElement("canvas");
  const dpr = r.getPixelRatio();
  out.width = out.height = size * dpr;
  out.getContext("2d")!.drawImage(canvas!, 0, 0, size * dpr, size * dpr, 0, 0, size * dpr, size * dpr);
  r.clear();
  disposeModel(model);
  setThumbs((all) => ({ ...all, [id]: out.toDataURL("image/png") }));
}

export function thumb(id: string) {
  if (thumbs()[id] || queue.includes(id)) return;
  queue.push(id);
  boot();
}

export const addView = (el: HTMLElement, id: string, opts: ViewOptions = {}) => addModel(el, pocket.item(id)!.model, opts);

export function addModel(el: HTMLElement, model: string | ModelSpec, opts: ViewOptions = {}) {
  const view: View = { el, model: buildModel(model), angle: Math.random() * Math.PI * 2, ...opts };
  views.add(view);
  boot();
  return {
    set(next: ViewOptions) {
      Object.assign(view, next);
    },
    remove() {
      views.delete(view);
      disposeModel(view.model);
      settle();
    },
  };
}
