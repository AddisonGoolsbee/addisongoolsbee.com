import { AdditiveBlending, BoxGeometry, CanvasTexture, Group, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Sprite, SpriteMaterial, TorusGeometry, Vector3 } from "three";
import type { Handoff } from "../../engine/handoff";
import { BED, FLOOR, ROCK } from "./rock";
import { HEADLAMP, LAMP_AT, SIGHT } from "./routes";

const START = 2.65 / FLOOR;

function soft() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.3, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function buildSight(layer: number, eye: Vector3) {
  const inner = new Group();
  const flat = (color: string) => new MeshBasicMaterial({ color });
  inner.add(new Mesh(new IcosahedronGeometry(ROCK + 0.6, 1), flat("#4a4366")));
  const track = new Mesh(new TorusGeometry(BED, 0.35, 4, 48), flat("#2a2440"));
  track.rotation.x = Math.PI / 2;
  inner.add(track);
  const up = new Vector3(Math.cos(START), 0, Math.sin(START));
  const fwd = new Vector3(-Math.sin(START), 0, Math.cos(START));
  for (const [s, color] of [
    [0, "#ff4d6d"],
    [2.65, "#2a2f4a"],
    [5.2, "#e8edff"],
  ] as const) {
    const c = START - s / FLOOR;
    const car = new Mesh(new BoxGeometry(1.1, 1.6, 2.6), flat(color));
    car.position.set(Math.cos(c), 0, Math.sin(c)).multiplyScalar(FLOOR + 0.6);
    car.lookAt(car.position.clone().add(new Vector3(-Math.sin(c), 0, Math.cos(c))));
    inner.add(car);
  }
  const lampAt = up.clone().multiplyScalar(FLOOR + LAMP_AT.y).addScaledVector(fwd, LAMP_AT.z + 0.2);
  const lamp = new Sprite(new SpriteMaterial({ map: soft(), color: HEADLAMP.color, blending: AdditiveBlending, depthWrite: false, transparent: true }));
  lamp.position.copy(lampAt);
  inner.add(lamp);

  const back = SIGHT.dir.clone().negate();
  const upS = new Vector3(0, 1, 0).projectOnPlane(back).normalize();
  const ring = new Matrix4().makeBasis(fwd, up, new Vector3().crossVectors(fwd, up));
  const here = new Matrix4().makeBasis(back, upS, new Vector3().crossVectors(back, upS));
  const group = new Group();
  group.quaternion.setFromRotationMatrix(here.multiply(ring.transpose()));
  group.position.copy(eye).addScaledVector(SIGHT.dir, SIGHT.far).sub(lampAt.clone().applyQuaternion(group.quaternion));
  group.add(inner);
  group.traverse((o) => o.layers.set(layer));

  let pull = 0;
  return {
    group,
    get pull() {
      return pull;
    },
    update(dt: number, pushing: boolean) {
      pull = pushing ? Math.min(1, pull + dt / 1.3) : Math.max(0, pull - dt * 1.5);
      lamp.scale.setScalar(4 + pull * pull * pull * 900);
      return pull;
    },
    handoff: (): Handoff => ({ edge: "headlamp", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, -12] }),
  };
}
