import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { across, frameOf } from "../../src/engine/portals";
import { GRAVITY, surfaceRadius } from "../../src/worlds/moon/terrain";
import { PASSAGE } from "../../src/worlds/lab/room";
import { dockPath } from "../../src/worlds/station/dock";
import { moonMatrix, MOON_SCALE, POD_ALT, POD_DIR, POD_MOON_FRAME } from "../../src/worlds/station/moonBelow";
import { CROSS, TUBE } from "../../src/worlds/station/passage";
import { createPodRig, HANDOFF, RELEASE } from "../../src/worlds/station/podRide";

const near = (a: ArrayLike<number>, b: ArrayLike<number>, d = 1e-6) => [0, 1, 2].forEach((i) => expect(a[i]).toBeCloseTo(b[i], -Math.log10(d)));

describe("lab hatch", () => {
  const f = frameOf("lab", "station");
  const out = new THREE.Vector3(...f.forward);
  const mouth = new THREE.Vector3(...f.origin).addScaledVector(out, -TUBE);

  it("opens on the hub wall at 45 degrees", () => {
    expect(Math.hypot(mouth.x, mouth.z + 20)).toBeCloseTo(6, 6);
    expect(Math.atan2(mouth.z + 20, mouth.x)).toBeCloseTo(Math.PI / 4, 6);
    near(out.toArray(), [Math.SQRT1_2, 0, Math.SQRT1_2]);
  });

  it("crosses at the same point of the tube on both sides", () => {
    const p = mouth.clone().addScaledVector(out, TUBE - CROSS);
    const lab = across("lab", "station", { position: p.toArray(), look: out.toArray(), velocity: [0, 0, 0] });
    near(lab.position, [3.6, 0, PASSAGE.cross]);
    near(lab.look, [0, 0, -1]);
    const back = across("lab", "lab", { position: [3.6, 0, PASSAGE.cross], look: [0, 0, 1], velocity: [0, 0, 1] });
    near(back.position, p.toArray());
    near(back.velocity, out.clone().negate().toArray());
  });
});

describe("moon below", () => {
  it("puts POD_SITE straight under the pod alcove at the pod altitude", () => {
    const n = new THREE.Vector3(...POD_DIR).normalize();
    const site = n.clone().multiplyScalar(surfaceRadius(POD_DIR));
    const alcove = frameOf("pod", "station").origin;
    near(site.applyMatrix4(moonMatrix()).toArray(), [alcove[0], -POD_ALT * MOON_SCALE, alcove[2]], 1e-3);
    near(new THREE.Vector3(...POD_MOON_FRAME.origin).applyMatrix4(moonMatrix()).toArray(), alcove, 1e-3);
  });

  it("hangs the same moon under the lab", () => {
    const link = { station: frameOf("lab", "station"), here: frameOf("lab", "lab") };
    const station = new THREE.Vector3(...POD_MOON_FRAME.origin).applyMatrix4(moonMatrix());
    const lab = new THREE.Vector3(...POD_MOON_FRAME.origin).applyMatrix4(moonMatrix(link));
    const mapped = across("lab", "station", { position: station.toArray(), look: [1, 0, 0], velocity: [0, 0, 0] });
    near(lab.toArray(), mapped.position, 1e-3);
  });
});

describe("pod ride", () => {
  it("moves continuously and falls at the moon's gravity scaled up", () => {
    const pod = createPodRig(new THREE.Scene());
    const h = 1e-4;
    for (const t of [RELEASE - 0.3, RELEASE + 0.5, HANDOFF]) {
      const a = pod.step(t - h).clone();
      const b = pod.step(t + h).clone();
      pod.step(t);
      near(b.sub(a).divideScalar(2 * h).toArray(), pod.velocity.toArray(), 1e-2);
    }
    const v0 = pod.step(HANDOFF - 0.5) && pod.velocity.y;
    pod.step(HANDOFF);
    expect((v0 - pod.velocity.y) / 0.5).toBeCloseTo(GRAVITY * MOON_SCALE, 6);
  });
});

describe("docking", () => {
  it("ends at the spawn eye facing the start yaw", () => {
    const cam = new THREE.PerspectiveCamera();
    const dock = dockPath(null, 0.25);
    dock.place(dock.end, cam);
    near(cam.position.toArray(), [0, 1.62, 3.6]);
    const e = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ");
    expect(e.y).toBeCloseTo(0.25, 6);
  });

  it("starts where the handoff puts the ship", () => {
    const cam = new THREE.PerspectiveCamera();
    dockPath({ edge: "station-dock", offset: [2, 3, 20], yaw: 0, pitch: 0, velocity: [0, 0, -4] }, 0).place(0, cam);
    near(cam.position.toArray(), [2, 3, 25]);
  });

  it("carries a galaxy flight that ends at the collar gate straight in, without backing out", () => {
    const cam = new THREE.PerspectiveCamera();
    const dock = dockPath({ edge: "station-dock", offset: [0, 1.62, 6], yaw: 0, pitch: 0, velocity: [0, 0, -2.5] }, 0);
    expect(dock.approach).toBe(0);
    dock.place(0, cam);
    near(cam.position.toArray(), [0, 1.62, 11]);
    const h = 1e-3;
    dock.place(h, cam);
    expect((cam.position.z - 11) / h).toBeCloseTo(-2.5, 2);
    let z = 11;
    for (let t = 0.05; t <= dock.end; t += 0.05) {
      dock.place(t, cam);
      expect(cam.position.z).toBeLessThan(z);
      z = cam.position.z;
    }
  });
});
