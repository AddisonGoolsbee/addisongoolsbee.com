import { PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, type Object3D } from "three";
import { CharacterController, Grabber, World, type Body, type ControllerOptions, type GravityField } from "../physics3d";
import { Controls, Look, bindLook, createTouchControls } from "../look";
import { createInteract, type Source } from "../interact";
import { createRenderer, disposeShared, disposeTree, fit } from "../style";
import { createWorldAudio } from "../audio";

export interface Carry {
  update(dt: number): void;
  dispose(): void;
}

export interface RigOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  gravity: GravityField[];
  feet: Vector3;
  up?: Vector3;
  forward?: Vector3;
  yaw?: number;
  pitch?: number;
  fov?: number;
  far?: number;
  reduced: boolean;
  character?: Partial<Omit<ControllerOptions, "position">>;
  carry?: (scene: Scene, camera: PerspectiveCamera) => Carry;
  intercept?: (source: Source) => boolean;
}

export interface RigHooks {
  step?(dt: number): void;
  frame?(dt: number): void;
  after?(): void;
}

export function createRig(o: RigOptions) {
  const renderer = createRenderer(o.canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(o.fov ?? 70, 1, 0.05, o.far ?? 2000);
  const carry = o.carry?.(scene, camera);
  const world = new World({ gravity: o.gravity });
  const character = new CharacterController(world, { ...o.character, position: o.feet, up: o.up, forward: o.forward });
  const grabber = new Grabber(world, character.body);
  const look = new Look({ yaw: o.yaw ?? 0, pitch: o.pitch ?? 0 });
  const controls = new Controls();
  const audio = createWorldAudio();
  const earRight = new Vector3();
  audio.listen(() => ({ pos: camera.position, right: earRight.set(1, 0, 0).applyQuaternion(camera.quaternion) }));
  const cleanups: (() => void)[] = [];
  const hooks: RigHooks[] = [];
  const fov = o.fov ?? 70;

  const ray = new Raycaster();
  const ndc = new Vector2();
  const aimDir = (out = new Vector3()) => {
    const center = look.centered;
    ndc.set(center ? 0 : look.aim.x, center ? 0 : look.aim.y);
    ray.setFromCamera(ndc, camera);
    return out.copy(ray.ray.direction);
  };

  let throws = 0;
  const throwHeld = () => {
    if (!grabber.held) return false;
    grabber.throw(aimDir(), character.up);
    throws++;
    return true;
  };

  const interact = createInteract({
    root: o.root,
    surface: o.canvas,
    camera,
    look,
    intercept: (source) => o.intercept?.(source) || throwHeld(),
  });

  const grab = (body: Body, object: Object3D) => {
    aimDir();
    const hit = ray.intersectObject(object, true)[0];
    return grabber.grab(body, hit ? hit.point : body.position.clone(), camera.position);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.code === "KeyE" && !e.repeat && grabber.held && !grabber.place()) grabber.release();
  };
  window.addEventListener("keydown", onKey);

  const touch = createTouchControls(o.root, controls);
  const binding = bindLook(o.canvas, look, { controls, claim: touch.claim });

  const eye = new Vector3();
  const dir = new Vector3();
  let frame = 0;
  let raf = 0;
  let last = 0;
  const tick = (now: number) => {
    raf = 0;
    if (document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    controls.read(character.input);
    character.yaw = look.yaw;
    character.pitch = look.pitch;
    grabber.aim(character.eye(1, eye), aimDir(dir));
    for (const h of hooks) h.step?.(dt);
    world.step(dt);
    world.sync();
    character.place(camera, look.pitch, world.alpha, dt, { fov, reduced: o.reduced });
    interact.update();
    for (const h of hooks) h.frame?.(dt);
    carry?.update(dt);
    renderer.render(scene, camera);
    for (const h of hooks) h.after?.();
    frame++;
    const d = o.root.dataset;
    d.frame = String(frame);
    d.yaw = look.yaw.toFixed(3);
    d.pitch = look.pitch.toFixed(3);
    d.locked = String(look.locked);
    d.grounded = String(character.grounded);
    d.held = grabber.held?.name ?? "";
    d.throws = String(throws);
    raf = requestAnimationFrame(tick);
  };

  const resize = () => {
    fit(renderer, camera, o.root, fov);
    renderer.render(scene, camera);
  };
  const observer = new ResizeObserver(resize);

  const start = () => {
    if (!raf && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else start();
  };

  const facePoint = (p: Vector3) => {
    const d = p.clone().sub(character.eye(1));
    const up = character.up;
    const fwd = character.forward.clone().projectOnPlane(up).normalize();
    const right = fwd.clone().cross(up).normalize();
    const vertical = d.dot(up);
    const flat = d.clone().addScaledVector(up, -vertical);
    look.set(Math.atan2(-flat.dot(right), flat.dot(fwd)), Math.atan2(vertical, flat.length()));
  };

  const probe = {
    look: (dx: number, dy: number) => look.move(dx, dy),
    press: (code: string, down: boolean) => controls.press(code, down),
    facePoint: (x: number, y: number, z: number) => facePoint(new Vector3(x, y, z)),
    stand: (x: number, y: number, z: number, ux = 0, uy = 1, uz = 0) => {
      grabber.release();
      character.teleport(new Vector3(x, y, z), new Vector3(ux, uy, uz).normalize());
    },
    feet: () => character.feet.toArray(),
    screen: (x: number, y: number, z: number) => {
      const v = new Vector3(x, y, z).project(camera);
      const r = o.canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, visible: v.z < 1 };
    },
    colors: () => {
      renderer.render(scene, camera);
      const gl = renderer.getContext();
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const seen = new Set<number>();
      for (let i = 0; i < px.length; i += 4 * 97) seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
      return seen.size;
    },
  };

  return {
    renderer,
    scene,
    camera,
    world,
    character,
    grabber,
    look,
    controls,
    interact,
    audio,
    probe,
    aimDir,
    grab,
    facePoint,
    get frame() {
      return frame;
    },
    use(h: RigHooks) {
      hooks.push(h);
    },
    own(fn: () => void) {
      cleanups.push(fn);
    },
    start() {
      observer.observe(o.root);
      resize();
      document.addEventListener("visibilitychange", onVisibility);
      start();
    },
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKey);
      for (const fn of cleanups.splice(0).reverse()) fn();
      binding.dispose();
      touch.dispose();
      interact.dispose();
      carry?.dispose();
      character.dispose();
      world.clear();
      audio.dispose();
      disposeTree(scene);
      disposeShared();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export type Rig = ReturnType<typeof createRig>;
