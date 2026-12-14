import { Euler, OrthographicCamera, Quaternion, Scene, Vector3, WebGLRenderer } from "three";
import type { Ball } from "./engine";
import { dress, type Look } from "./look";
import type { Skin } from "./skins/types";

const LAYER = 2147483000;
const DEPTH = 400;
const axis = new Vector3();
const turn = new Quaternion();
const tilt = new Quaternion();
const lean = new Euler();

export function createOverlay(seed: number) {
  const canvas = document.createElement("canvas");
  canvas.dataset.testid = "juggle-overlay";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100dvh", zIndex: String(LAYER), pointerEvents: "none" });
  document.body.append(canvas);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, -1, -1e6, 1e6);
  const looks = new Map<number, Look>();
  let skin: Skin | null = null;

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    Object.assign(camera, { left: 0, right: w, top: 0, bottom: -h });
    camera.updateProjectionMatrix();
  };
  resize();

  const drop = (id: number) => {
    const look = looks.get(id)!;
    scene.remove(look.root);
    look.dispose();
    looks.delete(id);
  };

  return {
    canvas,
    resize,
    setSkin(next: Skin) {
      skin = next;
      for (const id of [...looks.keys()]) drop(id);
    },
    draw(balls: readonly Ball[], t: number) {
      for (const b of balls) {
        if (b.gone) {
          if (looks.has(b.id)) drop(b.id);
          continue;
        }
        let look = looks.get(b.id);
        if (!look) {
          look = dress(skin!.ball(b.id, seed));
          looks.set(b.id, look);
          scene.add(look.root);
        }
        look.setScale(b.r);
        look.root.position.set(b.x, -b.y, -b.id * DEPTH);
        if (look.spin) {
          turn.setFromAxisAngle(axis.fromArray(look.spin.axis).normalize(), t * look.spin.speed);
          tilt.setFromEuler(lean.set(0.35 + 0.25 * Math.sin(b.angle[0]), 0, 0.25 * Math.sin(b.angle[2])));
          look.root.quaternion.multiplyQuaternions(tilt, turn);
        } else look.root.rotation.set(b.angle[0], b.angle[1], b.angle[2]);
      }
      renderer.render(scene, camera);
    },
    destroy() {
      for (const id of [...looks.keys()]) drop(id);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export type Overlay = ReturnType<typeof createOverlay>;
