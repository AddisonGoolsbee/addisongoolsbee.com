import { DirectionalLight, Group, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { color, disposeTree } from "../../engine/style";
import { BASE_Y, serviceBell } from "./bellModel";

export const PAD = 1.8;
const UNIT = 0.72;
const TILT = 0.36;
const REST_YAW = 0.45;

export interface BellView {
  resize(size: number): void;
  ring(strength: number, side: number): void;
  spin(rate: number): void;
  dispose(): void;
}

interface Spring {
  x: number;
  v: number;
}

const step = (s: Spring, k: number, damp: number, dt: number) => {
  s.v += (-k * s.x - damp * s.v) * dt;
  s.x += s.v * dt;
};
const still = (s: Spring) => Math.abs(s.x) < 0.002 && Math.abs(s.v) < 0.01;

export function createBellView(host: HTMLElement, size: number, calm: boolean): BellView {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.testid = "card-bell-3d";
  Object.assign(canvas.style, { position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", pointerEvents: "none" });
  host.append(canvas);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  scene.add(new HemisphereLight(color("starlight"), color("dusk"), 1.6));
  const key = new DirectionalLight(color("moon"), 2.4);
  key.position.set(-2, 3, 4);
  const rim = new DirectionalLight(color("lagoon"), 1.4);
  rim.position.set(3, -1, -2);
  scene.add(key, rim);

  const half = PAD / 2 / UNIT;
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 20);
  camera.position.set(0, Math.sin(TILT) * 6, Math.cos(TILT) * 6);
  camera.lookAt(0, 0, 0);

  const { root, plunger } = serviceBell();
  const pivot = new Group();
  pivot.position.y = BASE_Y - 0.06;
  root.position.y = -BASE_Y;
  pivot.add(root);
  scene.add(pivot);

  const swing: Spring = { x: 0, v: 0 };
  const squash: Spring = { x: 0, v: 0 };
  const press: Spring = { x: 0, v: 0 };
  let yaw = REST_YAW;
  let turn = 0;
  let frame = 0;
  let last = 0;

  const draw = () => {
    pivot.rotation.z = swing.x;
    pivot.scale.set(1 + squash.x * 0.5, 1 - squash.x, 1 + squash.x * 0.5);
    root.rotation.y = yaw;
    plunger.position.y = -Math.max(0, press.x) * 0.07;
    renderer.render(scene, camera);
  };

  const tick = (t: number) => {
    const dt = Math.min((t - last) / 1000, 1 / 30);
    last = t;
    step(swing, 160, 5, dt);
    step(squash, 420, 16, dt);
    step(press, 600, 22, dt);
    yaw += turn * dt;
    turn *= Math.exp(-dt * 1.4);
    draw();
    frame = [swing, squash, press].every(still) && Math.abs(turn) < 0.05 ? 0 : requestAnimationFrame(tick);
  };

  const wake = () => {
    if (frame || calm) return draw();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const resize = (px: number) => {
    const side = Math.round(px * PAD);
    renderer.setSize(side, side, true);
    draw();
  };
  resize(size);

  return {
    resize,
    ring(strength, side) {
      const s = Math.min(1, strength);
      swing.v += (side || 1) * (2.5 + 5 * s);
      squash.v += 2.4 + 3 * s;
      press.v += 5 + 4 * s;
      wake();
    },
    spin(rate) {
      turn = rate;
      wake();
    },
    dispose() {
      cancelAnimationFrame(frame);
      disposeTree(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
