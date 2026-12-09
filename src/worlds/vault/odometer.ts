import * as THREE from "three";
import { palette } from "../../palette";
import { canvasTexture } from "./geo";

const R = 0.075;
const W = 0.09;
const STEP = (Math.PI * 2) / 10;

function digitStrip() {
  return canvasTexture(1280, 128, (g) => {
    g.fillStyle = "#f3f2ee";
    g.fillRect(0, 0, 1280, 128);
    g.font = "600 92px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let k = 0; k < 10; k++) {
      g.fillStyle = k % 2 ? "#ebe8df" : "#f6f4ee";
      g.fillRect(k * 128, 0, 128, 128);
      g.save();
      g.translate(k * 128 + 64, 64);
      g.rotate(Math.PI / 2);
      g.fillStyle = palette.ink;
      g.fillText(String((10 - k) % 10), 0, 6);
      g.restore();
    }
  });
}

export function createOdometer(slots: number) {
  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(R, R, W, 10, 1, false, -Math.PI / 10, Math.PI * 2);
  geo.rotateZ(Math.PI / 2);
  const strip = digitStrip();
  const side = new THREE.MeshLambertMaterial({ color: "#8a6a24", flatShading: true });
  const face = new THREE.MeshLambertMaterial({ map: strip, flatShading: true });
  const wheels = Array.from({ length: slots }, (_, i) => {
    const wheel = new THREE.Mesh(geo, [face, side, side]);
    wheel.position.x = (i - (slots - 1) / 2) * (W + 0.018);
    group.add(wheel);
    return { mesh: wheel, from: 0, to: 0, t0: 0, dur: 1 };
  });
  let shown = "";
  let clock = 0;
  let lastTick = 0;

  return {
    group,
    get value() {
      return shown;
    },
    roll(value: number) {
      const digits = String(value).padStart(slots, "0").slice(-slots);
      shown = digits;
      wheels.forEach((w, i) => {
        w.from = w.mesh.rotation.x;
        const laps = 1 + i;
        w.to = -(Number(digits[i]) + laps * 10) * STEP;
        w.t0 = clock + i * 0.12;
        w.dur = 1.3 + i * 0.28;
      });
    },
    spin() {
      wheels.forEach((w, i) => {
        w.from = w.to + (1 + i) * 10 * STEP;
        w.t0 = clock + i * 0.12;
        w.dur = 1.3 + i * 0.28;
      });
    },
    update(dt: number, tick: () => void) {
      clock += dt;
      let turning = 0;
      for (const w of wheels) {
        const u = Math.max(0, Math.min(1, (clock - w.t0) / w.dur));
        const k = 1 - (1 - u) ** 3 + Math.sin(u * Math.PI) * 0.015 * (u > 0.85 ? 1 : 0);
        const before = w.mesh.rotation.x;
        w.mesh.rotation.x = w.from + (w.to - w.from) * k;
        turning += Math.abs(Math.floor(before / STEP) - Math.floor(w.mesh.rotation.x / STEP));
      }
      if (turning && clock - lastTick > 0.035) {
        lastTick = clock;
        tick();
      }
    },
  };
}
