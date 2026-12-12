import {
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PerspectiveCamera,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";
import { faceted, toon, withOutline } from "../../engine/style";
import { CATWALK, PROJECTOR, SCREEN, VENT_A, VENT_B } from "./lot";

export const FILM_LAYER = 1;
const RATE = 1 / 20;
const KEEP = 90;

export function figure(tint: string) {
  const g = new Group();
  const mat = toon(tint, { emissive: tint });
  const torso = withOutline(new Mesh(faceted(new CylinderGeometry(0.22, 0.3, 0.9, 7)), mat));
  torso.position.y = 0.95;
  const head = withOutline(new Mesh(faceted(new IcosahedronGeometry(0.2, 1)), mat));
  head.position.y = 1.62;
  const legs = withOutline(new Mesh(faceted(new CylinderGeometry(0.2, 0.14, 0.55, 6)), mat));
  legs.position.y = 0.28;
  const nose = new Mesh(new IcosahedronGeometry(0.06, 0), toon("ink"));
  nose.position.set(0, 1.64, 0.2);
  g.add(torso, head, legs, nose);
  g.traverse((o) => o.layers.set(FILM_LAYER));
  return g;
}

function filmJug() {
  const g = new Group();
  const mat = toon("#5fb4ff", { emissive: "#1a4a8a" });
  const body = new Mesh(faceted(new CylinderGeometry(0.137, 0.137, 0.36, 10)), mat);
  body.position.y = 0.18;
  const neck = new Mesh(faceted(new CylinderGeometry(0.04, 0.12, 0.15, 10)), mat);
  neck.position.y = 0.43;
  g.add(body, neck);
  g.traverse((o) => o.layers.set(FILM_LAYER));
  return g;
}

interface Sample {
  t: number;
  feet: Vector3;
  dir: Vector3;
  bodies: Float32Array;
}

export interface Tracked {
  object: Object3D;
  position: Vector3;
  quaternion: Quaternion;
}

type Key = [number, number, number, number, number];
const COUNTER = new Vector3(-13, 0, 7.6);
const WALK: Key[] = [
  [-40, COUNTER.x, 0, COUNTER.z, 0],
  [-38, COUNTER.x, 0, COUNTER.z, 1],
  [-28, VENT_A.x - 0.9, 0, VENT_A.z + 0.4, 1],
  [-26.5, VENT_A.x - 0.9, 0, VENT_A.z + 0.4, 2],
  [-20, VENT_B.x, 0, VENT_B.z, 2],
  [-18, VENT_B.x, 0, VENT_B.z, 2],
  [-16.4, VENT_B.x, CATWALK.y, CATWALK.z, 2],
  [-12, 5, CATWALK.y, CATWALK.z, 2],
  [-9, 5, CATWALK.y, CATWALK.z, 2],
  [-7, 7.2, CATWALK.y, CATWALK.z, 2],
];
export const BEFORE = { start: WALK[0][0], end: -6 };

export function createFilm(renderer: WebGLRenderer, scene: Scene, tracked: Tracked[]) {
  const make = () => {
    const rt = new WebGLRenderTarget(192, 108, { magFilter: NearestFilter, minFilter: NearestFilter });
    rt.texture.colorSpace = SRGBColorSpace;
    return rt;
  };
  const rts = [make(), make()];
  let read = 0;
  const face = new MeshBasicMaterial({ map: rts[0].texture });
  const camera = new PerspectiveCamera(30, 16 / 9, 0.2, 400);
  camera.position.set(PROJECTOR.x, 1.5, PROJECTOR.z - 0.2);
  camera.lookAt(SCREEN.center.x, SCREEN.center.y - 1.2, SCREEN.z);
  camera.layers.enable(FILM_LAYER);
  camera.updateMatrixWorld();

  const you = figure("gold");
  const them = figure("#a26bff");
  const jug = filmJug();
  scene.add(you, them, jug);
  you.visible = them.visible = jug.visible = false;

  let shown: Vector3 | null = null;
  const samples: Sample[] = [];
  let last = -1;
  const record = (t: number, feet: Vector3, dir: Vector3) => {
    if (t - last < RATE) return;
    last = t;
    const bodies = new Float32Array(tracked.length * 7);
    tracked.forEach((b, i) => {
      bodies.set([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 7);
    });
    samples.push({ t, feet: feet.clone(), dir: dir.clone(), bodies });
    while (samples.length && samples[0].t < t - KEEP) samples.shift();
  };
  const at = (tau: number) => {
    let lo = 0;
    let hi = samples.length - 1;
    if (hi < 0 || samples[0].t > tau) return null;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].t <= tau) lo = mid;
      else hi = mid - 1;
    }
    return samples[lo];
  };

  const keyed = (tau: number) => {
    for (let i = 0; i < WALK.length - 1; i++) {
      const a = WALK[i];
      const b = WALK[i + 1];
      if (tau < a[0] || tau > b[0]) continue;
      const k = (tau - a[0]) / (b[0] - a[0]);
      const p = new Vector3(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
      if (a[2] !== b[2]) p.y += Math.sin(k * Math.PI) * 3.5;
      const dir = new Vector3(b[1] - a[1], 0, b[3] - a[3]);
      if (dir.lengthSq() < 1e-4) dir.set(i < 2 ? 0 : 1, 0, i < 2 ? 1 : 0);
      return { p, dir: dir.normalize(), carry: a[4] };
    }
    return null;
  };

  const saved = tracked.map(() => ({ p: new Vector3(), q: new Quaternion() }));
  const homes = tracked.map((b) => ({ p: b.object.position.clone(), q: b.object.quaternion.clone() }));
  const pose = (g: Group, feet: Vector3, dir: Vector3) => {
    g.position.copy(feet);
    g.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
  };

  return {
    face,
    camera,
    record,
    settle() {
      tracked.forEach((b, i) => {
        homes[i].p.copy(b.object.position);
        homes[i].q.copy(b.object.quaternion);
      });
    },
    ghost: () => shown?.toArray() ?? null,
    render(tau: number) {
      const s = tau >= 0 ? at(tau) : null;
      you.visible = !!s;
      shown = s ? s.feet.clone() : null;
      if (s) pose(you, s.feet, s.dir);
      const before = tau < 0 ? keyed(tau) : null;
      them.visible = !!before;
      jug.visible = !!before && before.carry > 0;
      if (before) {
        pose(them, before.p, before.dir);
        if (before.carry === 1) jug.position.copy(before.p).addScaledVector(before.dir, 0.35).add(new Vector3(0, 0.75, 0));
        else jug.position.set(VENT_A.x, 0.05, VENT_A.z);
      }
      tracked.forEach((b, i) => {
        saved[i].p.copy(b.object.position);
        saved[i].q.copy(b.object.quaternion);
        if (s) {
          const o = i * 7;
          b.object.position.set(s.bodies[o], s.bodies[o + 1], s.bodies[o + 2]);
          b.object.quaternion.set(s.bodies[o + 3], s.bodies[o + 4], s.bodies[o + 5], s.bodies[o + 6]);
        } else {
          b.object.position.copy(homes[i].p);
          b.object.quaternion.copy(homes[i].q);
        }
      });
      const write = 1 - read;
      face.map = rts[read].texture;
      renderer.setRenderTarget(rts[write]);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      face.map = rts[write].texture;
      read = write;
      tracked.forEach((b, i) => {
        b.object.position.copy(saved[i].p);
        b.object.quaternion.copy(saved[i].q);
      });
      you.visible = them.visible = jug.visible = false;
      return !!before;
    },
    dispose() {
      rts.forEach((r) => r.dispose());
      face.dispose();
    },
  };
}
