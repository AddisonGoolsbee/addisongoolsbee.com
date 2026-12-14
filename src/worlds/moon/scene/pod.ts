import * as THREE from "three";
import { buildPodModel } from "../../station/podRide";
import { jitter, mix, radialTexture, toon } from "./look";
import { rockGeometry } from "./props";

const glowSprite = (color: string, size: number) => {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture([
        [0, "rgba(255,255,255,1)"],
        [0.25, color],
        [1, "rgba(0,0,0,0)"],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.setScalar(size);
  return s;
};

export function buildPod() {
  const { group, shell, hinge, hull } = buildPodModel();
  const flame = glowSprite("rgba(255,170,90,0.8)", 3.2);
  flame.position.y = -1.7;
  group.add(flame);
  group.visible = false;
  return { group, shell, hinge, hull, flame };
}

export function buildPodCrater() {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 18),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...mix("muted", "moon", 0.35), THREE.SRGBColorSpace), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.04;
  group.add(floor);
  const rim = toon({ vertexColors: true });
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + jitter(i) * 0.2;
    const lump = new THREE.Mesh(rockGeometry(0x90d0 + i, 0.28 + 0.12 * jitter(i * 3.1), 0, "moon", 0.4), rim);
    lump.position.set(Math.sin(a) * 3.6, -0.05, Math.cos(a) * 3.6);
    lump.scale.y = 0.55;
    group.add(lump);
  }
  group.visible = false;
  return group;
}
