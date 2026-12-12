import * as THREE from "three";
import { ROOM } from "./layout";

const COUNT = 26;
const MIST = 360;

export function createLumes(parent: THREE.Object3D, reduced: boolean) {
  const geo = new THREE.OctahedronGeometry(0.02, 0);
  const mat = new THREE.MeshBasicMaterial({ color: "#d8ffb0", transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;
  mesh.count = 0;
  parent.add(mesh);
  const flies = Array.from({ length: COUNT }, (_, i) => ({ p: new THREE.Vector3(0, 3, -18), v: new THREE.Vector3(), home: i, next: 2 + Math.random() * 6, phase: Math.random() * 6.28, r: 0.12 + Math.random() * 0.2 }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let fade = 0;

  const mistGeo = new THREE.BufferGeometry();
  const mistPos = new Float32Array(MIST * 3);
  const mistVel = new Float32Array(MIST);
  mistGeo.setAttribute("position", new THREE.BufferAttribute(mistPos, 3));
  const mistMat = new THREE.PointsMaterial({ color: "#d9f6ff", size: 0.035, transparent: true, opacity: 0, depthWrite: false });
  const mist = new THREE.Points(mistGeo, mistMat);
  mist.frustumCulled = false;
  mist.visible = false;
  parent.add(mist);
  let mistT = 0;
  const reseed = (i: number) => {
    mistPos[i * 3] = ROOM.x0 + 1 + Math.random() * (ROOM.x1 - ROOM.x0 - 2);
    mistPos[i * 3 + 1] = ROOM.wall + 2 + Math.random() * 2;
    mistPos[i * 3 + 2] = ROOM.z0 + 1 + Math.random() * (ROOM.z1 - ROOM.z0 - 2);
    mistVel[i] = 0.25 + Math.random() * 0.35;
  };

  return {
    mist() {
      mistT = 70;
      for (let i = 0; i < MIST; i++) reseed(i);
      mist.visible = true;
    },
    update(dt: number, time: number, flowers: THREE.Vector3[]) {
      fade += ((flowers.length ? 1 : 0) - fade) * Math.min(1, dt * 0.7);
      mesh.count = fade > 0.02 ? COUNT : 0;
      if (mesh.count) {
        for (let i = 0; i < COUNT; i++) {
          const f = flies[i];
          f.next -= dt;
          if (f.next <= 0 && flowers.length > 1) {
            f.home = Math.floor(Math.random() * flowers.length);
            f.next = 4 + Math.random() * 9;
          }
          const home = flowers.length ? flowers[f.home % flowers.length] : goal.set(0, 3, -18);
          const w = time * (1.3 + (i % 5) * 0.17) + f.phase;
          goal.set(home.x + Math.cos(w) * f.r, home.y + 0.08 + Math.sin(w * 1.7) * 0.07, home.z + Math.sin(w) * f.r);
          if (reduced) f.p.copy(goal);
          else {
            f.v.add(s.subVectors(goal, f.p).multiplyScalar(dt * 3.2)).multiplyScalar(Math.exp(-dt * 2.2));
            f.p.addScaledVector(f.v, dt * 2.4);
          }
          const flick = 0.6 + 0.4 * Math.sin(time * 9 + i * 2.1);
          mesh.setMatrixAt(i, m4.compose(f.p, q, s.setScalar(fade * flick)));
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (mistT > 0) {
        mistT -= dt;
        mistMat.opacity = Math.min(0.55, mistT / 8, (70 - mistT) / 4);
        for (let i = 0; i < MIST; i++) {
          mistPos[i * 3 + 1] -= mistVel[i] * dt;
          mistPos[i * 3] += Math.sin(time * 0.7 + i) * dt * 0.05;
          if (mistPos[i * 3 + 1] < 0.2) reseed(i);
        }
        mistGeo.getAttribute("position").needsUpdate = true;
        if (mistT <= 0) mist.visible = false;
      }
    },
    dispose() {
      parent.remove(mesh, mist);
      geo.dispose();
      mat.dispose();
      mesh.dispose();
      mistGeo.dispose();
      mistMat.dispose();
    },
  };
}
